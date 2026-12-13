// main.js — Lanternfall Terraces, a complete turn-based tactics game.
// Five Lantern Wardens (Warden, Lancer, Archer, Mender, Bulwark) fight six
// Ash Raiders across a river-split terraced map: initiative-order turns,
// terrain-cost movement, damage previews with named modifiers and
// counterattacks, signature abilities, a shrine objective, and an enemy AI
// that scores every reachable tile. This module is the conductor: it owns
// the frame loop, animation queue, and what each click or key means, while
// map/combat/ai/state/render/input/sound each do their one job.

import { BOARD, VIEW } from './config.js';
import { planEnemyActivation } from './ai.js';
import { healUnit, resolveAttack } from './combat.js';
import { attachInput } from './input.js';
import {
  attackTargetsFrom, inBounds, manhattan, reachableTiles, terrainAt,
  terrainIdAt, tileKey, tilesInRange, unitAt,
} from './map.js';
import { drawBoard, drawFloaters, strikableRaiders } from './render-board.js';
import {
  drawBanner, drawEndOverlay, drawHelpOverlay, drawPanel,
} from './render-panel.js';
import { drawUnits } from './render-units.js';
import { stageShot } from './shots.js';
import { setSoundEnabled, sfx } from './sound.js';
import {
  activeUnit, addFloater, addLog, checkEnd, createGame, endActivation,
  refreshReachable, showBanner, unitById,
} from './state.js';
import { classOf, displayName, living } from './units.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
let runNumber = 0;
let state = createGame(seed);
state.busy = false;
state.previewOpts = null;
state.previewFrom = null;
state.abilityArea = null;

const shotName = params.get('shot');
if (shotName) stageShot(shotName, state);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  canvas.style.left = '50%';
  canvas.style.top = '50%';
  canvas.style.transform = 'translate(-50%, -50%)';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// --- animation queue -------------------------------------------------------
const queue = [];
function schedule(delayMs, fn) {
  queue.push({ at: performance.now() + delayMs, fn });
}
let moveTween = null;

function animateMove(unit, path, done) {
  if (!path || path.length <= 1) {
    unit.fx = unit.x;
    unit.fy = unit.y;
    done();
    return;
  }
  state.busy = true;
  moveTween = { unit, path, segment: 0, t: 0, done };
}

function stepMoveTween(dt) {
  if (!moveTween) return;
  const { unit, path } = moveTween;
  moveTween.t += dt / 0.14; // seconds per tile
  while (moveTween.t >= 1 && moveTween.segment < path.length - 1) {
    moveTween.t -= 1;
    moveTween.segment += 1;
    sfx.step();
  }
  const from = path[moveTween.segment];
  const to = path[Math.min(moveTween.segment + 1, path.length - 1)];
  const t = Math.min(1, moveTween.t);
  unit.fx = from.x + (to.x - from.x) * t;
  unit.fy = from.y + (to.y - from.y) * t;
  if (moveTween.segment >= path.length - 1) {
    unit.x = path[path.length - 1].x;
    unit.y = path[path.length - 1].y;
    unit.fx = unit.x;
    unit.fy = unit.y;
    const done = moveTween.done;
    moveTween = null;
    state.busy = false;
    done();
  }
}

// --- combat presentation ---------------------------------------------------
function presentStrike(event) {
  const { attacker, defender } = event;
  if (event.type === 'miss' || event.type === 'counter-miss') {
    addFloater(state, defender.x, defender.y, 'MISS', '#cfd8dc', event.reason);
    addLog(state, `${attacker.name} misses ${defender.name} — ${event.reason}.`);
    sfx.miss();
    return;
  }
  const crit = event.type === 'crit';
  addFloater(state, defender.x, defender.y,
    crit ? `-${event.damage} CRIT!` : `-${event.damage}`,
    crit ? '#ffd97a' : defender.side === 'raider' ? '#ffb59d' : '#ff7a66');
  addLog(state,
    `${attacker.name} ${event.type === 'counter' ? 'counters' : 'hits'} ${defender.name} for ${event.damage}${crit ? ' (critical!)' : ''}.`,
    defender.side === 'raider' ? 'hit' : 'bad');
  if (attacker.side === 'warden') state.stats.damageDealt += event.damage;
  if (crit) sfx.crit();
  else sfx.hit();
  if (event.died) {
    addFloater(state, defender.x, defender.y, 'DOWN!', '#ffffff');
    addLog(state, `${displayName(defender)} is down!`,
      defender.side === 'raider' ? 'good' : 'bad');
    if (defender.side === 'raider') state.stats.raidersDown += 1;
    else state.stats.wardensDown += 1;
    schedule(180, () => sfx.death());
  }
}

function performAttack(attacker, defender, opts = {}) {
  state.busy = true;
  state.previewId = null;
  attacker.lunge = 0.0001;
  const d = Math.max(1, manhattan(attacker.x, attacker.y, defender.x, defender.y));
  attacker.lungeDx = (defender.x - attacker.x) / d;
  attacker.lungeDy = (defender.y - attacker.y) / d;
  schedule(240, () => {
    const events = resolveAttack(state, attacker, defender, opts);
    presentStrike(events[0]);
    if (events[1]) {
      schedule(520, () => {
        defender.lunge = 0.0001;
        defender.lungeDx = -attacker.lungeDx;
        defender.lungeDy = -attacker.lungeDy;
        presentStrike(events[1]);
        schedule(700, finishActivation);
      });
    } else {
      schedule(750, finishActivation);
    }
  });
}

// --- abilities -------------------------------------------------------------
function abilityTargets(unit) {
  const ability = classOf(unit).ability;
  if (!ability || !ability.range) return [];
  if (ability.target === 'enemy') {
    return state.units
      .filter((u) => u.alive && u.side !== unit.side
        && manhattan(unit.x, unit.y, u.x, u.y) >= ability.range[0]
        && manhattan(unit.x, unit.y, u.x, u.y) <= ability.range[1])
      .map((u) => ({ x: u.x, y: u.y, kind: 'ability', unitId: u.id }));
  }
  if (ability.target === 'ally') {
    return state.units
      .filter((u) => u.alive && u.side === unit.side
        && manhattan(unit.x, unit.y, u.x, u.y) <= ability.range[1])
      .map((u) => ({ x: u.x, y: u.y, kind: 'heal', unitId: u.id }));
  }
  return tilesInRange(unit.x, unit.y, ability.range[0], ability.range[1])
    .map((t) => ({ ...t, kind: 'ability' }));
}

function enterAbilityMode() {
  const unit = activeUnit(state);
  const ability = unit && classOf(unit).ability;
  if (!unit || !ability || unit.cooldown > 0 || state.phase !== 'player' || state.busy) {
    sfx.denied();
    return;
  }
  if (ability.id === 'guard') {
    performAbility(unit, { x: unit.x, y: unit.y });
    return;
  }
  state.abilityTiles = abilityTargets(unit);
  if (!state.abilityTiles.length) {
    addLog(state, `${ability.name}: no valid target in range.`, 'bad');
    sfx.denied();
    return;
  }
  state.mode = 'ability';
  state.previewOpts = ability.id === 'lunge'
    ? { bonusDamage: 4, ignoreArmor: 2 } : null;
  sfx.select();
}

function performAbility(unit, tile) {
  const ability = classOf(unit).ability;
  state.mode = 'action';
  state.abilityTiles = [];
  state.abilityArea = null;
  unit.cooldown = ability.cooldown;
  const target = unitAt(state.units, tile.x, tile.y);

  if (ability.id === 'guard') {
    const guarded = living(state.units, 'warden')
      .filter((u) => manhattan(unit.x, unit.y, u.x, u.y) <= 1);
    for (const ally of guarded) {
      ally.guardArmor = 3;
      ally.guardUntilRound = state.round + 1;
      addFloater(state, ally.x, ally.y, '⛨ +3 ARMOR', '#ffd97a');
    }
    addLog(state, `${unit.name}'s Shield Wall guards ${guarded.map((u) => u.name).join(', ')}.`, 'good');
    sfx.guard();
    state.busy = true;
    schedule(800, finishActivation);
  } else if (ability.id === 'lunge' && target) {
    addLog(state, `${unit.name} lunges at ${target.name}!`, 'hit');
    performAttack(unit, target, { bonusDamage: 4, ignoreArmor: 2 });
  } else if (ability.id === 'mend' && target) {
    const event = healUnit(state, unit, target, 9);
    state.stats.healed += event.healed;
    addFloater(state, target.x, target.y, `+${event.healed} HP`, '#7fe08a');
    addLog(state, `${unit.name} mends ${target.name} for ${event.healed} HP.`, 'good');
    sfx.heal();
    state.busy = true;
    schedule(850, finishActivation);
  } else if (ability.id === 'volley') {
    sfx.volley();
    const area = [{ x: tile.x, y: tile.y },
      ...tilesInRange(tile.x, tile.y, 1, 1)];
    addLog(state, `${unit.name}'s Lantern Volley rains fire!`, 'hit');
    let hits = 0;
    for (const spot of area) {
      const victim = unitAt(state.units, spot.x, spot.y);
      if (victim && victim.side === 'raider') {
        hits += 1;
        victim.hp -= 5;
        victim.flash = 1;
        state.stats.damageDealt += 5;
        addFloater(state, victim.x, victim.y, '-5', '#ffb03a', 'volley');
        if (victim.hp <= 0) {
          victim.hp = 0;
          victim.alive = false;
          victim.deathFade = 0.0001;
          state.stats.raidersDown += 1;
          addLog(state, `${displayName(victim)} burns down!`, 'good');
        }
      }
    }
    if (!hits) addLog(state, 'The volley scorches empty ground.');
    state.busy = true;
    schedule(900, finishActivation);
  } else if (ability.id === 'shove' && target) {
    const dx = Math.sign(target.x - unit.x);
    const dy = Math.sign(target.y - unit.y);
    const nx = target.x + dx;
    const ny = target.y + dy;
    const blocked = !inBounds(nx, ny) || !terrainAt(nx, ny).passable
      || unitAt(state.units, nx, ny);
    const intoRiver = inBounds(nx, ny) && terrainIdAt(nx, ny) === 'water';
    const damage = blocked ? (intoRiver ? 7 : 6) : 3;
    target.hp -= damage;
    target.flash = 1;
    state.stats.damageDealt += damage;
    addFloater(state, target.x, target.y, `-${damage}`, '#ffb59d',
      intoRiver ? 'into the river!' : blocked ? 'slammed!' : 'shoved!');
    addLog(state, `${unit.name} shoves ${target.name}${intoRiver ? ' toward the river' : ''} for ${damage}.`, 'hit');
    sfx.hit();
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.deathFade = 0.0001;
      state.stats.raidersDown += 1;
      addLog(state, `${displayName(target)} is down!`, 'good');
    }
    state.busy = true;
    if (!blocked && target.alive) {
      animateMove(target, [{ x: target.x, y: target.y }, { x: nx, y: ny }],
        () => { state.busy = true; schedule(500, finishActivation); });
      // animateMove sets x/y at the end; keep busy through the pause.
      state.busy = true;
    } else {
      schedule(800, finishActivation);
    }
  }
  state.previewOpts = null;
}

// --- turn flow -------------------------------------------------------------
function announceTurn(unit) {
  const status = document.getElementById('status');
  if (status) {
    status.textContent = state.phase === 'over'
      ? `${state.winner === 'warden' ? 'Victory' : 'Defeat'}. ${state.winReason}`
      : `Round ${state.round}. ${displayName(unit)} to act.`;
  }
}

function finishActivation() {
  state.busy = false;
  state.previewId = null;
  state.previewOpts = null;
  state.abilityTiles = [];
  state.abilityArea = null;
  const before = state.shrineProgress;
  const next = endActivation(state);
  if (state.shrineProgress > before) sfx.shrine();
  if (state.phase === 'over' || !next) {
    if (state.winner === 'warden') sfx.victory();
    else sfx.defeat();
    announceTurn(activeUnit(state) || { name: '' });
    return;
  }
  announceTurn(next);
  if (next.side === 'raider') {
    schedule(420, () => runEnemyActivation(next));
  } else {
    addLog(state, `${next.name} to move.`);
    sfx.select();
  }
}

function runEnemyActivation(unit) {
  if (state.phase === 'over' || !unit.alive) {
    finishActivation();
    return;
  }
  state.busy = true;
  showBanner(state, `${unit.name} — ${classOf(unit).name}`, 'Raider turn', 0.95);
  const plan = planEnemyActivation(state, unit);
  schedule(500, () => {
    animateMove(unit, plan.path, () => {
      state.busy = true;
      if (plan.action.type === 'attack') {
        const target = unitById(state, plan.action.targetId);
        if (target && target.alive
            && attackTargetsFrom(unit, state.units).includes(target)) {
          schedule(320, () => performAttack(unit, target));
          return;
        }
      }
      addLog(state, `${unit.name} advances and holds.`);
      schedule(420, finishActivation);
    });
    state.busy = true;
  });
}

// --- player intents --------------------------------------------------------
// Best tile to strike `defender` from: reachable, in range, preferring
// cover, high ground and a short walk. Used for click-to-attack and for
// showing an honest preview before the move is made.
function bestStrikeTile(unit, defender) {
  const [min, max] = classOf(unit).range;
  let best = null;
  for (const tile of state.reachable.values()) {
    const d = manhattan(tile.x, tile.y, defender.x, defender.y);
    if (d < min || d > max) continue;
    const terrain = terrainAt(tile.x, tile.y);
    const score = terrain.cover + terrain.height * 14 - tile.cost * 2
      - (tile.x === unit.x && tile.y === unit.y ? -6 : 0);
    if (!best || score > best.score) best = { ...tile, score };
  }
  return best;
}

function updatePreview(tile) {
  state.previewId = null;
  state.previewFrom = null;
  if (!tile || state.phase !== 'player' || state.busy) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'warden') return;
  const hovered = unitAt(state.units, tile.x, tile.y);
  if (!hovered || hovered.side !== 'raider') return;
  if (state.mode === 'ability') {
    const ability = classOf(unit).ability;
    if (ability && ability.id === 'lunge'
        && state.abilityTiles.some((t) => t.unitId === hovered.id)) {
      state.previewId = hovered.id;
      state.previewFrom = { x: unit.x, y: unit.y };
    }
    return;
  }
  if (state.mode === 'action' || state.hasMoved) {
    if (attackTargetsFrom(unit, state.units).includes(hovered)) {
      state.previewId = hovered.id;
      state.previewFrom = { x: unit.x, y: unit.y };
    }
  } else {
    const from = bestStrikeTile(unit, hovered);
    if (from) {
      state.previewId = hovered.id;
      state.previewFrom = { x: from.x, y: from.y };
    }
  }
}

function onTile(x, y) {
  if (state.helpOpen || state.phase !== 'player' || state.busy) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'warden') return;
  state.cursor = { x, y };
  const clicked = unitAt(state.units, x, y);

  if (state.mode === 'ability') {
    const tile = state.abilityTiles.find((t) => t.x === x && t.y === y);
    if (tile) {
      performAbility(unit, tile);
    } else {
      sfx.denied();
    }
    return;
  }

  if (clicked && clicked.side === 'raider') {
    if (attackTargetsFrom(unit, state.units).includes(clicked)) {
      performAttack(unit, clicked);
      return;
    }
    if (!state.hasMoved) {
      const from = bestStrikeTile(unit, clicked);
      if (from && (from.x !== unit.x || from.y !== unit.y)) {
        // Move into range and strike: the preview already showed the odds.
        state.hasMoved = true;
        animateMove(unit, from.path, () => {
          state.mode = 'action';
          performAttack(unit, clicked);
        });
        return;
      }
    }
    state.inspectId = clicked.id;
    addLog(state, `${clicked.name} is out of ${unit.name}'s reach this turn.`);
    sfx.denied();
    return;
  }

  if (state.mode === 'move' && !state.hasMoved) {
    const entry = state.reachable.get(tileKey(x, y));
    if (entry && !clicked) {
      if (entry.path.length > 1) {
        state.hasMoved = true;
        animateMove(unit, entry.path, () => {
          state.mode = 'action';
          refreshReachable(state);
          updatePreview(state.hover);
          sfx.confirm();
        });
      } else {
        state.mode = 'action';
        sfx.select();
      }
      return;
    }
  }

  if (clicked) {
    state.inspectId = clicked.id;
    sfx.select();
    return;
  }
  sfx.denied();
}

function onButton(id) {
  if (id === 'sound') {
    state.soundOn = !state.soundOn;
    setSoundEnabled(state.soundOn);
    if (state.soundOn) sfx.confirm();
    return;
  }
  if (id === 'help') {
    state.helpOpen = !state.helpOpen;
    sfx.select();
    return;
  }
  if (id === 'restart') {
    runNumber += 1;
    const soundOn = state.soundOn;
    state = createGame(seed + runNumber * 101);
    state.busy = false;
    state.previewOpts = null;
    state.previewFrom = null;
    state.abilityArea = null;
    state.soundOn = soundOn;
    showBanner(state, 'Round 1', 'Light the shrine, or drive off every Raider', 1.9);
    announceTurn(activeUnit(state));
    sfx.confirm();
    return;
  }
  if (state.phase !== 'player' || state.busy) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'warden') return;
  if (id === 'attack') {
    if (state.mode === 'move') {
      state.mode = 'action';
      state.hasMoved = true; // attacking from here: no move afterwards
      addLog(state, `${unit.name} attacks from here — click a bracketed Raider.`);
    }
    sfx.select();
  } else if (id === 'ability') {
    enterAbilityMode();
  } else if (id === 'wait') {
    addLog(state, `${unit.name} waits.`);
    finishActivation();
  } else if (id === 'undo') {
    if (state.hasMoved && state.movedFrom) {
      unit.x = state.movedFrom.x;
      unit.y = state.movedFrom.y;
      unit.fx = unit.x;
      unit.fy = unit.y;
      state.hasMoved = false;
      state.mode = 'move';
      refreshReachable(state);
      sfx.select();
    }
  }
}

function onKey(action) {
  if (action === 'help') {
    state.helpOpen = !state.helpOpen;
    sfx.select();
  } else if (action === 'denied') {
    sfx.denied();
  } else if (action === 'cancel') {
    if (state.helpOpen) state.helpOpen = false;
    else if (state.mode === 'ability') {
      state.mode = state.hasMoved ? 'action' : 'move';
      state.abilityTiles = [];
      state.abilityArea = null;
      state.previewOpts = null;
    } else if (state.mode === 'action' && state.hasMoved && !state.busy) {
      onButton('undo');
    } else {
      state.inspectId = null;
    }
    sfx.select();
  } else if (action === 'inspect-next') {
    const units = living(state.units);
    const current = units.findIndex((u) => u.id === state.inspectId);
    const next = units[(current + 1) % units.length];
    state.inspectId = next.id;
    state.cursor = { x: next.x, y: next.y };
    sfx.select();
  }
}

attachInput(canvas, () => state, {
  onTile,
  onButton,
  onKey,
  onHover(tile) {
    state.hover = tile;
    if (tile) state.cursor = { x: tile.x, y: tile.y };
    updatePreview(tile);
    // Volley splash follows the mouse.
    const unit = activeUnit(state);
    if (state.mode === 'ability' && unit && classOf(unit).ability
        && classOf(unit).ability.id === 'volley' && tile
        && state.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
      state.abilityArea = [{ x: tile.x, y: tile.y }, ...tilesInRange(tile.x, tile.y, 1, 1)];
    } else if (state.mode === 'ability') {
      state.abilityArea = null;
    }
  },
  onCursorMove(dx, dy) {
    state.cursor = {
      x: Math.max(0, Math.min(BOARD.cols - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD.rows - 1, state.cursor.y + dy)),
    };
    state.hover = null;
    updatePreview(state.cursor);
    sfx.select();
  },
});

// --- frame loop ------------------------------------------------------------
function draw() {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#18242e');
  bg.addColorStop(1, '#101820');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawBoard(ctx, state);
  drawUnits(ctx, state);
  drawFloaters(ctx, state);
  drawPanel(ctx, state);
  drawBanner(ctx, state);
  drawHelpOverlay(ctx, state);
  drawEndOverlay(ctx, state);
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!state.frozen) {
    state.clock += dt;
    stepMoveTween(dt);
    for (let i = queue.length - 1; i >= 0; i -= 1) {
      if (now >= queue[i].at) {
        const { fn } = queue[i];
        queue.splice(i, 1);
        fn();
      }
    }
    for (const floater of state.floaters) floater.age += dt;
    state.floaters = state.floaters.filter((f) => f.age < f.life);
    if (state.banner) {
      state.banner.age += dt;
      if (state.banner.age > state.banner.life) state.banner = null;
    }
    for (const unit of state.units) {
      if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 2.4);
      if (unit.lunge > 0) {
        unit.lunge += dt * 2.6;
        if (unit.lunge >= 1) unit.lunge = 0;
      }
      if (!unit.alive && unit.deathFade > 0 && unit.deathFade < 1) {
        unit.deathFade = Math.min(1, unit.deathFade + dt * 0.55);
      }
    }
  }
  draw();
  requestAnimationFrame(frame);
}

if (!shotName) {
  showBanner(state, 'Lanternfall Terraces',
    'Defeat the Raiders — or light the shrine', 2.4);
  announceTurn(activeUnit(state));
  // The Skitter is fastest: the battle opens on a Raider activation.
  const first = activeUnit(state);
  if (first && first.side === 'raider') {
    schedule(900, () => runEnemyActivation(first));
  }
}
requestAnimationFrame(frame);

// Keep tree-shaken helpers referenced for the dossier outline.
export { reachableTiles, strikableRaiders, checkEnd };

// state.js — the battle as data and its turn structure. Initiative is by
// speed, Wardens and Raiders interleaved, so the turn-order strip is a real
// planning tool: you can see the Skitter acts before your Archer and move
// her out of its reach. This module owns rounds, activations, the shrine
// objective, win/lose, the combat log and floating feedback text; main.js
// owns animation timing and input on top of it.

import { MAX_ROUNDS, SHRINE_GOAL } from './config.js';
import { SHRINE_TILE, reachableTiles } from './map.js';
import { makeRng } from './random.js';
import { classOf, createRoster, living } from './units.js';

export function createGame(seed = 1) {
  const state = {
    seed,
    rng: makeRng(seed * 2654435761),
    units: createRoster(),
    round: 1,
    order: [],            // unit ids in initiative order for this round
    turnIndex: 0,
    activeId: null,
    phase: 'player',      // 'player' | 'enemy' | 'anim' | 'over'
    mode: 'move',         // 'move' | 'action' | 'ability' | 'inspect'
    cursor: { x: 3, y: 6 },
    hover: null,          // tile under the mouse
    inspectId: null,      // unit shown in the card when not the active one
    reachable: new Map(), // move overlay for the active unit
    movedFrom: null,      // tile the active unit started on (undo move)
    hasMoved: false,
    previewId: null,      // enemy the damage preview is showing
    abilityTiles: [],     // highlighted tiles while targeting an ability
    shrineProgress: 0,
    winner: null,         // 'warden' | 'raider'
    winReason: '',
    log: [],
    floaters: [],         // {x, y (tile coords), text, sub, color, age, life}
    banner: null,         // {title, sub, age, life}
    helpOpen: false,
    soundOn: true,
    frozen: false,        // screenshot scenes: render one staged frame
    clock: 0,             // seconds, for pulses and water
    stats: { damageDealt: 0, healed: 0, raidersDown: 0, wardensDown: 0 },
  };
  beginRound(state);
  addLog(state, 'The Raiders hold the shrine terrace. Light the lantern, Wardens.');
  return state;
}

export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function activeUnit(state) {
  return unitById(state, state.activeId);
}

export function addLog(state, text, kind = 'info') {
  state.log.push({ text, kind });
  if (state.log.length > 40) state.log.shift();
}

export function addFloater(state, tileX, tileY, text, color, sub = '') {
  state.floaters.push({ x: tileX, y: tileY, text, sub, color, age: 0, life: 1.6 });
}

export function showBanner(state, title, sub = '', life = 1.8) {
  state.banner = { title, sub, age: 0, life };
}

// Initiative: fastest first; ties go to the Warden, then to roster order.
export function initiativeOrder(units) {
  return living(units)
    .slice()
    .sort((a, b) => {
      const bySpeed = classOf(b).speed - classOf(a).speed;
      if (bySpeed) return bySpeed;
      if (a.side !== b.side) return a.side === 'warden' ? -1 : 1;
      return a.id - b.id;
    })
    .map((u) => u.id);
}

export function beginRound(state) {
  for (const unit of state.units) {
    unit.acted = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;
  }
  state.order = initiativeOrder(state.units);
  state.turnIndex = 0;
  startActivation(state);
}

// Point the game at the unit whose activation is current, skipping the dead.
export function startActivation(state) {
  while (state.turnIndex < state.order.length) {
    const unit = unitById(state, state.order[state.turnIndex]);
    if (unit && unit.alive && !unit.acted) break;
    state.turnIndex += 1;
  }
  const unit = unitById(state, state.order[state.turnIndex]);
  if (!unit) return null;
  state.activeId = unit.id;
  state.inspectId = null;
  state.previewId = null;
  state.mode = 'move';
  state.hasMoved = false;
  state.movedFrom = { x: unit.x, y: unit.y };
  state.cursor = { x: unit.x, y: unit.y };
  state.reachable = reachableTiles(unit, state.units);
  state.phase = unit.side === 'warden' ? 'player' : 'enemy';
  return unit;
}

// Close the active unit's activation: shrine progress, then advance the
// initiative pointer, rolling into a new round (or nightfall) as needed.
// Returns the next unit to act, or null when the battle has ended.
export function endActivation(state) {
  const unit = activeUnit(state);
  if (unit) {
    unit.acted = true;
    if (unit.alive && unit.side === 'warden'
        && unit.x === SHRINE_TILE.x && unit.y === SHRINE_TILE.y) {
      state.shrineProgress += 1;
      addLog(state, `${unit.name} tends the shrine lantern (${state.shrineProgress}/${SHRINE_GOAL}).`, 'good');
      addFloater(state, unit.x, unit.y, 'LANTERN LIT ' + state.shrineProgress + '/' + SHRINE_GOAL, '#ffd97a');
    }
  }
  if (checkEnd(state)) return null;
  state.turnIndex += 1;
  const next = startActivation(state);
  if (next) return next;
  // Everyone has acted: a new round, unless night has fallen.
  state.round += 1;
  if (state.round > MAX_ROUNDS) {
    state.winner = 'raider';
    state.winReason = 'Night fell and the lantern stayed dark.';
    state.phase = 'over';
    return null;
  }
  addLog(state, `— Round ${state.round} —`);
  beginRound(state);
  return activeUnit(state);
}

export function checkEnd(state) {
  if (state.winner) return true;
  const wardens = living(state.units, 'warden').length;
  const raiders = living(state.units, 'raider').length;
  if (state.shrineProgress >= SHRINE_GOAL) {
    state.winner = 'warden';
    state.winReason = 'The shrine lantern burns again over the terraces.';
  } else if (raiders === 0) {
    state.winner = 'warden';
    state.winReason = 'Every Ash Raider is driven from the terraces.';
  } else if (wardens === 0) {
    state.winner = 'raider';
    state.winReason = 'The last Warden has fallen.';
  }
  if (state.winner) {
    state.phase = 'over';
    return true;
  }
  return false;
}

// Refresh the move overlay after the active unit's position changes.
export function refreshReachable(state) {
  const unit = activeUnit(state);
  state.reachable = unit ? reachableTiles(unit, state.units) : new Map();
}

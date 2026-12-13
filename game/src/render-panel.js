// render-panel.js — everything around the board: the title header with
// round and phase, the initiative turn-order strip, the active unit card,
// the damage-preview card (or objective and terrain legend when nothing is
// targeted), action buttons, the combat log, control hints, and the help
// and victory/defeat overlays. Buttons are laid out here and hit-tested by
// input.js from the same rectangles, so what you see is what you click.

import { BOARD, COLORS, MAX_ROUNDS, OBJECTIVE_TEXT, PANEL, SHRINE_GOAL, VIEW } from './config.js';
import { previewAttack } from './combat.js';
import { terrainAt } from './map.js';
import { activeUnit, unitById } from './state.js';
import { classOf, displayName, effectiveArmor, hpFraction, living } from './units.js';
import { drawUnitFigure } from './render-units.js';

const PX = PANEL.x;
const PW = PANEL.width;
const INNER = PX + 16;
const INNER_W = PW - 32;

function card(ctx, x, y, w, h, title) {
  ctx.fillStyle = COLORS.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 16, y + 24);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      if (lines >= maxLines) return y + lines * lineHeight;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineHeight);
    lines += 1;
  }
  return y + lines * lineHeight;
}

export function drawHeader(ctx, state) {
  ctx.fillStyle = '#16222b';
  ctx.fillRect(0, 0, VIEW.width, 72);
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(0, 72, VIEW.width, 3);
  // Lantern mark.
  const glow = ctx.createRadialGradient(46, 34, 2, 46, 34, 30);
  glow.addColorStop(0, 'rgba(255, 217, 122, 0.9)');
  glow.addColorStop(1, 'rgba(255, 217, 122, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(14, 2, 64, 64);
  ctx.fillStyle = '#3d2c18';
  ctx.fillRect(37, 18, 18, 26);
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillRect(40.5, 22, 11, 18);
  ctx.fillStyle = '#fff6d8';
  ctx.fillRect(43.5, 26, 5, 10);

  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '900 31px Georgia, serif';
  ctx.fillText('LANTERNFALL TERRACES', 78, 38);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText('Five Lantern Wardens hold the terraces against the Ash Raiders', 79, 60);

  // Round, phase and shrine pills on the right.
  const unit = activeUnit(state);
  const phaseText = state.phase === 'over'
    ? (state.winner === 'warden' ? 'VICTORY' : 'DEFEAT')
    : state.phase === 'enemy' || (unit && unit.side === 'raider')
      ? `Raider turn — ${unit ? unit.name : ''}`
      : `Your move — ${unit ? unit.name : ''}`;
  const pills = [
    `ROUND ${Math.min(state.round, MAX_ROUNDS)} / ${MAX_ROUNDS}`,
    phaseText,
    `SHRINE ${'●'.repeat(state.shrineProgress)}${'○'.repeat(Math.max(0, SHRINE_GOAL - state.shrineProgress))}`,
    `RAIDERS LEFT ${living(state.units, 'raider').length}`,
  ];
  ctx.font = '900 15px system-ui, sans-serif';
  let x = VIEW.width - 24;
  for (let i = pills.length - 1; i >= 0; i -= 1) {
    const w = ctx.measureText(pills[i]).width + 26;
    x -= w;
    ctx.fillStyle = i === 1
      ? (state.phase === 'enemy' ? '#5a2e22' : '#1d5f5c')
      : COLORS.panelCard;
    ctx.beginPath();
    ctx.roundRect(x, 18, w, 36, 18);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = COLORS.parchment;
    ctx.textAlign = 'center';
    ctx.fillText(pills[i], x + w / 2, 41);
    x -= 10;
  }
}

function drawTurnOrder(ctx, state) {
  card(ctx, PX, 80, PW, 118, `TURN ORDER — ROUND ${Math.min(state.round, MAX_ROUNDS)}  (fastest first)`);
  const chipW = 65;
  const chipH = 36;
  const gap = 6.6;
  state.order.forEach((id, index) => {
    const unit = unitById(state, id);
    if (!unit) return;
    const col = index % 6;
    const row = Math.floor(index / 6);
    const x = INNER + col * (chipW + gap);
    const y = 110 + row * (chipH + 6);
    const isActive = id === state.activeId && state.phase !== 'over';
    ctx.save();
    if (!unit.alive) ctx.globalAlpha = 0.32;
    else if (unit.acted) ctx.globalAlpha = 0.55;
    ctx.fillStyle = isActive ? '#5c4a1e' : COLORS.panelCard;
    ctx.beginPath();
    ctx.roundRect(x, y, chipW, chipH, 8);
    ctx.fill();
    ctx.lineWidth = isActive ? 3 : 1.6;
    ctx.strokeStyle = isActive ? COLORS.goldBright
      : unit.side === 'warden' ? COLORS.warden : COLORS.ember;
    ctx.stroke();
    drawUnitFigure(ctx, unit.classId, unit.side, x + 17, y + 17, 0.52, state.clock + unit.id);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.parchment;
    ctx.font = '900 12.5px system-ui, sans-serif';
    ctx.fillText(unit.name.slice(0, 6), x + 31, y + 16);
    // Mini HP bar.
    ctx.fillStyle = '#3a2c28';
    ctx.fillRect(x + 31, y + 21, 29, 5);
    ctx.fillStyle = hpFraction(unit) > 0.35 ? '#69c96b' : '#e85d4b';
    ctx.fillRect(x + 31, y + 21, 29 * hpFraction(unit), 5);
    if (!unit.alive) {
      ctx.strokeStyle = '#e85d4b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 5);
      ctx.lineTo(x + chipW - 5, y + chipH - 5);
      ctx.moveTo(x + chipW - 5, y + 5);
      ctx.lineTo(x + 5, y + chipH - 5);
      ctx.stroke();
    } else if (unit.acted) {
      ctx.fillStyle = COLORS.muted;
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillText('✓', x + chipW - 14, y + 15);
    }
    ctx.restore();
  });
}

function statBox(ctx, x, y, label, value) {
  ctx.fillStyle = COLORS.panelCard;
  ctx.beginPath();
  ctx.roundRect(x, y, 62, 40, 7);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.muted;
  ctx.font = '900 10.5px system-ui, sans-serif';
  ctx.fillText(label, x + 31, y + 15);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText(String(value), x + 31, y + 34);
}

function drawUnitCard(ctx, state) {
  const inspected = state.inspectId ? unitById(state, state.inspectId) : null;
  const unit = inspected && inspected.alive ? inspected : activeUnit(state);
  card(ctx, PX, 206, PW, 132, unit
    ? (unit.id === state.activeId ? 'NOW ACTING' : 'INSPECTING')
    : 'UNIT');
  if (!unit) return;
  const cls = classOf(unit);
  // Portrait plinth.
  ctx.fillStyle = unit.side === 'warden' ? '#1d4038' : '#3d2a20';
  ctx.beginPath();
  ctx.roundRect(INNER, 238, 92, 88, 10);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'warden' ? COLORS.warden : COLORS.ember;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawUnitFigure(ctx, unit.classId, unit.side, INNER + 46, 278, 1.35, state.clock + unit.id);

  const tx = INNER + 106;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '900 23px Georgia, serif';
  ctx.fillText(displayName(unit), tx, 256);
  // HP bar.
  ctx.fillStyle = '#3a2c28';
  ctx.beginPath();
  ctx.roundRect(tx, 264, 250, 15, 7);
  ctx.fill();
  ctx.fillStyle = hpFraction(unit) > 0.5 ? '#69c96b' : hpFraction(unit) > 0.25 ? '#e8b84b' : '#e85d4b';
  ctx.beginPath();
  ctx.roundRect(tx, 264, Math.max(12, 250 * hpFraction(unit)), 15, 7);
  ctx.fill();
  ctx.fillStyle = '#10202a';
  ctx.font = '900 12.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, tx + 125, 276);
  ctx.textAlign = 'left';
  const stats = [
    ['ATK', cls.atk],
    ['ARMOR', effectiveArmor(unit, state.round)],
    ['MOVE', cls.move / 2],
    ['RANGE', cls.range[0] === cls.range[1] ? cls.range[0] : `${cls.range[0]}–${cls.range[1]}`],
    ['SPEED', cls.speed],
  ];
  stats.forEach(([label, value], i) => statBox(ctx, tx + i * 66, 286, label, value));
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.parchmentDim;
  ctx.font = '600 13.5px system-ui, sans-serif';
  const terrain = terrainAt(unit.x, unit.y);
  const abilityText = cls.ability
    ? `${cls.ability.name}${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ' — ready'} · on ${terrain.name}`
    : `${cls.blurb} · on ${terrain.name}`;
  wrapText(ctx, abilityText, INNER, 333, INNER_W, 16, 1);
}

function drawPreviewCard(ctx, state) {
  const attacker = activeUnit(state);
  const defender = state.previewId ? unitById(state, state.previewId) : null;
  if (attacker && defender && defender.alive && attacker.side === 'warden'
      && defender.side === 'raider' && state.phase === 'player') {
    const preview = previewAttack(state, attacker, defender, { ...(state.previewOpts || {}), ...(state.previewFrom ? { fromX: state.previewFrom.x, fromY: state.previewFrom.y } : {}) });
    card(ctx, PX, 346, PW, 150, 'DAMAGE PREVIEW — click the Raider to strike');
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.parchment;
    ctx.font = '900 20px Georgia, serif';
    ctx.fillText(`${attacker.name}  →  ${defender.name}, ${classOf(defender).name}`, INNER, 393);
    const boxes = [
      ['HIT', `${preview.hitChance}%`],
      ['DAMAGE', `${preview.dmgMin}–${preview.dmgMax}`],
      ['CRIT', `${preview.critChance}%`],
      ['TARGET HP', `${defender.hp}`],
    ];
    boxes.forEach(([label, value], i) => {
      const x = INNER + i * 107;
      ctx.fillStyle = i === 0 && preview.hitChance < 60 ? '#5a2e22' : COLORS.panelCard;
      ctx.beginPath();
      ctx.roundRect(x, 401, 99, 50, 9);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.muted;
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.fillText(label, x + 49.5, 419);
      ctx.fillStyle = i === 1 ? COLORS.goldBright : COLORS.parchment;
      ctx.font = '900 24px system-ui, sans-serif';
      ctx.fillText(value, x + 49.5, 444);
    });
    ctx.textAlign = 'left';
    ctx.font = '700 14.5px system-ui, sans-serif';
    let y = 469;
    if (preview.modifiers.length) {
      ctx.fillStyle = COLORS.parchmentDim;
      ctx.fillText(preview.modifiers.map((m) => m.label).join('   ·   '), INNER, y);
      y += 21;
    }
    if (preview.kills) {
      ctx.fillStyle = COLORS.good;
      ctx.fillText('✓ Even the weakest hit finishes this Raider — no counterattack.', INNER, y);
    } else if (preview.counter) {
      ctx.fillStyle = '#ffb59d';
      ctx.fillText(
        `Counterattack if it survives: ${preview.counter.hitChance}% to hit for ${preview.counter.dmgMin}–${preview.counter.dmgMax}.`,
        INNER, y);
    } else {
      ctx.fillStyle = COLORS.muted;
      ctx.fillText('No counterattack: it cannot reach back from there.', INNER, y);
    }
    return;
  }

  // No target: objective, shrine progress and the terrain legend.
  card(ctx, PX, 346, PW, 150, 'OBJECTIVE');
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '700 15.5px system-ui, sans-serif';
  wrapText(ctx, OBJECTIVE_TEXT, INNER, 392, INNER_W, 20, 3);
  const legend = [
    ['#3f8455', 'Forest: -20% to be hit'],
    ['#c6c782', 'High terrace: +10% hit, +1 dmg'],
    ['#c2a878', 'Road / bridge: fast movement'],
    ['#2f6489', 'River: impassable'],
  ];
  legend.forEach(([color, label], i) => {
    const x = INNER + (i % 2) * 216;
    const y = 455 + Math.floor(i / 2) * 26;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y - 13, 20, 20, 4);
    ctx.fill();
    ctx.fillStyle = COLORS.parchmentDim;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(label, x + 27, y + 2);
  });
}

// Button rectangles, shared by rendering and input hit-testing.
export function panelButtons(state) {
  const unit = activeUnit(state);
  const playerTurn = state.phase === 'player' && unit && unit.side === 'warden';
  const ability = unit ? classOf(unit).ability : null;
  const buttons = [];
  const half = (INNER_W - 10) / 2;
  buttons.push({
    id: 'attack', x: INNER, y: 504, w: half, h: 46,
    label: state.mode === 'action' ? '⚔ Choose a target…' : '⚔ Attack',
    sub: unit ? `range ${classOf(unit).range.join('–')}` : '',
    enabled: playerTurn && state.mode !== 'ability',
    accent: state.mode === 'action',
  });
  buttons.push({
    id: 'ability', x: INNER + half + 10, y: 504, w: half, h: 46,
    label: ability ? `✦ ${ability.name}` : '✦ No ability',
    sub: !ability ? '' : unit.cooldown > 0 ? `ready in ${unit.cooldown} round${unit.cooldown > 1 ? 's' : ''}` : 'ready',
    enabled: playerTurn && !!ability && unit.cooldown <= 0,
    accent: state.mode === 'ability',
  });
  buttons.push({
    id: 'wait', x: INNER, y: 558, w: half, h: 42,
    label: '⏭ End turn (Wait)', sub: 'E',
    enabled: playerTurn, accent: false,
  });
  buttons.push({
    id: 'undo', x: INNER + half + 10, y: 558, w: half, h: 42,
    label: '↩ Undo move', sub: 'Esc',
    enabled: playerTurn && state.hasMoved && state.mode === 'action',
    accent: false,
  });
  const third = (INNER_W - 20) / 3;
  buttons.push({ id: 'help', x: INNER, y: 608, w: third, h: 34, label: '? Help (H)', enabled: true });
  buttons.push({
    id: 'sound', x: INNER + third + 10, y: 608, w: third, h: 34,
    label: state.soundOn ? '♪ Sound on' : '♪ Sound off', enabled: true,
  });
  buttons.push({
    id: 'restart', x: INNER + (third + 10) * 2, y: 608, w: third, h: 34,
    label: '⟳ Restart (R)', enabled: true,
  });
  return buttons;
}

function drawButtons(ctx, state) {
  for (const button of panelButtons(state)) {
    ctx.save();
    if (!button.enabled) ctx.globalAlpha = 0.42;
    ctx.fillStyle = button.accent ? '#5c4a1e' : COLORS.panelCard;
    ctx.beginPath();
    ctx.roundRect(button.x, button.y, button.w, button.h, 10);
    ctx.fill();
    ctx.strokeStyle = button.accent ? COLORS.goldBright : COLORS.panelEdge;
    ctx.lineWidth = button.accent ? 2.6 : 1.6;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.parchment;
    ctx.font = `900 ${button.h > 40 ? 17 : 14.5}px system-ui, sans-serif`;
    ctx.fillText(button.label, button.x + button.w / 2,
      button.y + (button.sub ? button.h / 2 - 1 : button.h / 2 + 6));
    if (button.sub) {
      ctx.fillStyle = COLORS.muted;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(button.sub, button.x + button.w / 2, button.y + button.h / 2 + 16);
    }
    ctx.restore();
  }
}

function drawLog(ctx, state) {
  card(ctx, PX, 650, PW, 120, 'BATTLE LOG');
  ctx.textAlign = 'left';
  ctx.font = '600 14px system-ui, sans-serif';
  const lines = state.log.slice(-5);
  lines.forEach((entry, i) => {
    ctx.fillStyle = entry.kind === 'good' ? COLORS.good
      : entry.kind === 'bad' ? COLORS.bad
        : entry.kind === 'hit' ? COLORS.goldBright : COLORS.parchmentDim;
    const text = entry.text.length > 58 ? entry.text.slice(0, 57) + '…' : entry.text;
    ctx.fillText(text, INNER, 693 + i * 18);
  });
}

function drawFooter(ctx, state) {
  const x = BOARD.x - 8;
  const y = BOARD.y + BOARD.rows * BOARD.tile + 18;
  const w = BOARD.cols * BOARD.tile + 16;
  card(ctx, x, y, w, 62, null);
  ctx.textAlign = 'left';
  const focus = state.hover || state.cursor;
  let line1 = 'Click a blue tile to move · click a bracketed Raider to attack · arrows + Enter work too';
  if (state.mode === 'action') line1 = 'Click a bracketed Raider to strike, use the ability, undo the move, or end the turn';
  if (state.mode === 'ability') line1 = 'Choose the highlighted target for the ability — Esc cancels';
  if (state.phase === 'enemy') line1 = 'The Raiders are moving… watch the turn order for who acts next';
  if (state.phase === 'over') line1 = 'Press R or click Restart to play the terraces again';
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '700 15.5px system-ui, sans-serif';
  ctx.fillText(line1, x + 16, y + 26);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 13.5px system-ui, sans-serif';
  let line2 = 'H help · M sound · E end turn · Tab inspect next unit';
  if (focus) {
    const terrain = terrainAt(focus.x, focus.y);
    line2 = `${terrain.name} — ${terrain.note}`;
  }
  ctx.fillText(line2, x + 16, y + 48);
}

export function drawBanner(ctx, state) {
  if (!state.banner) return;
  const { title, sub, age, life } = state.banner;
  const alpha = Math.min(1, age / 0.18, Math.max(0, (life - age) / 0.35));
  const cx = BOARD.x + (BOARD.cols * BOARD.tile) / 2;
  const cy = BOARD.y + 120;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '900 40px Georgia, serif';
  const w = Math.max(ctx.measureText(title).width, 340) + 64;
  ctx.fillStyle = 'rgba(16, 28, 36, 0.92)';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - 44, w, sub ? 96 : 76, 14);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText(title, cx, cy + 8);
  if (sub) {
    ctx.fillStyle = COLORS.parchment;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(sub, cx, cy + 38);
  }
  ctx.restore();
}

export function drawHelpOverlay(ctx, state) {
  if (!state.helpOpen) return;
  ctx.fillStyle = 'rgba(8, 14, 18, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 190;
  const y = 70;
  const w = 900;
  const h = 660;
  card(ctx, x, y, w, h, null);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.goldBright;
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText('How to hold the terraces', x + 40, y + 58);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '600 17px system-ui, sans-serif';
  const left = [
    ['Goal', 'Defeat all six Ash Raiders, or end two Warden activations on the Lantern Shrine (top-right) to light it. If round 12 ends first, night falls and you lose.'],
    ['Turns', 'Units act in speed order, Wardens and Raiders interleaved — see the turn-order strip. On your Warden\'s turn: move along the blue tiles, then attack, use the ability, or wait. You may attack without moving, and undo a move before acting.'],
    ['Combat', 'Hover a bracketed Raider for the damage preview: hit chance with terrain modifiers, damage band, crit chance, and the counterattack. Forest cover is -20% to be hit; high ground is +10% and +1 damage.'],
  ];
  const right = [
    ['Abilities', 'Shield Wall guards allies · Piercing Lunge hits hard · Lantern Volley splashes a tile · Mend heals 9 · Shove barges a Raider away (the river hurts). Each has a cooldown.'],
    ['Terrain', 'Roads and the bridge are fast. Forest and terraces are slow. The river is impassable except at the bridge — hold it, or rush the shrine.'],
    ['Controls', 'Mouse: click tiles, Raiders and buttons. Keyboard: arrows/WASD move the cursor, Enter confirms, E ends the turn, Esc cancels/undoes, Tab inspects, H help, M sound, R restart.'],
  ];
  const column = (items, cx) => {
    let cy = y + 104;
    for (const [heading, body] of items) {
      ctx.fillStyle = COLORS.gold;
      ctx.font = '900 19px system-ui, sans-serif';
      ctx.fillText(heading, cx, cy);
      cy += 8;
      ctx.fillStyle = COLORS.parchment;
      ctx.font = '600 16px system-ui, sans-serif';
      cy = wrapText(ctx, body, cx, cy + 20, 392, 22, 8) + 26;
    }
  };
  column(left, x + 40);
  column(right, x + 468);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.muted;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('Press H or click anywhere to return to the battle', x + w / 2, y + h - 30);
}

export function drawEndOverlay(ctx, state) {
  if (state.phase !== 'over') return;
  ctx.fillStyle = 'rgba(8, 14, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 620;
  const h = 380;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2 - 20;
  card(ctx, x, y, w, h, null);
  ctx.strokeStyle = state.winner === 'warden' ? COLORS.gold : COLORS.ember;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.stroke();
  ctx.textAlign = 'center';
  // Lantern, lit or dark.
  const cx = x + w / 2;
  if (state.winner === 'warden') {
    const glow = ctx.createRadialGradient(cx, y + 78, 4, cx, y + 78, 90);
    glow.addColorStop(0, 'rgba(255, 217, 122, 0.95)');
    glow.addColorStop(1, 'rgba(255, 217, 122, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 90, y - 12, 180, 180);
  }
  ctx.fillStyle = '#3d2c18';
  ctx.fillRect(cx - 17, y + 48, 34, 52);
  ctx.fillStyle = state.winner === 'warden' ? COLORS.goldBright : '#4a423e';
  ctx.fillRect(cx - 11, y + 56, 22, 36);
  ctx.fillStyle = state.winner === 'warden' ? COLORS.goldBright : COLORS.ember;
  ctx.font = '900 52px Georgia, serif';
  ctx.fillText(state.winner === 'warden' ? 'VICTORY' : 'DEFEAT', cx, y + 168);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(state.winReason, cx, y + 204);
  const stats = [
    [`Rounds`, `${Math.min(state.round, MAX_ROUNDS)}`],
    [`Raiders down`, `${state.stats.raidersDown} / 6`],
    [`Wardens standing`, `${living(state.units, 'warden').length} / 5`],
    [`Damage dealt`, `${state.stats.damageDealt}`],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 52 + i * 136;
    ctx.fillStyle = COLORS.panelCard;
    ctx.beginPath();
    ctx.roundRect(sx, y + 238, 124, 62, 10);
    ctx.fill();
    ctx.fillStyle = COLORS.muted;
    ctx.font = '900 11.5px system-ui, sans-serif';
    ctx.fillText(label.toUpperCase(), sx + 62, y + 260);
    ctx.fillStyle = COLORS.parchment;
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText(value, sx + 62, y + 290);
  });
  ctx.fillStyle = COLORS.goldBright;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('Press R or click Restart to play again', cx, y + 344);
}

export function drawPanel(ctx, state) {
  drawHeader(ctx, state);
  drawTurnOrder(ctx, state);
  drawUnitCard(ctx, state);
  drawPreviewCard(ctx, state);
  drawButtons(ctx, state);
  drawLog(ctx, state);
  drawFooter(ctx, state);
}

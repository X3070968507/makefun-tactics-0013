// render-board.js — the terraces and everything drawn on them under the
// units: grass, pine forest, high-terrace contours, the animated river and
// its stone bridge, the old road, and the Lantern Shrine with its glow and
// lighting progress. Overlays sit translucent above the terrain so the
// board is never hidden: blue move tiles with a dotted path preview, red
// brackets on Raiders you can strike, violet ability tiles, and the cursor.

import { BOARD, COLORS, SHRINE_GOAL } from './config.js';
import {
  SHRINE_TILE, attackTargetsFrom, manhattan, terrainIdAt, tileCenter, tileKey, tilesInRange, unitAt,
} from './map.js';
import { tileHash } from './random.js';
import { activeUnit } from './state.js';
import { classOf } from './units.js';

const T = BOARD.tile;

function tileRect(x, y) {
  return { px: BOARD.x + x * T, py: BOARD.y + y * T };
}

function drawGrass(ctx, x, y, base, dark) {
  const { px, py } = tileRect(x, y);
  ctx.fillStyle = base;
  ctx.fillRect(px, py, T, T);
  // Deterministic tufts and speckle.
  for (let i = 0; i < 7; i += 1) {
    const hx = tileHash(x, y, i * 3 + 1);
    const hy = tileHash(x, y, i * 3 + 2);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const gx = px + 6 + hx * (T - 12);
    const gy = py + 8 + hy * (T - 14);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2.5, gy - 6);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 5, gy - 7);
    ctx.stroke();
  }
}

function drawPine(ctx, cx, cy, s, tone) {
  ctx.fillStyle = '#5d4326';
  ctx.fillRect(cx - 2 * s, cy + 6 * s, 4 * s, 8 * s);
  for (let layer = 0; layer < 3; layer += 1) {
    const w = (15 - layer * 3.6) * s;
    const topY = cy - (20 - layer * 8) * s;
    const baseY = cy + (8 - layer * 8) * s;
    ctx.beginPath();
    ctx.moveTo(cx - w, baseY);
    ctx.lineTo(cx, topY);
    ctx.lineTo(cx + w, baseY);
    ctx.closePath();
    ctx.fillStyle = tone[layer];
    ctx.fill();
  }
}

function drawTerrainTile(ctx, state, x, y) {
  const id = terrainIdAt(x, y);
  const { px, py } = tileRect(x, y);
  const checker = (x + y) % 2 === 0;
  if (id === 'plain') {
    drawGrass(ctx, x, y, checker ? '#7fae5a' : '#76a653', 'rgba(52, 92, 40, 0.55)');
  } else if (id === 'forest') {
    drawGrass(ctx, x, y, checker ? '#5d8a4c' : '#568245', 'rgba(34, 66, 34, 0.6)');
    const tones = ['#2e5d3a', '#35704a', '#3f8455'];
    drawPine(ctx, px + 17, py + 26, 0.95, tones);
    drawPine(ctx, px + 43, py + 20, 1.1, tones);
    drawPine(ctx, px + 31, py + 44, 0.85, tones);
  } else if (id === 'hill' || id === 'shrine') {
    // Terraced contour bands, lighter toward the top.
    const bands = ['#a8b06a', '#b7bc74', '#c6c782', '#d3d291'];
    bands.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(px, py + i * (T / 4), T, T / 4 + 1);
    });
    ctx.strokeStyle = 'rgba(110, 108, 58, 0.65)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(px, py + i * (T / 4));
      ctx.quadraticCurveTo(px + T / 2, py + i * (T / 4) - 7, px + T, py + i * (T / 4));
      ctx.stroke();
    }
    drawGrassSpeckle(ctx, x, y);
    if (id === 'shrine') drawShrine(ctx, state, px, py);
  } else if (id === 'water') {
    const grad = ctx.createLinearGradient(px, py, px, py + T);
    grad.addColorStop(0, '#3d7ea6');
    grad.addColorStop(1, '#2f6489');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, T, T);
    ctx.strokeStyle = 'rgba(190, 230, 250, 0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const wy = py + 14 + i * 18;
      const drift = Math.sin(state.clock * 1.6 + x * 1.3 + i * 2.1) * 5;
      ctx.beginPath();
      ctx.moveTo(px + 8 + drift, wy);
      ctx.quadraticCurveTo(px + 20 + drift, wy - 5, px + 32 + drift, wy);
      ctx.quadraticCurveTo(px + 44 + drift, wy + 5, px + 54 + drift, wy);
      ctx.stroke();
    }
  } else if (id === 'road' || id === 'bridge') {
    if (id === 'bridge') {
      ctx.fillStyle = '#2f6489';
      ctx.fillRect(px, py, T, T);
    } else {
      drawGrass(ctx, x, y, checker ? '#7fae5a' : '#76a653', 'rgba(52, 92, 40, 0.4)');
    }
    // Packed-earth road bed (or bridge deck) running east-west.
    ctx.fillStyle = id === 'bridge' ? '#9a8b74' : '#c2a878';
    ctx.fillRect(px, py + 13, T, T - 26);
    ctx.fillStyle = id === 'bridge' ? '#87765f' : '#b1986a';
    ctx.fillRect(px, py + 13, T, 4);
    ctx.fillRect(px, py + T - 17, T, 4);
    if (id === 'bridge') {
      ctx.strokeStyle = 'rgba(70, 58, 44, 0.7)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(px + i * (T / 4), py + 13);
        ctx.lineTo(px + i * (T / 4), py + T - 13);
        ctx.stroke();
      }
      ctx.fillStyle = '#6e5f4c';
      ctx.fillRect(px, py + 8, T, 5);
      ctx.fillRect(px, py + T - 13, T, 5);
    } else {
      for (let i = 0; i < 5; i += 1) {
        const hx = tileHash(x, y, 40 + i);
        const hy = tileHash(x, y, 60 + i);
        ctx.fillStyle = 'rgba(120, 98, 64, 0.55)';
        ctx.beginPath();
        ctx.ellipse(px + 6 + hx * (T - 12), py + 18 + hy * (T - 36), 3.4, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Grid line.
  ctx.strokeStyle = 'rgba(24, 38, 30, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
}

function drawGrassSpeckle(ctx, x, y) {
  const { px, py } = tileRect(x, y);
  for (let i = 0; i < 4; i += 1) {
    const hx = tileHash(x, y, 90 + i);
    const hy = tileHash(x, y, 110 + i);
    ctx.fillStyle = 'rgba(90, 96, 44, 0.5)';
    ctx.beginPath();
    ctx.ellipse(px + 8 + hx * (T - 16), py + 8 + hy * (T - 16), 3, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShrine(ctx, state, px, py) {
  const cx = px + T / 2;
  const cy = py + T / 2;
  const lit = state.shrineProgress / SHRINE_GOAL;
  const glow = ctx.createRadialGradient(cx, cy - 6, 2, cx, cy - 6, 44);
  glow.addColorStop(0, `rgba(255, 217, 122, ${0.35 + lit * 0.55})`);
  glow.addColorStop(1, 'rgba(255, 217, 122, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - 14, py - 14, T + 28, T + 28);
  // Stone ring.
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = '#8d9291';
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * 22, cy + 10 + Math.sin(a) * 9, 5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern post and lantern.
  ctx.fillStyle = '#5d4326';
  ctx.fillRect(cx - 2.5, cy - 16, 5, 30);
  ctx.fillRect(cx - 11, cy - 30, 22, 5);
  ctx.fillStyle = '#3d2c18';
  ctx.fillRect(cx - 8, cy - 25, 16, 19);
  ctx.fillStyle = lit > 0 ? COLORS.goldBright : '#c8b98a';
  ctx.fillRect(cx - 5.5, cy - 22, 11, 13);
  ctx.fillStyle = '#fff6d8';
  ctx.fillRect(cx - 2.5, cy - 19, 5, 7);
  // Lighting progress pips.
  for (let i = 0; i < SHRINE_GOAL; i += 1) {
    ctx.beginPath();
    ctx.arc(cx - 8 + i * 16, py + T - 7, 5, 0, Math.PI * 2);
    ctx.fillStyle = i < state.shrineProgress ? COLORS.goldBright : 'rgba(30,40,36,0.55)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#3d2c18';
    ctx.stroke();
  }
}

function bracketTile(ctx, x, y, color, inset = 3, arm = 13, width = 3.4) {
  const { px, py } = tileRect(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  const corners = [
    [px + inset, py + inset, 1, 1],
    [px + T - inset, py + inset, -1, 1],
    [px + inset, py + T - inset, 1, -1],
    [px + T - inset, py + T - inset, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * arm, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * arm);
    ctx.stroke();
  }
}

function fillTile(ctx, x, y, fill) {
  const { px, py } = tileRect(x, y);
  ctx.fillStyle = fill;
  ctx.fillRect(px + 1, py + 1, T - 2, T - 2);
}

// Raiders the active Warden could strike this activation: from where she
// stands in action mode, or from any reachable tile while still to move.
export function strikableRaiders(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'warden' || state.phase !== 'player') return [];
  const found = new Map();
  const origins = state.mode === 'move' && !state.hasMoved
    ? [...state.reachable.values()]
    : [{ x: unit.x, y: unit.y }];
  for (const origin of origins) {
    for (const target of attackTargetsFrom(unit, state.units, origin.x, origin.y)) {
      found.set(target.id, target);
    }
  }
  return [...found.values()];
}

export function drawBoard(ctx, state) {
  // Board frame.
  ctx.fillStyle = '#22333d';
  ctx.beginPath();
  ctx.roundRect(BOARD.x - 8, BOARD.y - 8, BOARD.cols * T + 16, BOARD.rows * T + 16, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < BOARD.rows; y += 1) {
    for (let x = 0; x < BOARD.cols; x += 1) drawTerrainTile(ctx, state, x, y);
  }

  const unit = activeUnit(state);
  const playerTurn = state.phase === 'player' && unit && unit.side === 'warden';

  if (playerTurn && state.mode === 'move') {
    // Move overlay: translucent blue, terrain still readable beneath.
    for (const tile of state.reachable.values()) {
      if (tile.x === unit.x && tile.y === unit.y) continue;
      fillTile(ctx, tile.x, tile.y, COLORS.moveTile);
      const { px, py } = tileRect(tile.x, tile.y);
      ctx.strokeStyle = 'rgba(150, 226, 255, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 2.5, py + 2.5, T - 5, T - 5);
      // Remaining movement pips in the corner.
      const left = classOf(unit).move - tile.cost;
      ctx.fillStyle = 'rgba(220, 245, 255, 0.9)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      if (left > 0) ctx.fillText(String(left / 2 % 1 ? (left / 2).toFixed(1) : left / 2), px + 5, py + 14);
    }
    // Dotted path to the hovered / cursor tile.
    const focus = state.hover || state.cursor;
    const entry = focus && state.reachable.get(tileKey(focus.x, focus.y));
    if (entry && entry.path.length > 1) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([2, 8]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      entry.path.forEach((step, i) => {
        const c = tileCenter(step.x, step.y);
        if (i === 0) ctx.moveTo(c.px, c.py);
        else ctx.lineTo(c.px, c.py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  if (playerTurn && (state.mode === 'action' || state.mode === 'ability')) {
    // Full weapon/ability range ring, outlined only.
    const ability = classOf(unit).ability;
    const range = state.mode === 'ability' && ability && ability.range
      ? ability.range : classOf(unit).range;
    for (const tile of tilesInRange(unit.x, unit.y, range[0], range[1])) {
      const { px, py } = tileRect(tile.x, tile.y);
      ctx.strokeStyle = state.mode === 'ability'
        ? 'rgba(207, 154, 255, 0.55)' : 'rgba(255, 106, 77, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 3.5, py + 3.5, T - 7, T - 7);
    }
  }

  if (playerTurn && state.mode === 'ability') {
    for (const tile of state.abilityTiles) {
      fillTile(ctx, tile.x, tile.y, tile.kind === 'heal' ? COLORS.healTile : COLORS.abilityTile);
      // Brackets only where a unit actually stands, so the wash stays light.
      if (unitAt(state.units, tile.x, tile.y)) {
        bracketTile(ctx, tile.x, tile.y, tile.kind === 'heal' ? '#6effaa' : COLORS.abilityEdge, 4, 12, 3);
      }
    }
    // Volley splash preview around the hovered tile.
    if (state.abilityArea) {
      for (const tile of state.abilityArea) fillTile(ctx, tile.x, tile.y, 'rgba(255, 150, 60, 0.4)');
    }
  }

  if (playerTurn && state.mode !== 'ability') {
    for (const target of strikableRaiders(state)) {
      fillTile(ctx, target.x, target.y, COLORS.attackTile);
      bracketTile(ctx, target.x, target.y, COLORS.attackEdge);
    }
  }

  // Shrine marker pulse so the objective tile is findable at a glance.
  const pulse = 0.5 + Math.sin(state.clock * 3) * 0.5;
  ctx.strokeStyle = `rgba(255, 217, 122, ${0.45 + pulse * 0.4})`;
  ctx.lineWidth = 2.4;
  const shrineRect = tileRect(SHRINE_TILE.x, SHRINE_TILE.y);
  ctx.strokeRect(shrineRect.px + 2, shrineRect.py + 2, T - 4, T - 4);

  // Active unit marker: gold brackets and a bobbing chevron.
  if (unit && unit.alive && state.phase !== 'over') {
    bracketTile(ctx, unit.x, unit.y, COLORS.goldBright, 1.5, 15, 3.6);
    const c = tileCenter(unit.x, unit.y);
    const bobY = Math.sin(state.clock * 4) * 3;
    ctx.beginPath();
    ctx.moveTo(c.px - 9, BOARD.y + unit.y * T - 14 + bobY);
    ctx.lineTo(c.px + 9, BOARD.y + unit.y * T - 14 + bobY);
    ctx.lineTo(c.px, BOARD.y + unit.y * T - 4 + bobY);
    ctx.closePath();
    ctx.fillStyle = COLORS.goldBright;
    ctx.fill();
  }

  // Keyboard cursor / mouse hover.
  const focus = state.hover || state.cursor;
  if (focus && state.phase === 'player') {
    bracketTile(ctx, focus.x, focus.y, '#ffffff', 6, 10, 2.6);
  }
}

// Floating combat text: damage, misses with their reason, heals, lantern pips.
export function drawFloaters(ctx, state) {
  ctx.textAlign = 'center';
  for (const floater of state.floaters) {
    const c = tileCenter(floater.x, floater.y);
    const rise = floater.age * 34;
    const alpha = Math.max(0, 1 - floater.age / floater.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10, 18, 22, 0.9)';
    const y = c.py - 46 - rise;
    ctx.strokeText(floater.text, c.px, y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, c.px, y);
    if (floater.sub) {
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeText(floater.sub, c.px, y + 19);
      ctx.fillStyle = '#f3e7cf';
      ctx.fillText(floater.sub, c.px, y + 19);
    }
    ctx.restore();
  }
}

export { manhattan };

// render-units.js — the fighters themselves, drawn as vector silhouettes so
// every class reads at a glance: the Warden's kite shield, the Lancer's
// pennanted spear, the Archer's bow, the Mender's glowing lantern staff,
// the Bulwark's door-wide pauldrons — against horned Raiders, a cinder
// slinger, an ember hexer, a beam-swinging brute and a crouched skitter.
// Also HP bars, side rings, acted dimming, guard pips and hit flashes.

import { BOARD, COLORS } from './config.js';
import { tileCenter } from './map.js';
import { classOf, hpFraction } from './units.js';

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function limb(ctx, x1, y1, x2, y2, width, color) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
}

// One fighter, centred at (cx, cy) with feet near cy + 24*s. `s` scales the
// roughly 54px-tall figure (1 on the board, larger in the unit card).
export function drawUnitFigure(ctx, classId, side, cx, cy, s, time = 0) {
  const warden = side === 'warden';
  const cloth = warden ? COLORS.warden : COLORS.raider;
  const clothDark = warden ? COLORS.wardenDark : COLORS.raiderDark;
  const trim = warden ? COLORS.gold : COLORS.ember;
  const skin = warden ? '#e8b98d' : '#b98a6d';
  const bob = Math.sin(time * 2.2 + cx * 0.05) * 0.8 * s;
  const top = cy - 26 * s + bob;
  ctx.save();
  ctx.translate(cx, top);
  ctx.scale(s, s);

  // Cloak / body mass. The Brute and Bulwark are built wider; the Skitter
  // crouches low.
  const wide = classId === 'bulwark' || classId === 'brute' ? 17
    : classId === 'skitter' ? 11 : 13;
  const bodyTop = classId === 'skitter' ? 26 : 16;
  poly(ctx, [[-wide, 50], [-wide + 3, bodyTop], [wide - 3, bodyTop], [wide, 50]], clothDark);
  poly(ctx, [[-wide + 4, 50], [-wide + 6, bodyTop + 4], [wide - 6, bodyTop + 4], [wide - 4, 50]], cloth);
  // Belt and trim.
  ctx.fillStyle = trim;
  ctx.fillRect(-wide + 4, 38, (wide - 4) * 2, 3);
  circle(ctx, 0, 39.5, 2.6, warden ? COLORS.goldBright : COLORS.emberBright);

  // Head.
  const headY = classId === 'skitter' ? 20 : 10;
  circle(ctx, 0, headY, classId === 'brute' ? 6.5 : 7.5, skin);
  // Eyes: two dark points, ember-lit for Raiders.
  circle(ctx, -2.6, headY + 0.5, 1.1, warden ? '#26313a' : COLORS.emberBright);
  circle(ctx, 2.6, headY + 0.5, 1.1, warden ? '#26313a' : COLORS.emberBright);

  if (classId === 'warden') {
    // Crested helm.
    poly(ctx, [[-8, headY - 2], [0, headY - 11], [8, headY - 2], [8, headY + 1], [-8, headY + 1]], '#8fa3ad');
    poly(ctx, [[-2, headY - 11], [3, headY - 16], [4, headY - 8]], COLORS.gold);
    // Kite shield with a lantern emblem.
    poly(ctx, [[-19, 18], [-6, 15], [-6, 36], [-12.5, 47], [-19, 36]], COLORS.wardenDark);
    poly(ctx, [[-17, 20], [-8, 17.6], [-8, 34], [-12.5, 43], [-17, 34]], COLORS.warden);
    circle(ctx, -12.5, 27, 3.4, COLORS.goldBright);
    circle(ctx, -12.5, 27, 1.7, '#fff3c4');
    // Short sword raised.
    limb(ctx, 11, 26, 17, 14, 4.5, cloth);
    limb(ctx, 17, 14, 23, 2, 3, '#d7e3e8');
    limb(ctx, 14.5, 16.5, 19.5, 11.5, 2.4, COLORS.gold);
  } else if (classId === 'lancer') {
    poly(ctx, [[-8, headY - 1], [0, headY - 10], [8, headY - 1], [8, headY + 2], [-8, headY + 2]], '#7d929e');
    poly(ctx, [[0, headY - 10], [10, headY - 14], [6, headY - 6]], COLORS.warden);
    // Long spear on the diagonal, gold pennant.
    limb(ctx, -14, 46, 20, -8, 3.2, '#8a6238');
    poly(ctx, [[20, -8], [27, -16], [22, -2]], '#e8f0f2');
    poly(ctx, [[15, 0], [26, 3], [14, 7]], COLORS.gold);
    limb(ctx, 8, 28, 13, 20, 4.5, cloth);
    circle(ctx, -11, 30, 7, COLORS.wardenDark);
    circle(ctx, -11, 30, 4.6, COLORS.warden);
  } else if (classId === 'archer') {
    // Hood.
    poly(ctx, [[-9, headY + 4], [-6, headY - 9], [2, headY - 12], [9, headY - 4], [8, headY + 5], [4, headY - 2], [-4, headY - 2]], COLORS.wardenDark);
    // Bow arc and string on the left.
    ctx.beginPath();
    ctx.arc(-13, 24, 17, Math.PI * 0.62, Math.PI * 1.38);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#8a6238';
    ctx.stroke();
    limb(ctx, -19.5, 9, -19.5, 39, 1.2, '#e8e0c8');
    limb(ctx, -19.5, 24, -4, 24, 1.6, '#c9a86a');
    poly(ctx, [[-4, 24], [-9, 21.5], [-9, 26.5]], '#e8f0f2');
    limb(ctx, -8, 26, -17, 24, 4.2, cloth);
    // Quiver.
    poly(ctx, [[9, 18], [15, 15], [13, 32], [8, 30]], '#6e4f2a');
    limb(ctx, 12, 15, 15, 7, 1.6, '#c9a86a');
    limb(ctx, 10, 16, 11, 8, 1.6, '#c9a86a');
  } else if (classId === 'mender') {
    // Soft cap and scarf.
    poly(ctx, [[-8, headY - 1], [-4, headY - 9], [6, headY - 9], [8, headY - 1]], COLORS.gold);
    ctx.fillStyle = COLORS.wardenCloth;
    ctx.fillRect(-7, headY + 6, 14, 4);
    // Lantern staff: the glow is the class silhouette.
    limb(ctx, 14, 50, 14, 2, 3, '#8a6238');
    const glow = ctx.createRadialGradient(14, 6, 1, 14, 6, 17);
    glow.addColorStop(0, 'rgba(255, 224, 138, 0.95)');
    glow.addColorStop(0.4, 'rgba(255, 190, 80, 0.45)');
    glow.addColorStop(1, 'rgba(255, 190, 80, 0)');
    circle(ctx, 14, 6, 17, glow);
    ctx.fillStyle = '#5d4326';
    ctx.fillRect(9.5, 0, 9, 12);
    ctx.fillStyle = COLORS.goldBright;
    ctx.fillRect(11, 2, 6, 8);
    limb(ctx, 8, 27, 13, 20, 4.2, cloth);
    // Satchel with a pale cross.
    ctx.fillStyle = COLORS.wardenCloth;
    ctx.fillRect(-16, 32, 10, 11);
    ctx.fillStyle = COLORS.warden;
    ctx.fillRect(-12.5, 34, 3, 7);
    ctx.fillRect(-14.5, 36, 7, 3);
  } else if (classId === 'bulwark') {
    poly(ctx, [[-8, headY - 2], [0, headY - 10], [8, headY - 2], [8, headY + 2], [-8, headY + 2]], '#6f858f');
    ctx.fillStyle = '#26313a';
    ctx.fillRect(-6, headY - 1, 12, 2.4);
    // Door-wide pauldrons.
    circle(ctx, -16, 19, 8.5, '#7d929e');
    circle(ctx, 16, 19, 8.5, '#7d929e');
    circle(ctx, -16, 19, 5.5, COLORS.warden);
    circle(ctx, 16, 19, 5.5, COLORS.warden);
    // War hammer.
    limb(ctx, 15, 34, 22, 12, 3.4, '#8a6238');
    ctx.fillStyle = '#93a7b1';
    ctx.fillRect(15, 2, 15, 11);
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(15, 6, 15, 3);
    limb(ctx, -14, 28, -18, 40, 5, cloth);
  } else if (classId === 'raider') {
    // Horned helm.
    poly(ctx, [[-8, headY - 1], [0, headY - 9], [8, headY - 1], [8, headY + 2], [-8, headY + 2]], '#5a4f45');
    poly(ctx, [[-7, headY - 5], [-16, headY - 13], [-13, headY - 2]], '#d8cbb2');
    poly(ctx, [[7, headY - 5], [16, headY - 13], [13, headY - 2]], '#d8cbb2');
    // Jagged blade.
    limb(ctx, 11, 27, 17, 17, 4.5, cloth);
    poly(ctx, [[17, 17], [26, 4], [24, 12], [27, 10], [20, 20]], '#c8b9a4');
    // Round buckler.
    circle(ctx, -13, 29, 8, COLORS.raiderDark);
    circle(ctx, -13, 29, 5.4, '#6b5a48');
    circle(ctx, -13, 29, 2, COLORS.ember);
  } else if (classId === 'slinger') {
    poly(ctx, [[-8, headY + 3], [-5, headY - 8], [5, headY - 8], [8, headY + 3], [4, headY - 1], [-4, headY - 1]], COLORS.raiderDark);
    // Sling whirling overhead with a burning cinder.
    limb(ctx, 9, 24, 15, 12, 4.2, cloth);
    ctx.beginPath();
    ctx.ellipse(13, 4, 11, 5, -0.5, 0, Math.PI * 2);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#c9a86a';
    ctx.stroke();
    const glow = ctx.createRadialGradient(22, 0, 0.5, 22, 0, 9);
    glow.addColorStop(0, 'rgba(255, 176, 58, 0.95)');
    glow.addColorStop(1, 'rgba(255, 122, 51, 0)');
    circle(ctx, 22, 0, 9, glow);
    circle(ctx, 22, 0, 3, COLORS.emberBright);
    // Cinder pouch.
    poly(ctx, [[-16, 34], [-7, 32], [-8, 44], [-15, 44]], '#6b5a48');
    circle(ctx, -11.5, 36, 2, COLORS.ember);
  } else if (classId === 'brute') {
    // Charred beam over one shoulder.
    limb(ctx, -20, 6, 18, 20, 7, '#4a3524');
    limb(ctx, -20, 6, 18, 20, 3, '#2c1e13');
    circle(ctx, -19, 6, 3, COLORS.ember);
    // Massive spiked pauldrons.
    poly(ctx, [[-24, 24], [-15, 12], [-6, 20], [-8, 30], [-20, 30]], '#5a4f45');
    poly(ctx, [[24, 24], [15, 12], [6, 20], [8, 30], [20, 30]], '#5a4f45');
    poly(ctx, [[-17, 14], [-15, 4], [-11, 13]], '#d8cbb2');
    poly(ctx, [[17, 14], [15, 4], [11, 13]], '#d8cbb2');
    limb(ctx, 14, 30, 17, 21, 6, cloth);
    limb(ctx, -14, 30, -19, 42, 6, cloth);
  } else if (classId === 'hexer') {
    // Tall pointed cowl.
    poly(ctx, [[-9, headY + 5], [-4, headY - 20], [3, headY - 14], [9, headY + 5], [4, headY - 1], [-4, headY - 1]], COLORS.raiderDark);
    circle(ctx, 0, headY - 19, 2.4, COLORS.ember);
    // Floating ember orb, cupped hand beneath.
    const glow = ctx.createRadialGradient(16, 16, 1, 16, 16, 14);
    glow.addColorStop(0, 'rgba(255, 176, 58, 0.95)');
    glow.addColorStop(1, 'rgba(255, 122, 51, 0)');
    circle(ctx, 16, 16, 14, glow);
    circle(ctx, 16, 16, 4.6, COLORS.emberBright);
    circle(ctx, 14.5, 14.5, 1.8, '#fff0c0');
    limb(ctx, 8, 30, 15, 23, 4.2, cloth);
    // Tattered robe hem.
    poly(ctx, [[-13, 50], [-8, 44], [-3, 50], [2, 44], [7, 50], [12, 44], [13, 50]], COLORS.raiderDark);
  } else if (classId === 'skitter') {
    // Eared hood, crouched.
    poly(ctx, [[-8, headY + 3], [-9, headY - 11], [-3, headY - 5], [3, headY - 5], [9, headY - 11], [8, headY + 3], [4, headY - 1], [-4, headY - 1]], COLORS.raiderDark);
    // Twin daggers low and wide.
    limb(ctx, -9, 34, -16, 40, 4, cloth);
    limb(ctx, 9, 34, 16, 40, 4, cloth);
    poly(ctx, [[-16, 40], [-24, 46], [-15, 45]], '#c8b9a4');
    poly(ctx, [[16, 40], [24, 46], [15, 45]], '#c8b9a4');
  }
  ctx.restore();
}

// All units on the board, back row first, with rings, HP bars and labels.
export function drawUnits(ctx, state) {
  const sorted = state.units
    .filter((u) => u.alive || u.deathFade > 0)
    .slice()
    .sort((a, b) => a.fy - b.fy);
  for (const unit of sorted) {
    const { px, py } = tileCenter(unit.fx, unit.fy);
    const lungeX = unit.lunge > 0 ? unit.lungeDx * 14 * Math.sin(unit.lunge * Math.PI) : 0;
    const lungeY = unit.lunge > 0 ? unit.lungeDy * 14 * Math.sin(unit.lunge * Math.PI) : 0;
    ctx.save();
    if (!unit.alive) ctx.globalAlpha = Math.max(0, 1 - unit.deathFade);
    if (unit.alive && unit.acted && state.phase !== 'over') ctx.globalAlpha = 0.55;

    // Ground shadow and side ring.
    ctx.beginPath();
    ctx.ellipse(px, py + 24, 21, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 18, 22, 0.35)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px, py + 24, 20, 6.5, 0, 0, Math.PI * 2);
    ctx.lineWidth = unit.id === state.activeId ? 3.4 : 2.2;
    ctx.strokeStyle = unit.id === state.activeId
      ? COLORS.goldBright
      : unit.side === 'warden' ? COLORS.warden : COLORS.ember;
    ctx.stroke();

    drawUnitFigure(ctx, unit.classId, unit.side, px + lungeX, py + lungeY, 1, state.clock + unit.id);

    if (unit.flash > 0) {
      ctx.globalAlpha = Math.min(0.75, unit.flash);
      circle(ctx, px + lungeX, py - 2, 24, '#ffffff');
      ctx.globalAlpha = 1;
    }

    if (unit.alive) {
      // HP bar with the number, so strength reads without arithmetic.
      const w = 44;
      const x = px - w / 2;
      const y = py - 40;
      ctx.fillStyle = 'rgba(10, 18, 22, 0.78)';
      ctx.fillRect(x - 1, y - 1, w + 2, 9);
      ctx.fillStyle = '#3a2c28';
      ctx.fillRect(x, y, w, 7);
      const frac = hpFraction(unit);
      ctx.fillStyle = frac > 0.5 ? '#69c96b' : frac > 0.25 ? '#e8b84b' : '#e85d4b';
      ctx.fillRect(x, y, w * frac, 7);
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${unit.hp}`, px, y + 7);
      // Guard pip from Shield Wall.
      if (state.round <= unit.guardUntilRound && unit.guardArmor > 0) {
        ctx.fillStyle = COLORS.gold;
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.fillText('⛨', px + 27, y + 8);
      }
      // Name label for the active and hovered unit only: no board clutter.
      const hovered = state.hover && state.hover.x === unit.x && state.hover.y === unit.y;
      if (unit.id === state.activeId || hovered || unit.id === state.previewId) {
        ctx.font = 'bold 12px system-ui, sans-serif';
        const label = `${unit.name} · ${classOf(unit).name}`;
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(13, 24, 31, 0.88)';
        ctx.beginPath();
        ctx.roundRect(px - tw / 2, py + 28, tw, 18, 5);
        ctx.fill();
        ctx.fillStyle = unit.side === 'warden' ? '#bfe8df' : '#ffc9a8';
        ctx.fillText(label, px, py + 41);
      }
    }
    ctx.restore();
  }
}

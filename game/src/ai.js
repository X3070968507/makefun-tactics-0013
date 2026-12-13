// ai.js — how an Ash Raider spends its activation. It scores every tile it
// can reach against every Warden it could strike from there: expected
// damage, a kill bonus, a premium on fragile high-value targets (the
// Mender and Archer), minus the counterattack it would eat, plus terrain
// sense (forest cover and high ground are worth points). With no attack in
// reach it advances on the nearest Warden — or on the shrine, if the
// Wardens are close to lighting it and must be driven off.

import { expectedDamage, previewAttack } from './combat.js';
import { SHRINE_TILE, attackTargetsFrom, manhattan, reachableTiles, terrainAt } from './map.js';
import { classOf, living } from './units.js';

const TARGET_VALUE = { mender: 26, archer: 20, lancer: 10, warden: 6, bulwark: 0 };

function terrainScore(x, y) {
  const terrain = terrainAt(x, y);
  return terrain.cover * 0.35 + terrain.height * 5;
}

function scoreAttack(state, unit, tile, target) {
  // Preview as if standing on the candidate tile.
  const ghost = { ...unit, x: tile.x, y: tile.y };
  const preview = previewAttack(state, ghost, target);
  let score = expectedDamage(state, ghost, target) * 10;
  if (preview.dmgMin >= target.hp) score += 70;          // certain kill
  else if (preview.dmgMax >= target.hp) score += 34;     // possible kill
  score += TARGET_VALUE[target.classId] || 0;
  score += (1 - target.hp / target.maxHp) * 14;          // finish the wounded
  if (preview.counter) {
    score -= (preview.counter.hitChance / 100)
      * ((preview.counter.dmgMin + preview.counter.dmgMax) / 2) * 7;
  }
  // Ranged Raiders prefer to keep their distance band, not hug the target.
  const [minRange] = classOf(unit).range;
  if (minRange >= 2) {
    const d = manhattan(tile.x, tile.y, target.x, target.y);
    score += Math.min(d, 4) * 2;
  }
  return score;
}

export function planEnemyActivation(state, unit) {
  const wardens = living(state.units, 'warden');
  const reachable = reachableTiles(unit, state.units);
  let best = null;

  for (const tile of reachable.values()) {
    const targets = attackTargetsFrom(unit, state.units, tile.x, tile.y);
    const base = terrainScore(tile.x, tile.y) - tile.cost * 0.15;
    if (targets.length) {
      for (const target of targets) {
        const score = base + scoreAttack(state, unit, tile, target);
        if (!best || score > best.score) {
          best = { score, tile, action: { type: 'attack', targetId: target.id } };
        }
      }
    } else {
      // Advance: toward the nearest Warden, or the shrine if it is threatened.
      const shrineThreat = state.shrineProgress > 0;
      let goalDist = Infinity;
      for (const warden of wardens) {
        goalDist = Math.min(goalDist, manhattan(tile.x, tile.y, warden.x, warden.y));
      }
      if (shrineThreat) {
        goalDist = Math.min(goalDist,
          manhattan(tile.x, tile.y, SHRINE_TILE.x, SHRINE_TILE.y) - 1);
      }
      const score = base - goalDist * 6;
      if (!best || score > best.score) {
        best = { score, tile, action: { type: 'wait' } };
      }
    }
  }

  if (!best) return { path: [{ x: unit.x, y: unit.y }], action: { type: 'wait' } };
  return { path: best.tile.path, action: best.action };
}

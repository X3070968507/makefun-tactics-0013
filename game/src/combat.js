// combat.js — the arithmetic of a fight and its resolution. previewAttack
// is what the damage-preview card shows before the player commits: hit
// chance with every modifier named, the damage band, crit chance, and the
// counterattack coming back. resolveAttack rolls the same numbers, applies
// damage, and reports events the caller turns into floaters, log lines and
// sound — including *why* a shot missed, so feedback teaches the terrain.

import { CRIT_CHANCE, CRIT_MULTIPLIER, CLASSES } from './config.js';
import { manhattan, terrainAt, terrainIdAt } from './map.js';
import { classOf, effectiveArmor } from './units.js';

function clampHit(value) {
  return Math.max(30, Math.min(97, Math.round(value)));
}

// The named modifiers between an attacker on (ax, ay) and a defender.
export function hitModifiers(attacker, defender, ax = attacker.x, ay = attacker.y) {
  const mods = [];
  const atkTerrain = terrainAt(ax, ay);
  const defTerrain = terrainAt(defender.x, defender.y);
  if (atkTerrain.height > defTerrain.height) {
    mods.push({ label: 'High ground +10%', value: 10 });
  }
  if (defTerrain.cover > 0) {
    mods.push({
      label: `${defTerrain.name} cover -${defTerrain.cover}%`,
      value: -defTerrain.cover,
    });
  }
  const distance = manhattan(ax, ay, defender.x, defender.y);
  if (distance >= 4) mods.push({ label: 'Long shot -8%', value: -8 });
  return mods;
}

export function damageBand(attacker, defender, round, opts = {}) {
  const cls = classOf(attacker);
  let armor = effectiveArmor(defender, round);
  if (opts.ignoreArmor) armor = Math.max(0, armor - opts.ignoreArmor);
  let base = cls.atk - armor + (opts.bonusDamage || 0);
  const ax = opts.fromX !== undefined ? opts.fromX : attacker.x;
  const ay = opts.fromY !== undefined ? opts.fromY : attacker.y;
  if (terrainAt(ax, ay).height > terrainAt(defender.x, defender.y).height) {
    base += 1;
  }
  return { min: Math.max(1, base - 1), max: Math.max(1, base + 2), base: Math.max(1, base) };
}

export function previewAttack(state, attacker, defender, opts = {}) {
  const cls = classOf(attacker);
  const mods = hitModifiers(attacker, defender, opts.fromX, opts.fromY);
  const hitChance = clampHit(cls.hit + mods.reduce((sum, m) => sum + m.value, 0));
  const band = damageBand(attacker, defender, state.round, opts);
  const preview = {
    attacker, defender,
    hitChance,
    modifiers: mods,
    dmgMin: band.min,
    dmgMax: band.max,
    critChance: CRIT_CHANCE,
    kills: band.min >= defender.hp,
    counter: null,
  };
  // A surviving defender strikes back at half strength if the attacker is
  // inside the defender's own range — shown before you commit, not after.
  if (!opts.noCounter) {
    const [dMin, dMax] = classOf(defender).range;
    const distance = manhattan(opts.fromX !== undefined ? opts.fromX : attacker.x, opts.fromY !== undefined ? opts.fromY : attacker.y, defender.x, defender.y);
    if (distance >= dMin && distance <= dMax && band.min < defender.hp) {
      const cMods = hitModifiers(defender, attacker);
      const cBand = damageBand(defender, attacker, state.round);
      preview.counter = {
        hitChance: clampHit(classOf(defender).hit + cMods.reduce((s, m) => s + m.value, 0)),
        dmgMin: Math.max(1, Math.floor(cBand.min / 2)),
        dmgMax: Math.max(1, Math.floor(cBand.max / 2)),
      };
    }
  }
  return preview;
}

function missReason(attacker, defender) {
  const defId = terrainIdAt(defender.x, defender.y);
  if (defId === 'forest') return 'the pines swallowed the blow';
  if (defId === 'hill' || defId === 'shrine') return 'struck the terrace edge';
  const distance = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (distance >= 3) return 'fell short at long range';
  return 'glanced off armor';
}

// Roll one strike. Mutates defender.hp / alive; returns an event describing
// what happened for floaters, log and sound.
export function rollStrike(state, attacker, defender, opts = {}) {
  const preview = previewAttack(state, attacker, defender, { ...opts, noCounter: true });
  const roll = state.rng.int(1, 100);
  if (roll > preview.hitChance) {
    return {
      type: 'miss', attacker, defender, damage: 0,
      reason: missReason(attacker, defender), hitChance: preview.hitChance,
    };
  }
  const band = damageBand(attacker, defender, state.round, opts);
  let damage = state.rng.int(band.min, band.max);
  const crit = state.rng.chance(CRIT_CHANCE);
  if (crit) damage = Math.round(damage * CRIT_MULTIPLIER);
  defender.hp -= damage;
  defender.flash = 1;
  const died = defender.hp <= 0;
  if (died) {
    defender.hp = 0;
    defender.alive = false;
    defender.deathFade = 0.0001;
  }
  return {
    type: crit ? 'crit' : 'hit', attacker, defender, damage, died,
    hitChance: preview.hitChance,
  };
}

// A full exchange: the attack, then the counterattack if the defender is
// still standing and can reach. Returns the list of strike events.
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [rollStrike(state, attacker, defender, opts)];
  const first = events[0];
  if (!first.died && defender.alive && !opts.noCounter) {
    const [dMin, dMax] = classOf(defender).range;
    const distance = manhattan(opts.fromX !== undefined ? opts.fromX : attacker.x, opts.fromY !== undefined ? opts.fromY : attacker.y, defender.x, defender.y);
    if (distance >= dMin && distance <= dMax) {
      const counter = rollStrike(state, defender, attacker, { counter: true });
      if (counter.damage > 0) {
        const full = counter.damage;
        counter.damage = Math.max(1, Math.floor(full / 2));
        // rollStrike already subtracted full damage; refund down to half.
        attacker.hp += full - counter.damage;
        if (attacker.hp > 0 && !attacker.alive) {
          attacker.alive = true;
          attacker.deathFade = 0;
        }
      }
      counter.type = counter.type === 'miss' ? 'counter-miss' : 'counter';
      counter.died = attacker.hp <= 0;
      if (counter.died) {
        attacker.hp = 0;
        attacker.alive = false;
        attacker.deathFade = 0.0001;
      }
      events.push(counter);
    }
  }
  return events;
}

export function healUnit(state, healer, target, amount = 9) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  return { type: 'heal', attacker: healer, defender: target, damage: -healed, healed };
}

// Expected damage of an attack, for the enemy AI's target scoring.
export function expectedDamage(state, attacker, defender, opts = {}) {
  const preview = previewAttack(state, attacker, defender, { ...opts, noCounter: true });
  const mean = (preview.dmgMin + preview.dmgMax) / 2;
  return (preview.hitChance / 100) * mean;
}

export { CLASSES };

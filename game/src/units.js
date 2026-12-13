// units.js — who is fighting: the five named Lantern Wardens deployed on the
// south-west terrace and the six Ash Raiders holding the shrine side of the
// river, plus the small helpers every other module asks about a unit.

import { CLASSES } from './config.js';

let nextId = 1;

export function makeUnit(classId, name, x, y) {
  const cls = CLASSES[classId];
  return {
    id: nextId++,
    classId,
    side: cls.side,
    name,
    x, y,
    // Float tile coordinates the renderer animates along a path; x/y above
    // are the logical tile and only change when a move completes.
    fx: x, fy: y,
    hp: cls.hp,
    maxHp: cls.hp,
    alive: true,
    acted: false,        // has taken its activation this round
    cooldown: 0,         // rounds until its ability is ready again
    guardArmor: 0,       // temporary armor from Shield Wall
    guardUntilRound: 0,
    flash: 0,            // hit-flash timer for the renderer
    lunge: 0,            // attack-lunge animation timer
    lungeDx: 0, lungeDy: 0,
    deathFade: 0,        // counts up after death, then the body is gone
  };
}

export function classOf(unit) {
  return CLASSES[unit.classId];
}

export function effectiveArmor(unit, round) {
  const guard = round <= unit.guardUntilRound ? unit.guardArmor : 0;
  return classOf(unit).armor + guard;
}

export function hpFraction(unit) {
  return Math.max(0, unit.hp) / unit.maxHp;
}

// The opening deployment. Wardens south-west of the river, Raiders spread
// across the east bank with the shrine at their backs.
export function createRoster() {
  nextId = 1;
  return [
    makeUnit('warden', 'Mara', 3, 6),
    makeUnit('lancer', 'Tovin', 4, 7),
    makeUnit('archer', 'Sera', 1, 8),
    makeUnit('mender', 'Lio', 2, 8),
    makeUnit('bulwark', 'Bram', 2, 7),
    makeUnit('skitter', 'Skrit', 7, 6),
    makeUnit('raider', 'Karg', 7, 4),
    makeUnit('raider', 'Rook', 10, 6),
    makeUnit('slinger', 'Vex', 10, 2),
    makeUnit('hexer', 'Sable', 11, 4),
    makeUnit('brute', 'Mogr', 9, 3),
  ];
}

export function living(units, side) {
  return units.filter((u) => u.alive && (!side || u.side === side));
}

export function shortName(unit) {
  return unit.name;
}

export function displayName(unit) {
  return unit.side === 'warden'
    ? `${unit.name} the ${classOf(unit).name}`
    : `${unit.name}, ${classOf(unit).name}`;
}

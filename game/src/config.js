// config.js — every constant the rest of the game reads: view geometry, the
// palette, terrain rules, and the ten unit classes (five Lantern Wardens the
// player commands, five Ash Raider kinds the enemy fields). Balance lives
// here and nowhere else, so a class tweak is a one-line change.

export const VIEW = { width: 1280, height: 800 };
export const BOARD = { x: 28, y: 88, tile: 62, cols: 12, rows: 10 };
export const PANEL = { x: 796, width: 456 };
export const MAX_ROUNDS = 12;          // night falls after round 12: defeat
export const SHRINE_GOAL = 2;          // end two activations on the shrine to light it
export const CRIT_CHANCE = 10;         // percent, every attacker
export const CRIT_MULTIPLIER = 1.5;

export const COLORS = {
  ink: '#17222b',
  parchment: '#f3e7cf',
  parchmentDim: '#cdbb96',
  panel: '#1d2a33',
  panelEdge: '#3d5566',
  panelCard: '#24363f',
  gold: '#f2b84b',
  goldBright: '#ffd97a',
  warden: '#2e8f86',
  wardenDark: '#1d5f5c',
  wardenCloth: '#f0e3c2',
  raider: '#4a423e',
  raiderDark: '#2c2724',
  ember: '#ff7a33',
  emberBright: '#ffb03a',
  moveTile: 'rgba(84, 200, 255, 0.34)',
  moveEdge: 'rgba(150, 226, 255, 0.95)',
  attackTile: 'rgba(255, 84, 64, 0.30)',
  attackEdge: '#ff6a4d',
  abilityTile: 'rgba(196, 132, 255, 0.20)',
  abilityEdge: '#cf9aff',
  healTile: 'rgba(110, 255, 170, 0.24)',
  good: '#7fe08a',
  bad: '#ff7a66',
  muted: '#9db4bd',
};

// Terrain rules. moveCost is in half-points so roads can be cheaper than
// plains: a unit with move 8 crosses four plains, eight road tiles, or two
// forests and a plain. cover subtracts from an attacker's hit chance when
// the defender stands here; height adds hit and damage for the attacker.
export const TERRAIN = {
  plain:  { name: 'Terrace Grass', moveCost: 2, cover: 0,  height: 0, passable: true,
            note: 'Open ground. No bonus.' },
  forest: { name: 'Pine Forest',   moveCost: 3, cover: 20, height: 0, passable: true,
            note: 'Cover: attackers suffer -20% to hit a unit here. Slow to cross.' },
  hill:   { name: 'High Terrace',  moveCost: 3, cover: 5,  height: 1, passable: true,
            note: 'High ground: +10% to hit and +1 damage attacking from here.' },
  water:  { name: 'River',         moveCost: 99, cover: 0, height: 0, passable: false,
            note: 'Impassable. Cross at the bridge.' },
  road:   { name: 'Old Road',      moveCost: 1, cover: 0,  height: 0, passable: true,
            note: 'Fast: half movement cost. No cover.' },
  bridge: { name: 'Stone Bridge',  moveCost: 1, cover: 0,  height: 0, passable: true,
            note: 'Fast crossing over the river. No cover.' },
  shrine: { name: 'Lantern Shrine', moveCost: 2, cover: 10, height: 1, passable: true,
            note: 'End two activations here to light the lantern and win.' },
};

// Unit classes. move is in half-points (see TERRAIN). range is Manhattan
// distance [min, max]. speed decides initiative order each round. Every
// Warden class carries one signature ability on a cooldown; Raiders fight
// plain but in greater numbers.
export const CLASSES = {
  warden: {
    name: 'Warden', side: 'warden', hp: 30, atk: 9, armor: 3, move: 8,
    range: [1, 1], speed: 6, hit: 88,
    ability: { id: 'guard', name: 'Shield Wall', cooldown: 3, target: 'self',
      desc: 'You and adjacent allies gain +3 armor until your next turn.' },
    blurb: 'Kite shield and short sword. Holds the line.',
  },
  lancer: {
    name: 'Lancer', side: 'warden', hp: 26, atk: 10, armor: 2, move: 10,
    range: [1, 2], speed: 8, hit: 86,
    ability: { id: 'lunge', name: 'Piercing Lunge', cooldown: 3, target: 'enemy', range: [1, 2],
      desc: 'A committed thrust: +4 damage, ignores 2 armor.' },
    blurb: 'Long spear strikes over the front rank.',
  },
  archer: {
    name: 'Archer', side: 'warden', hp: 20, atk: 9, armor: 1, move: 8,
    range: [2, 4], speed: 7, hit: 78,
    ability: { id: 'volley', name: 'Lantern Volley', cooldown: 4, target: 'tile', range: [2, 4],
      desc: 'Fire arrows rain on a tile and its neighbours: 5 damage to every Raider there.' },
    blurb: 'Longbow. Deadly from a high terrace, helpless up close.',
  },
  mender: {
    name: 'Lantern Mender', side: 'warden', hp: 21, atk: 6, armor: 1, move: 8,
    range: [1, 2], speed: 5, hit: 82,
    ability: { id: 'mend', name: 'Mend', cooldown: 2, target: 'ally', range: [0, 2],
      desc: 'Restore 9 HP to an ally (or yourself) within 2 tiles.' },
    blurb: 'Carries the spare lantern oil and the bandages.',
  },
  bulwark: {
    name: 'Bulwark', side: 'warden', hp: 40, atk: 8, armor: 5, move: 6,
    range: [1, 1], speed: 3, hit: 84,
    ability: { id: 'shove', name: 'Shove', cooldown: 2, target: 'enemy', range: [1, 1],
      desc: 'Barge an adjacent Raider one tile away and deal 3 damage. Into the river hurts more.' },
    blurb: 'A door with opinions. Very hard to move, or to hurt.',
  },
  raider: {
    name: 'Ash Raider', side: 'raider', hp: 24, atk: 9, armor: 2, move: 10,
    range: [1, 1], speed: 7, hit: 84,
    ability: null,
    blurb: 'Jagged blade, horned helm, no patience.',
  },
  slinger: {
    name: 'Cinder Slinger', side: 'raider', hp: 18, atk: 8, armor: 1, move: 8,
    range: [2, 3], speed: 8, hit: 76,
    ability: null,
    blurb: 'Hurls burning cinders from the back rank.',
  },
  brute: {
    name: 'Ash Brute', side: 'raider', hp: 42, atk: 11, armor: 4, move: 6,
    range: [1, 1], speed: 2, hit: 82,
    ability: null,
    blurb: 'Slow, enormous, and swinging a charred beam.',
  },
  hexer: {
    name: 'Ember Hexer', side: 'raider', hp: 19, atk: 10, armor: 1, move: 8,
    range: [1, 3], speed: 6, hit: 80,
    ability: null,
    blurb: 'An ember orb that burns through armor of the spirit.',
  },
  skitter: {
    name: 'Ash Skitter', side: 'raider', hp: 16, atk: 7, armor: 0, move: 12,
    range: [1, 1], speed: 10, hit: 88,
    ability: null,
    blurb: 'Twin daggers, first to move, first to bleed.',
  },
};

export const OBJECTIVE_TEXT =
  'Defeat every Ash Raider — or light the Lantern Shrine (end 2 activations on it) before night falls after round 12.';

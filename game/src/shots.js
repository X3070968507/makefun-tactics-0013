// shots.js — the staged scenes behind ?shot=cover|combat|volley|victory,
// used to take the entry's screenshots. Each scene is a real mid-battle
// position built with the game's own state: units placed and wounded,
// initiative order and acted flags set, overlays and previews computed by
// the same code the player sees, then frozen for one clean frame. Nothing
// here is drawn specially; if it shows in a screenshot, the game shows it.

import { tilesInRange } from './map.js';
import { addFloater, addLog, initiativeOrder, refreshReachable } from './state.js';

function place(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name);
  unit.x = x;
  unit.y = y;
  unit.fx = x;
  unit.fy = y;
  if (hp !== undefined) unit.hp = hp;
  unit.alive = unit.hp > 0;
  if (!unit.alive) unit.deathFade = 0.35;
  return unit;
}

function setActive(state, name, mode) {
  state.order = initiativeOrder(state.units);
  const unit = state.units.find((u) => u.name === name);
  state.turnIndex = state.order.indexOf(unit.id);
  state.activeId = unit.id;
  state.mode = mode;
  state.phase = unit.side === 'warden' ? 'player' : 'enemy';
  state.hasMoved = mode === 'action';
  state.movedFrom = { x: unit.x, y: unit.y };
  state.cursor = { x: unit.x, y: unit.y };
  state.hover = null;
  state.inspectId = null;
  // Everyone faster than the active unit has already acted this round.
  for (const id of state.order) {
    if (id === unit.id) break;
    state.units.find((u) => u.id === id).acted = true;
  }
  refreshReachable(state);
  return unit;
}

function previewOn(state, name) {
  const target = state.units.find((u) => u.name === name);
  state.previewId = target.id;
  const attacker = state.units.find((u) => u.id === state.activeId);
  state.previewFrom = { x: attacker.x, y: attacker.y };
  state.cursor = { x: target.x, y: target.y };
  state.hover = { x: target.x, y: target.y };
}

function freshLog(state, lines) {
  state.log = [];
  for (const [text, kind] of lines) addLog(state, text, kind);
}

// Cover: round 3, Sera the Archer on the high terrace with her full move
// overlay out, Raiders bracketed in bow range, and the damage preview open
// on Karg in the pines — forest cover and high ground both in the numbers.
function stageCover(state) {
  state.round = 3;
  state.shrineProgress = 1;
  place(state, 'Sera', 4, 2, 20);
  place(state, 'Mara', 5, 4, 24);
  place(state, 'Bram', 4, 4, 35);
  place(state, 'Tovin', 4, 5, 21);
  place(state, 'Lio', 3, 5, 18);
  place(state, 'Skrit', 6, 4, 11);
  place(state, 'Karg', 7, 3, 17);
  place(state, 'Vex', 9, 2, 18);
  place(state, 'Mogr', 9, 3, 31);
  place(state, 'Sable', 10, 4, 19);
  place(state, 'Rook', 8, 5, 24);
  setActive(state, 'Sera', 'move');
  previewOn(state, 'Karg');
  freshLog(state, [
    ['Skrit darts across the bridge and cuts Bram for 4.', 'bad'],
    ['Tovin spears Skrit for 8 from behind Mara.', 'hit'],
    ['Vex hurls a cinder at Mara — the bridge rail takes it.', 'info'],
    ['Sera to move. The shrine lantern is half-lit.', 'info'],
  ]);
}

// Combat: Mara has crossed the bridge and is about to strike Rook, counter
// preview and all, while Tovin's critical and a forest-cover miss still
// hang in the air from the activations just gone.
function stageCombat(state) {
  state.round = 4;
  state.shrineProgress = 1;
  place(state, 'Mara', 6, 4, 19);
  place(state, 'Rook', 7, 4, 13);
  place(state, 'Tovin', 7, 5, 16);
  place(state, 'Mogr', 8, 5, 22);
  place(state, 'Sera', 5, 3, 14);
  place(state, 'Vex', 8, 3, 18);
  place(state, 'Bram', 5, 4, 29);
  place(state, 'Lio', 4, 5, 21);
  place(state, 'Karg', 9, 4, 9);
  place(state, 'Sable', 10, 3, 19);
  place(state, 'Skrit', 7, 3, 0);
  state.stats.raidersDown = 1;
  setActive(state, 'Mara', 'action');
  previewOn(state, 'Rook');
  const mogr = state.units.find((u) => u.name === 'Mogr');
  const vex = state.units.find((u) => u.name === 'Vex');
  addFloater(state, mogr.x, mogr.y, '-9 CRIT!', '#ffd97a');
  addFloater(state, vex.x, vex.y, 'MISS', '#cfd8dc', 'the pines swallowed the blow');
  for (const floater of state.floaters) floater.age = 0.25;
  freshLog(state, [
    ['Tovin crits Mogr for 9 — the Brute staggers!', 'hit'],
    ['Sera shoots at Vex — misses, the pines swallowed the blow.', 'info'],
    ['Karg hacks Bram for 5; Bram counters for 3.', 'bad'],
    ['Mara to move, face to face with Rook on the road.', 'info'],
  ]);
}

// Volley: Sera targets her Lantern Volley into a Raider cluster guarding
// the shrine approach, splash tiles lit, ability range ring showing.
function stageVolley(state) {
  state.round = 5;
  state.shrineProgress = 1;
  place(state, 'Sera', 5, 2, 15);
  place(state, 'Mara', 5, 4, 18);
  place(state, 'Tovin', 6, 4, 13);
  place(state, 'Bram', 4, 4, 26);
  place(state, 'Lio', 4, 5, 14);
  place(state, 'Karg', 8, 3, 17);
  place(state, 'Rook', 8, 4, 20);
  place(state, 'Mogr', 9, 3, 28);
  place(state, 'Vex', 8, 2, 12);
  place(state, 'Sable', 10, 4, 19);
  place(state, 'Skrit', 7, 4, 6);
  const sera = setActive(state, 'Sera', 'ability');
  state.abilityTiles = tilesInRange(sera.x, sera.y, 2, 4)
    .map((t) => ({ ...t, kind: 'ability' }));
  state.abilityArea = [{ x: 8, y: 3 }, ...tilesInRange(8, 3, 1, 1)];
  state.cursor = { x: 8, y: 3 };
  state.hover = { x: 8, y: 3 };
  freshLog(state, [
    ['Skrit wounds Tovin for 5 and slips back.', 'bad'],
    ['Tovin holds the bridgehead against Rook.', 'info'],
    ['Vex scorches Mara for 6 from the pines.', 'bad'],
    ['Sera nocks a fire arrow — the Raiders are bunched up.', 'good'],
  ]);
}

// Victory: the shrine lantern lit on the far terrace, surviving Raiders
// fleeing east, the end card over the field it was won on.
function stageVictory(state) {
  state.round = 7;
  state.shrineProgress = 2;
  place(state, 'Lio', 10, 1, 12);
  place(state, 'Mara', 9, 1, 16);
  place(state, 'Sera', 9, 2, 11);
  place(state, 'Tovin', 10, 3, 9);
  place(state, 'Bram', 8, 2, 22);
  place(state, 'Karg', 11, 6, 8);
  place(state, 'Rook', 11, 4, 5);
  place(state, 'Skrit', 7, 4, 0);
  place(state, 'Vex', 8, 3, 0);
  place(state, 'Mogr', 9, 4, 0);
  place(state, 'Sable', 10, 5, 0);
  state.stats = { damageDealt: 87, healed: 18, raidersDown: 4, wardensDown: 0 };
  setActive(state, 'Lio', 'action');
  state.winner = 'warden';
  state.winReason = 'The shrine lantern burns again over the terraces.';
  state.phase = 'over';
  state.previewId = null;
  state.hover = null;
  freshLog(state, [
    ['Mara holds the terrace steps against Karg.', 'info'],
    ['Lio tends the shrine lantern (2/2).', 'good'],
    ['The light breaks the Raiders — they flee east!', 'good'],
  ]);
}

export function stageShot(name, state) {
  state.frozen = true;
  state.clock = 2.35;
  state.banner = null;
  state.floaters = [];
  state.helpOpen = false;
  if (name === 'combat') stageCombat(state);
  else if (name === 'volley') stageVolley(state);
  else if (name === 'victory') stageVictory(state);
  else stageCover(state);
  state.busy = false;
}

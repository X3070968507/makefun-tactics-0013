// map.js — the terraced battlefield itself: a hand-laid 12x10 grid split by
// a river with one stone bridge, pine forests for cover, high terraces in
// the north-east and south-west, an old road running east-west, and the
// Lantern Shrine on the far terrace. Also owns movement: Dijkstra over
// terrain costs gives the reachable-tile overlay and the path a unit walks.

import { BOARD, CLASSES, TERRAIN } from './config.js';

// One character per tile. . grass  F forest  H high terrace  ~ river
// R old road  B stone bridge  S Lantern Shrine
const MAP_ROWS = [
  '..FF..~~.HHH',
  '.F....~..HSH',
  '..F.H.~.F.H.',
  '....F.~FF...',
  'RRRRRBRRR.F.',
  '..F..~~.FF..',
  '.FF...~....F',
  'HH..F.~.F...',
  'H.R..~~..FF.',
  '..R...~...F.',
];

const CHAR_TO_TERRAIN = {
  '.': 'plain', F: 'forest', H: 'hill', '~': 'water',
  R: 'road', B: 'bridge', S: 'shrine',
};

export const SHRINE_TILE = { x: 10, y: 1 };

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
}

export function terrainIdAt(x, y) {
  if (!inBounds(x, y)) return 'water';
  return CHAR_TO_TERRAIN[MAP_ROWS[y][x]] || 'plain';
}

export function terrainAt(x, y) {
  return TERRAIN[terrainIdAt(x, y)];
}

export function tileKey(x, y) {
  return x + ',' + y;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Every tile `unit` can end its move on, with the cheapest cost and the path
// to walk there. Enemies block passage entirely; allies may be passed
// through but not stopped on. Water is never entered.
export function reachableTiles(unit, units) {
  const budget = CLASSES[unit.classId].move;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(tileKey(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const node = queue.shift();
    if (best.get(tileKey(node.x, node.y)).cost < node.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(nx, ny);
      if (!terrain.passable) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = node.cost + terrain.moveCost;
      if (cost > budget) continue;
      const key = tileKey(nx, ny);
      if (best.has(key) && best.get(key).cost <= cost) continue;
      const entry = { x: nx, y: ny, cost, path: [...node.path, { x: nx, y: ny }] };
      best.set(key, entry);
      queue.push(entry);
    }
  }
  // Standing still is always an option; stopping on an ally is not.
  for (const [key, entry] of [...best]) {
    const occupant = unitAt(units, entry.x, entry.y);
    if (occupant && occupant.id !== unit.id) best.delete(key);
  }
  return best;
}

// Tiles at Manhattan distance within [min, max] of a point, on the board.
export function tilesInRange(x, y, min, max) {
  const tiles = [];
  for (let ty = y - max; ty <= y + max; ty += 1) {
    for (let tx = x - max; tx <= x + max; tx += 1) {
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max && inBounds(tx, ty)) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// Living enemies of `unit` that it could attack from its current tile.
export function attackTargetsFrom(unit, units, fromX = unit.x, fromY = unit.y) {
  const [min, max] = CLASSES[unit.classId].range;
  return units.filter((other) => {
    if (!other.alive || other.side === unit.side) return false;
    const d = manhattan(fromX, fromY, other.x, other.y);
    return d >= min && d <= max;
  });
}

// Pixel centre of a tile, for rendering and animation.
export function tileCenter(x, y) {
  return {
    px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
    py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
  };
}

export function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return inBounds(x, y) ? { x, y } : null;
}

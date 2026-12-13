// random.js — a tiny seeded PRNG (mulberry32) so a battle is reproducible
// from its ?seed= and the staged screenshot scenes are identical every run.
// Combat rolls, AI tie-breaks and map decoration all draw from instances of
// this; nothing in the game calls Math.random.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    // Inclusive integer in [lo, hi].
    int(lo, hi) {
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    // True with the given percentage chance (0-100).
    chance(percent) {
      return next() * 100 < percent;
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
  };
}

// A stable hash of a tile coordinate, for decoration that must not change
// between frames (grass tufts, pine placement, stone speckle).
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

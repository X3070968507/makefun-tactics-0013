# Lanternfall Terraces

A complete, original turn-based tactics game in the browser: five Lantern
Wardens — Warden, Lancer, Archer, Lantern Mender and Bulwark — hold a
river-split terraced map against six Ash Raiders.

**Win** by defeating every Raider, or by ending two Warden activations on
the Lantern Shrine to light it. **Lose** if the Wardens fall, or if night
falls after round 12.

## What is in the battle

- **Initiative turns** — units act in speed order, both sides interleaved,
  shown in the turn-order strip.
- **Terrain that matters** — pine forest cover (-20% to be hit), high
  terraces (+10% hit, +1 damage), fast roads and a stone bridge, an
  impassable river.
- **Honest combat** — hover a Raider for the damage preview: hit chance
  with every modifier named, damage band, crit chance, and the
  counterattack. Misses say why they missed.
- **Signature abilities** — Shield Wall, Piercing Lunge, Lantern Volley,
  Mend and Shove, each on a cooldown.
- **An enemy that plans** — Raiders score every reachable tile for expected
  damage, kills, target value, counterattack risk and terrain.
- Keyboard and mouse, synthesized WebAudio sound (M to toggle), help on H,
  restart on R. No network requests; everything is under `game/`.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server pointed at `game/` works too.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

Source layout: `game/src/config.js` (balance), `map.js` (terraces and
movement), `units.js` (roster), `combat.js` (preview and resolution),
`ai.js` (Raider planning), `state.js` (rounds and objectives),
`render-board.js` / `render-units.js` / `render-panel.js` (drawing),
`input.js`, `sound.js`, `shots.js` (screenshot scenes), `main.js`
(orchestration). MIT licensed.

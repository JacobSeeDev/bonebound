# Design — core-loop

## Architecture

Static ES modules, no build. Two layers, split by testability:

```
index.html            → canvas + <script type="module" src="src/main.js">
src/
  main.js             entry: boot, canvas setup, RAF loop
  game.js             orchestrator: scene state machine, update/render dispatch
  scenes/             title.js, crypt.js, graveyard.js, raid.js (canvas/DOM allowed)
  render/             canvas helpers, camera, particles, debug draw
  input/              keyboard/mouse/touch, virtual thumbstick, action mapping
  audio/              WebAudio synth cues (procedural), mute
  entities/           player, hound, enemy, pickup, portal (per-instance data + behavior)
  rules/              PURE logic, no DOM, node --test-able
tests/                *.test.js covering src/rules/**
```

**The rule that keeps this sane:** everything that decides game outcomes lives in `src/rules/`. Scenes read input, move entities, and paint; they call into rules for every state transition that matters (costs, banking, damage, loot, recap). Rules functions take and return plain objects.

## Scene state machine

```
Title → Crypt ⇄ Graveyard
Crypt → Raid (Hollowmere) → (extract|death) → Crypt
```

A single `Game` object holds `{ scene, world, stock }`. `world` is per-run state (player pos, hp, bones carried, squad, enemies, drops, portal) and is rebuilt on zone entry. `stock` is the persistent layer (banked loot, saved bones, squad, recap, mute) and is what localStorage sees.

## Pure rules modules (`src/rules/`)

- `stock.js` — create/load/save-shaped stock, apply extraction (`bankRun`), apply death (`loseCarried`), add bones. Owns the localStorage *schema* (not the access itself: scenes pass a storable object in and get one back; the actual `localStorage` call lives in a thin `save.js` in src/, wrapped behind an interface the rules don't import).
- `combat.js` — damage math: `resolveStrike(attacker, defender)` with windup timing constants, hit arc test (position/angle/range check), i-frames, knockback values. Pure geometry + arithmetic over plain `{x,y,facing}` entities.
- `loot.js` — loot table (id, name, weight, value), `rollDrops(enemyTier, rng)` returning item stacks. RNG passed in (seeded or `Math.random`) so tests are deterministic.
- `minion.js` — hound command state: `follow | attackTarget | hold`; focus set/clear; simple target-selection math the raid scene executes.
- `recap.js` — build the recap object from a finished run (`assembleRecap(run, stock)`).
- `bones.js` — raise cost check/deduct, pickup accounting (or fold into `stock.js` if trivial).

State shapes (plain, serializable):

```js
stock = { banked: {itemId: count}, bones: 0, squad: [], recap: null, muted: false, version: 1 }
run  = { zone, bones, loot: {itemId: count}, kills: 0, deaths: 0, outcome: null }
```

## Combat design

- Player HP 5 hearts; enemy strike damage 1; windup 0.65s; strike resolves in a fixed arc (range ~48px, ±50°) at windup end. Hit test lives in `rules/combat.js` as a pure function of positions — testable without canvas.
- Player attack: hold Attack → strike every 0.4s in aim direction, same arc test against enemies.
- Hound: fast, low damage, draws some enemy aggro. Command state in `rules/minion.js`; steering executed in the raid scene.
- Enemies: 3 melee archetypes (Villager, Watchman, Big Tobias the torch guy) differing in hp/damage/windup; AI is a simple approach-then-windup loop. All telegraphs drawn as a growing arc overlay.

## Raid / extraction flow

Portal spawns at a fixed far point, opens visually once ≥ half the enemies are dead (fallback: always open, so a player can't be stuck). Interaction → `bankRun(run, stock)` in `rules/stock.js` → recap assembled → scene returns to Crypt. Death → `loseCarried` → recap with outcome `died` → Crypt.

## Rendering

Single canvas, camera follows player, zones are hand-authored tile grids (ASCII arrays in each scene file) drawn with flat-shape "spooky bold" colors (dark ground, pale silhouettes, orange telegraph accents). No sprite assets required to ship M1–M3; art pass in M4 (procedural shapes + optional CC0 tiles, tracked in ASSETS.md).

## Audio

`src/audio/` builds oscillator/noise envelopes per cue on demand (no files). Mute flag lives in stock. All WebAudio code isolated there.

## Testing strategy

- `tests/stock.test.js`: banking on extract, loss on death, recap assembly, save shape.
- `tests/combat.test.js`: arc hit/miss geometry, damage, i-frames.
- `tests/loot.test.js`: deterministic rolls with injected rng, weights sum, drop existence.
- `tests/minion.test.js`: focus set/clear, follow vs attack transitions, hold.
- Invocation per steering: `node --test "tests/*.test.js"` (quoted).

## Trade-offs / non-goals

- No physics engine, no collision beyond circle-vs-walls; zones use tile walls with simple AABB clamps.
- One enemy class family, no ranged enemies — keeps combat readable and the windup honest.
- ASCII tilemaps over a map editor; three small hand-made zones.
- Squad capped at 1 hound; squad array is future-proofing but command UI stays single-target.

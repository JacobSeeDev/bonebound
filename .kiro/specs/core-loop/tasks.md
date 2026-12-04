# Tasks — core-loop

Test command (from repo root, glob quoted): `node --test "tests/*.test.js"`

Rules for implementing: pure logic in `src/rules/*.js` with tests in `tests/*.test.js`; canvas/DOM/WebAudio only outside `src/rules/`. Mark tasks `[x]` when verified (code runs + tests pass).

---

## M1 — Skeleton, game loop, title, walkable Crypt (partial: hub only)

- [x] 1.1 Project skeleton: `index.html` loads `src/main.js` as a module; canvas fills viewport with letterboxed scaling; `src/` module folders created (`scenes/`, `render/`, `input/`, `audio/`, `entities/`, `rules/`).
- [x] 1.2 Fixed-timestep game loop in `main.js` (update/render, accumulator, capped dt) driving a `Game` object with a scene state machine (`scenes/` registry).
- [x] 1.3 Input module: keyboard state (WASD/arrows), interact key (E/Enter), pause-free start; mouse position tracked for later aiming.
- [x] 1.4 Title scene: name, controls hint, Start on click/Enter/Space → Crypt scene.
- [x] 1.5 Crypt scene: walkable tilemap (ASCII), walls collision (circle clamp vs tiles), player rendering as a bold necromancer silhouette; camera follow.
- [x] 1.6 Placeholder markers where the Altar, Inventory, recap panel, and graveyard exit will live (interaction points, no logic yet).
- [x] 1.7 Smoke: serve with `python3 -m http.server 8080`, load, walk the Crypt; `node --test "tests/*.test.js"` still green.

## M2 — Gather bones, raise the hound, partial loop (Crypt ⇄ Graveyard)

- [x] 2.1 `src/rules/stock.js`: stock shape, `addBones`, raise-cost check/deduct; `tests/stock.test.js` for cost gate (exact/insufficient), bone accounting.
- [x] 2.2 Graveyard scene: tilemap with graves, 8–14 bone pickups scattered per entry (positioned from a seeded layout), overlap pickup → carried bones +1, pickup removed.
- [x] 2.3 Zone transitions: Crypt exit → Graveyard, Graveyard edge → Crypt; carried bones persist within the session world.
- [x] 2.4 Altar interaction: interact within radius; enough bones → deduct, squad gains one Grave Hound, toast message; otherwise shortfall toast.
- [x] 2.5 Hound entity in `entities/`: follows the leader at an offset with simple steering (in Crypt/Graveyard, non-combat follow).
- [x] 2.6 `src/rules/minion.js`: command state (`follow` default; `attackTarget`/`hold` reserved for M3) + `tests/minion.test.js` for state transitions.
- [x] 2.7 Session persistence of world (bones, squad) in memory; localStorage lands in M3.
- [x] 2.8 Verify: full gather→raise→follow loop playable; tests green.

## M3 — Hollowmere raid, combat, loot, extraction, recap, save

- [ ] 3.1 Raid scene: tilemap town, 4–8 enemies of 3 archetypes, portal at far point (visible; opens fully at ≥50% kills).
- [ ] 3.2 `src/rules/combat.js`: arc hit test (position/angle/range), damage resolution, i-frames, attack cooldowns; `tests/combat.test.js` (hit/miss geometry, damage, cooldown gating).
- [ ] 3.3 Enemy AI: approach → windup (0.65s, growing arc telegraph) → strike via rules; strike only damages what's inside the end-of-windup arc.
- [ ] 3.4 Player combat: hold Attack (mouse hold / touch button) strikes every 0.4s in aim direction; aim = mouse (desktop) or movement/thumbstick direction (touch); player HP 5, hearts HUD.
- [ ] 3.5 Tap-to-focus: click/tap an enemy sets hound `attackTarget`; tap empty ground clears focus → `follow`; hound steering and attacks in raid scene.
- [ ] 3.6 `src/rules/loot.js`: loot table (Copper Coin, Silver Ring, Bone Charm, Gravewax Candle) with weights; `rollDrops` with injected rng; `tests/loot.test.js` deterministic roll cases.
- [ ] 3.7 Ground drops: enemy death → drop entities → overlap → carried loot; carried-loot HUD.
- [ ] 3.8 Extraction: portal interact → `bankRun` merges carried loot into banked, run ends, return to Crypt.
- [ ] 3.9 Death: HP 0 → `loseCarried` (bones + loot lost), return to Crypt, hound retained.
- [ ] 3.10 `src/rules/recap.js` + `tests/recap.test.js`: outcome, items, kills, deaths per run.
- [ ] 3.11 Crypt panels: Inventory (banked items, counts) and LAST RAID recap rendered in-world from stock.
- [ ] 3.12 `src/save.js` + stock hooks: single namespaced localStorage key, load on boot, corrupt-save fallback, save after every state change, mute-safe; reset button on title with confirm (UI only; mute toggle audio in M4 can still persist via stock now).
- [ ] 3.13 Verify: die-with-loot loses it; extract banks it; recap matches; reload keeps banked items; tests green.

## M4 — Polish

- [ ] 4.1 `src/audio/`: procedural WebAudio cues (pickup, raise, player hit, enemy hit, enemy death, windup, extraction, death); mute toggle persisted in stock.
- [ ] 4.2 Particles (`render/particles.js`): bone pickup sparkle, enemy death burst, extraction swirl.
- [ ] 4.3 Title art: procedurally drawn or CC0 asset (ASSETS.md entry with origin + license), plus simple title jingle.
- [ ] 4.4 Mobile layout: virtual thumbstick (left), Attack + interact buttons (right), tap-to-focus via touch; playable at phone viewport.
- [ ] 4.5 Feel pass: hit pause, knockback, telegraph contrast check on dark palette.
- [ ] 4.6 Full playthrough from title → Crypt → graveyard → raid → extract → recap; `node --test "tests/*.test.js"` green; ASSETS.md current.

---

## Verification (definition of done)

- All milestones above checked, tests green via `node --test "tests/*.test.js"`.
- A fresh player can complete the core loop (gather → raise → raid → extract or die) with no soft-locks.
- Reload preserves banked loot and recap; death loses carried loot.
- No secrets in the repo; assets inventoried in ASSETS.md.

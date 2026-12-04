# Bonebound

Bonebound is a top-down necromancer action game. This repository is a from-scratch remake for the Kiroween 2026 Costume Contest: a static HTML5 canvas game with a spooky, hand-painted-in-code look.

**Core loop:**

1. Start in the Home Crypt.
2. Gather bones in the graveyard.
3. Raise a Grave Hound at the Altar.
4. Raid the town of Hollowmere with direct-control combat.
5. Pick up a real drop, then extract through the crypt portal so the haul banks. Loot only counts if it is extracted; if you die or leave early, carried loot is lost.
6. Back in the Crypt, check Inventory and a LAST RAID recap.

**Status (milestones M1–M3 playable; M4 not done):**

- Title scene and the walkable Home Crypt hub (Altar, Vault panel, LAST RAID plaque, graveyard gate, Hollowmere gate).
- The Graveyard gathering zone: moonlit, misted, seeded bone pickups (8–14 per entry).
- Raising a Grave Hound at the Altar (6 bones each, pack of up to 3); the hound follows you across zones.
- The Hollowmere raid: 7 enemies of 3 types with visible windup telegraphs, hold-to-attack direct-control combat, tap/click-to-focus for the hound, loot drops, and a portal to extract.
- Loot only counts once extracted and banked; dying loses the bones and loot you were carrying.
- The Crypt Vault and LAST RAID recap, with a localStorage save (corrupt saves fall back to a fresh start).
- Desktop and touch controls (thumbstick, Attack and interact buttons).
- **Not done (M4):** procedural audio, extra particle and mobile polish, and the final feel pass. Kiro's free tier ran out of usage before M4, so the game is shipped as-is.

> Note: the status section, run port and disclosure in this README were updated **by hand** on Dec 4, 2026, after Kiro's monthly usage limit stopped further Kiro runs. No game source or `.kiro/` file was hand-edited.

**Earlier work (disclosure):** Bonebound began as a private Android prototype made earlier by Jacob See's AI team outside Kiro. It was used only as a design reference for this remake; no source code, art or audio from it was copied into this repository. This remake was started on Dec 4, 2026.

## How to run

No build step, framework, or backend. From this directory:

```bash
python3 -m http.server 8090
```

On Windows, use `python` (or `py`) if `python3` is not a real interpreter:

```bash
python -m http.server 8090
```

Then open http://localhost:8090/

## How to test

From this directory (quote the glob so the shell leaves it alone):

```bash
node --test "tests/*.test.js"
```

Pure rules modules live under `src/rules/` with tests under `tests/` (59 tests): movement/collision, stock (bone accounting, raise-cost gate), minion command state, combat, loot, recap, save. A headless Chrome smoke harness drives the real page over the DevTools protocol (no screenshots): `node scripts/smoke-run.mjs scripts/scenario-m1.js` (also `scenario-m2.js`, `scenario-m2-touch.js`, `scenario-m2-visual.js`, `scenario-m3.js`; the smoke runner starts its own server on port 8080 by default, or pass a port as the second argument).

## Controls

- **Move:** WASD / arrow keys, or the on-screen thumbstick (touch)
- **Interact** (gate, archway, Altar): E or Enter, or the on-screen E button (touch)
- **Attack** (in the raid): hold Space / J, or hold the on-screen Attack button
- **Focus a foe** (hound target): tap or click it
- Direct control only (no tap-to-move)

## Project structure

```
index.html          # game entry; loads src/main.js as a module
src/                # vanilla JS (ES modules)
src/scenes/         # title, crypt, graveyard, raid (+ shared scene plumbing)
src/entities/       # player, grave hound, enemies, pickups
src/rules/          # pure logic, testable with node --test
src/render/         # camera, draw helpers, toasts, particles
src/input/          # keyboard/mouse/touch input
tests/              # node --test files
scripts/            # test hooks + headless smoke runner
src/save.js         # localStorage save
ASSETS.md           # asset ledger (all art is code-drawn so far)
LICENSE             # MIT, Copyright (c) 2026 Jacob See
.kiro/              # steering docs, specs, hooks
```

## How we used Kiro

This game was built with Kiro CLI (headless runs, Dec 4, 2026). Kiro wrote the steering docs (`.kiro/steering/`), the "core-loop" spec with requirements, design and tasks (`.kiro/specs/core-loop/`), and the agent hooks (`.kiro/hooks/`: run tests when game rules change; public-copy scan on commit and on request). It then implemented M1 (game loop, Crypt hub), M2 (bone gathering, Grave Hound) and M3 (raid, combat, loot, extraction, recap, save), verifying each with the node tests and a headless-Chrome smoke harness. A run-by-run log of the Kiro sessions is in `KIRO_USE_LOG.md`. The M3 run was cut off by Kiro's monthly usage limit before it ticked its tasks in `tasks.md`, and M4 never ran. The spec still says a 5-bone cost and a single hound in places; the build uses 6 bones and a pack of 3 (the code and tests are the source of truth).

## Credits and assets

See [ASSETS.md](ASSETS.md) for the asset ledger (source, author, license, and where each file is used). Canvas drawing in this project is original: every visual so far is painted procedurally in code. There are no third-party art rows yet.

## License

MIT License, Copyright (c) 2026 Jacob See. See [`LICENSE`](LICENSE).

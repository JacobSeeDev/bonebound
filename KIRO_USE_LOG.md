# Kiro use log

Everything below was done with **Kiro CLI 3.8.2** in headless mode (`kiro-cli chat --v3 --no-interactive`) on Dec 4, 2026 (times are US Eastern). Kiro wrote all game code, tests, and everything under `.kiro/`. Nobody hand-edited `.kiro/` or game source. Only `README.md` status text was updated by hand afterward (see the end).

| # | Run | Start | End | Exit | Main files Kiro created or changed |
|---|---|---|---|---|---|
| 1 | Steering docs | 11:51:48 | 11:52:28 | 0 | .kiro/steering/product.md, .kiro/steering/public-copy.md, .kiro/steering/tech.md, ASSETS.md, index.html, src/main.js, tests/smoke.test.js |
| 2 | Spec "core-loop" (requirements, design, tasks) | 11:53:17 | 11:54:06 | 0 | .kiro/specs/core-loop/design.md, .kiro/specs/core-loop/requirements.md, .kiro/specs/core-loop/tasks.md |
| 3 | Agent hooks + scanner scripts | 11:57:30 | 12:00:27 | 0 | .kiro/hooks/README.md, .kiro/hooks/public-copy-commit-guard.json, .kiro/hooks/public-copy-on-request.json, .kiro/hooks/run-tests.json, scripts/hook-pre-commit-scan.mjs, scripts/hook-run-tests.mjs, scripts/hook-scan-on-request.mjs, scripts/scan-public-copy.mjs |
| 4 | M1: loop, title, Crypt hub | 12:00:32 | 12:10:03 | 1 | index.html, src/entities/player.js, src/game.js, src/input/input.js, src/main.js, src/render/camera.js, src/render/draw.js, src/render/toasts.js, src/rules/movement.js, src/scenes/crypt.js ... |
| 5 | M1 verification + M2: graveyard, bones, Altar, hound | 12:10:16 | 12:30:59 | 0 | .kiro/specs/core-loop/tasks.md, ASSETS.md, README.md, scripts/scenario-m1.js, scripts/scenario-m2-touch.js, scripts/scenario-m2-visual.js, scripts/scenario-m2.js, scripts/smoke-run.mjs, src/audio/.gitkeep, src/entities/hound.js ... |
| 6 | M3: Hollowmere raid, combat, loot, extraction, recap, save | 12:31:12 | 12:57:00 | 1 | scripts/scenario-m3.js, src/entities/enemy.js, src/entities/hound.js, src/entities/pickup.js, src/entities/player.js, src/game.js, src/input/input.js, src/main.js, src/render/particles.js, src/rules/combat.js ... |

## What happened, honestly
- Steering, spec, hooks, M1, M2 and M3 were produced by Kiro and checked with `node --test "tests/*.test.js"` (59 tests) and a headless-Chrome smoke harness that drives the real page.
- Run 4 (M1) ended on a Kiro-side request error while Kiro was viewing screenshots, before it ticked its tasks; run 5 re-verified M1 and continued into M2.
- Kiro found that a bare `node --test tests/` fails on Node 24, so the steering docs specify the quoted glob form.
- Run 6 (M3) ended with Kiro's monthly usage limit ("You've reached your monthly usage limit"). It had already written the raid, combat, loot, recap and save code and tests, but did not tick its M3 tasks in `tasks.md`, and a last small touch-aim tweak was lost. **M4 (procedural audio, extra particles, mobile polish) was never run.**
- Known spec/build mismatches left unfixed because Kiro could no longer run: the spec says a raise cost of 5 and a single hound in places, while the build uses 6 bones and a pack of 3 (code and tests are the source of truth).
- Hand edits after the usage limit: `README.md` (status, run port 8090, earlier-prototype disclosure, "How we used Kiro" paragraph) and this log. No game source or `.kiro/` file was hand-edited.

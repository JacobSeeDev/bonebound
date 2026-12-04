# Tech

## Stack

- Static site: HTML5 + canvas, vanilla JavaScript ES modules.
- No build step, no bundler, no transpilation, no framework.
- No backend, no server logic. The game runs entirely in the browser from static files.
- No external CDN dependencies; everything ships in the repo.

## Folder layout

```
/
├── index.html        # entry point; loads src/main.js as a module
├── src/              # game code as ES modules (e.g. main.js, game.js, entities/, systems/)
├── tests/           # Node test files for logic modules
├── ASSETS.md         # asset inventory: what art/audio exists, where it lives, its license/source
└── .kiro/steering/   # these docs
```

- `src/` holds all game code. Split by module (rendering, input, entities, combat, loot, raid state machine) rather than one monolith. Logic modules must not depend on `window` or DOM so they stay testable in Node; keep canvas/DOM access in the entry/render layer.
- `tests/` holds `node --test` files covering the pure-logic modules: combat resolution, loot rolls, extraction/death rules, minion command state.
- `ASSETS.md` tracks every asset (sprites, tilesets, sounds, fonts), its origin, and its license. Add an entry whenever an asset is added or replaced.

## Running

- Serve the game locally: `python3 -m http.server 8080` from the repo root, then open `http://localhost:8080`.
- Run tests: `node --test "tests/*.test.js"` from the repo root. (On this Node install, passing the bare `tests/` directory fails to resolve; the glob form is the reliable invocation. Quote the glob so the shell doesn't expand it.)

## Conventions

- ES modules everywhere (`import`/`export`), `"use strict"` implied by modules.
- ES2020-level JS is fine; assume a modern evergreen browser.
- Game state is a plain serializable object where practical, so tests can construct states directly.
- No secrets, keys, or credentials anywhere in the repo; it is a public-facing hackathon artifact.

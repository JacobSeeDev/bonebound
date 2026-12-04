// Entry point: canvas boot, letterboxed scaling, fixed-timestep loop.

import { Game } from './game.js';
import { createInput, VIEW_W, VIEW_H } from './input/input.js';
import { stockOrFresh, SAVE_KEY } from './save.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

// --- letterbox scaling (aspect preserved, pixel-friendly) ---
function resize() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scale = Math.min(vw / VIEW_W, vh / VIEW_H);
  const w = Math.floor(VIEW_W * scale);
  const h = Math.floor(VIEW_H * scale);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
}
window.addEventListener('resize', resize);
resize();

// --- boot ---
const input = createInput(canvas);
const game = new Game({ input, viewW: VIEW_W, viewH: VIEW_H, canvas });
game.setScene('title');

// Read-only-ish debug hook (used by the headless smoke check; harmless in prod).
if (new URLSearchParams(location.search).has('debug')) {
  window.__bbDebug = {
    game,
    input,
    canvas,
    ctx,
    playerPos: () => {
      const p = game.world && game.world.player;
      return p ? { x: Math.round(p.x), y: Math.round(p.y) } : null;
    },
    toasts: () => game.toasts.map((tm) => ({ text: tm.text })),
    scene: () => game.sceneId,
    // fresh stock from localStorage — verifies the reload persistence path
    freshStock: () => stockOrFresh(window.localStorage),
    saveKey: SAVE_KEY,
    saveNow: () => game.saveNow(),
  };
}

// --- fixed-timestep loop ---
const STEP = 1 / 60;
const MAX_FRAME = 0.1; // clamp huge tab-away deltas
let last = performance.now();
let acc = 0;

function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > MAX_FRAME) dt = MAX_FRAME;
  acc += dt;

  while (acc >= STEP) {
    game.update(STEP);
    input.endFrame();
    acc -= STEP;
  }

  game.render(ctx);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

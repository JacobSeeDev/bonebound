// Game orchestrator: scene state machine + shared state (world/stock/run).

import { titleScene } from './scenes/title.js';
import { cryptScene } from './scenes/crypt.js';
import { graveyardScene } from './scenes/graveyard.js';
import { raidScene } from './scenes/raid.js';
import { drawToasts, toast } from './render/toasts.js';
import { createStock } from './rules/stock.js';
import { stockOrFresh, saveStock } from './save.js';

const SCENES = {
  title: titleScene,
  crypt: cryptScene,
  graveyard: graveyardScene,
  raid: raidScene,
};

export class Game {
  constructor({ input, viewW, viewH, canvas }) {
    this.canvas = canvas;
    this.input = input;
    this.viewW = viewW;
    this.viewH = viewH;
    this.time = 0;
    this.sceneId = null;
    this.scene = null;
    this.toasts = [];
    // world: per-zone state (rebuilt per scene enter).
    // stock: the persistent layer (carried bones, squad, banked loot,
    // recap) — loaded from localStorage, saved after every change.
    // run: the active raid run (null outside Hollowmere).
    this.world = {};
    this.run = null;
    this.stock = stockOrFresh();
    this.session = { entries: 0 };
    this._savedSnapshot = JSON.stringify(this.stock);
  }

  setScene(id, params) {
    this.sceneId = id;
    this.scene = SCENES[id];
    if (id === 'crypt') this.run = null; // a run only lives inside the raid
    this.scene.enter(this, params || {});
  }

  addToast(text, dur = 2.6) {
    toast(this.toasts, text, dur, this.time);
  }

  /** Wipe all progress (title reset). */
  resetProgress() {
    this.stock = createStock();
    this.run = null;
    this.session.entries = 0;
    this.saveNow(true);
  }

  saveNow(force = false) {
    const snap = JSON.stringify(this.stock);
    if (force || snap !== this._savedSnapshot) {
      this._savedSnapshot = snap;
      saveStock(this.stock);
    }
  }

  update(dt) {
    this.time += dt;
    if (this.scene) this.scene.update(dt, this);
    // persist after every stock mutation (snapshots are tiny)
    this.saveNow();
  }

  render(ctx) {
    if (this.scene) this.scene.render(ctx, this);
    drawToasts(ctx, this.toasts, this.time, this.viewW, this.viewH);
    this.input.drawTouchUI(ctx, this.scene && this.scene.interactHintActive);
  }
}

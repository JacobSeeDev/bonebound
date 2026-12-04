// Input: keyboard + mouse + touch (virtual thumbstick + interact button).
// DOM access stays here (outside src/rules).

export const VIEW_W = 960;
export const VIEW_H = 540;

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'attack',
  KeyJ: 'attack',
  KeyE: 'interact',
  Enter: 'confirm',
  KeyR: 'reset',
  Escape: 'cancel',
};

export function createInput(canvas) {
  const state = {
    keys: new Set(),          // logical actions held
    keyPressed: new Set(),    // logical actions pressed this frame
    mouse: { x: VIEW_W / 2, y: VIEW_H / 2, down: false },
    tap: null,                // {x, y} of last tap/click this frame
    touch: false,             // a touch session is/was active
    stick: { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 }, // thumbstick
    interactBtn: { active: false, id: null },
    attackBtn: { active: false, id: null },
    lastAim: null,            // last meaningful movement dir (radians)
  };

  // --- canvas pixel coordinate mapping (letterboxed) ---
  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = VIEW_W / rect.width;
    return {
      x: (clientX - rect.left) * scale,
      y: (clientY - rect.top) * scale,
    };
  }

  // --- keyboard ---
  window.addEventListener('keydown', (e) => {
    const a = KEYMAP[e.code];
    if (a) {
      if (!e.repeat) state.keyPressed.add(a);
      state.keys.add(a);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    const a = KEYMAP[e.code];
    if (a) state.keys.delete(a);
  });
  window.addEventListener('blur', () => state.keys.clear());

  // --- mouse ---
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    state.mouse.down = true;
    const p = toCanvas(e.clientX, e.clientY);
    state.tap = p;
  });
  canvas.addEventListener('mouseup', () => { state.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // --- touch ---
  const STICK_ZONE_MAX = VIEW_W * 0.62;   // left-ish of the screen
  const BTN = { x: VIEW_W - 96, y: VIEW_H - 96, r: 56 };       // interact button
  const ABTN = { x: VIEW_W - 216, y: VIEW_H - 78, r: 50 };    // attack button

  function stickVec() {
    const dx = state.stick.x - state.stick.ox;
    const dy = state.stick.y - state.stick.oy;
    const len = Math.hypot(dx, dy);
    const max = 64;
    if (len < 8) return { x: 0, y: 0 };
    const clamped = Math.min(len, max) / max;
    return { x: (dx / len) * clamped, y: (dy / len) * clamped };
  }

  function btnHit(p, b) {
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    return dx * dx + dy * dy <= (b.r + 14) * (b.r + 14);
  }

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    state.touch = true;
    for (const t of e.changedTouches) {
      const p = toCanvas(t.clientX, t.clientY);
      if (!state.stick.active && p.x < STICK_ZONE_MAX) {
        state.stick.active = true;
        state.stick.id = t.identifier;
        state.stick.ox = p.x; state.stick.oy = p.y;
        state.stick.x = p.x; state.stick.y = p.y;
      } else if (btnHit(p, ABTN) && !state.attackBtn.active) {
        state.attackBtn.active = true;
        state.attackBtn.id = t.identifier;
      } else if (btnHit(p, BTN) && !state.interactBtn.active) {
        state.interactBtn.active = true;
        state.interactBtn.id = t.identifier;
        state.keyPressed.add('interact');
      } else {
        state.tap = p;
      }
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (state.stick.active && t.identifier === state.stick.id) {
        const p = toCanvas(t.clientX, t.clientY);
        state.stick.x = p.x;
        state.stick.y = p.y;
      }
    }
  }, { passive: false });

  function endTouch(e) {
    for (const t of e.changedTouches) {
      if (state.stick.active && t.identifier === state.stick.id) {
        state.stick.active = false;
        state.stick.id = null;
      }
      if (state.interactBtn.active && t.identifier === state.interactBtn.id) {
        state.interactBtn.active = false;
        state.interactBtn.id = null;
      }
      if (state.attackBtn.active && t.identifier === state.attackBtn.id) {
        state.attackBtn.active = false;
        state.attackBtn.id = null;
      }
    }
  }
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);

  // --- API ---
  return {
    state,
    interactButton: BTN,

    /** Normalized movement axis, length <= 1. Keyboard + thumbstick. */
    axis() {
      let x = 0;
      let y = 0;
      if (state.keys.has('left')) x -= 1;
      if (state.keys.has('right')) x += 1;
      if (state.keys.has('up')) y -= 1;
      if (state.keys.has('down')) y += 1;
      if (x !== 0 && y !== 0) { x *= 0.7071; y *= 0.7071; }
      if (state.stick.active) {
        const v = stickVec();
        // Stick magnitude can be < 1 (analog), only override when meaningful.
        if (v.x !== 0 || v.y !== 0) { x = v.x; y = v.y; }
      }
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      // remember the last meaningful direction for touch aiming
      if (len > 0.25) state.lastAim = { x, y };
      return { x, y };
    },

    down(action) { return state.keys.has(action); },
    pressed(action) { return state.keyPressed.has(action); },

    /** Hold-Attack: keyboard key, touch button, or mouse held down. */
    attackDown() {
      return state.keys.has('attack') || state.attackBtn.active || state.mouse.down;
    },

    /** Touch aim: last movement direction, or null (desktop uses mouse). */
    touchAim() { return state.touch ? state.lastAim : null; },

    /** Consume the interact edge (keyboard E/Enter or touch button). */
    consumeInteract() {
      const hit = state.keyPressed.has('interact') || state.keyPressed.has('confirm');
      state.keyPressed.delete('interact');
      state.keyPressed.delete('confirm');
      return hit;
    },

    /** Consume the last tap/click position (for title start, later targeting). */
    consumeTap() {
      const t = state.tap;
      state.tap = null;
      return t;
    },

    /** Aim direction: mouse position (scenes translate to world), else null. */
    mousePos() { return state.mouse; },

    isTouch() { return state.touch; },
    isTouchDevice() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; },

    /** Draw touch UI (thumbstick + attack + interact) in screen space. */
    drawTouchUI(ctx, interactAvailable) {
      if (!state.touch) return;
      ctx.save();
      if (state.stick.active) {
        const s = state.stick;
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#8f7bb8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.ox, s.oy, 64, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#5a4a7d';
        const dx = s.x - s.ox;
        const dy = s.y - s.oy;
        const len = Math.hypot(dx, dy) || 1;
        const k = Math.min(len, 64) / Math.max(len, 1);
        ctx.beginPath();
        ctx.arc(s.ox + dx * k, s.oy + dy * k, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Attack button (scythe swipe glyph)
      const a = ABTN;
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = state.attackBtn.active ? '#4a1420' : '#221019';
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = state.attackBtn.active ? '#ff7d5c' : '#8a4436';
      ctx.lineWidth = 3;
      ctx.stroke();
      // blade glyph
      ctx.strokeStyle = '#ffd9c0';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 20, -2.2, 0.5);
      ctx.stroke();
      ctx.fillStyle = '#ffb394';
      ctx.font = '700 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ATK', a.x, a.y + 32);

      // Interact button
      const b = BTN;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = interactAvailable ? '#4c3f14' : '#1d1a28';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = interactAvailable ? '#d9a441' : '#4a4358';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = interactAvailable ? '#ffd98a' : '#6a6378';
      ctx.font = '700 30px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('E', b.x, b.y + 2);
      ctx.restore();
    },

    /** Clear per-frame edges. Call after update. */
    endFrame() {
      state.keyPressed.clear();
      state.tap = null;
    },
  };
}

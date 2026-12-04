// Title scene: moonlit graveyard tableau, game name, controls hint, Start.

import { glowText, flicker, hash2 } from '../render/draw.js';

const W = 960;
const H = 540;

// Static silhouettes: tombstones (x, w, h, tilt) along the ground line.
const STONES = [
  { x: 70, w: 34, h: 58, tilt: -0.05 },
  { x: 150, w: 26, h: 42, tilt: 0.08 },
  { x: 250, w: 44, h: 74, tilt: -0.03 },
  { x: 350, w: 28, h: 48, tilt: 0.04 },
  { x: 560, w: 36, h: 64, tilt: -0.06 },
  { x: 660, w: 28, h: 44, tilt: 0.02 },
  { x: 760, w: 46, h: 80, tilt: 0.05 },
  { x: 870, w: 30, h: 52, tilt: -0.04 },
];

const BATS = [
  { x: 0.15, y: 0.22, s: 1.0, sp: 0.014 },
  { x: 0.5, y: 0.13, s: 0.7, sp: 0.02 },
  { x: 0.82, y: 0.28, s: 0.9, sp: 0.011 },
];

export const titleScene = {
  id: 'title',
  confirmReset: false,

  enter(game) {
    game.world = {};
    this.confirmReset = false;
  },

  update(dt, game) {
    const input = game.input;

    // reset flow: R arms it, Enter confirms, anything else cancels
    if (this.confirmReset) {
      if (input.pressed('confirm')) {
        input.consumeInteract();
        game.resetProgress();
        this.confirmReset = false;
        game.addToast('All progress wiped. A clean grave to start from.', 3.2);
        return;
      }
      if (input.pressed('cancel') || input.pressed('reset') || input.consumeTap()) {
        this.confirmReset = false;
        return;
      }
      return; // while the confirm is up, Start is blocked
    }

    if (input.pressed('reset')) {
      this.confirmReset = true;
      return;
    }

    const start = input.consumeInteract() || !!input.consumeTap() || input.pressed('attack');
    if (start) {
      game.addToast('The crypt door groans open...');
      game.setScene('crypt');
    }
  },

  render(ctx, game) {
    const t = game.time;

    // --- sky ---
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b0920');
    sky.addColorStop(0.55, '#141031');
    sky.addColorStop(0.75, '#1c1440');
    sky.addColorStop(1, '#0d0a18');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // --- stars ---
    for (let i = 0; i < 90; i++) {
      const sx = hash2(i, 3) * W;
      const sy = hash2(i, 7) * H * 0.55;
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.6 + hash2(i, 11) * 2) + i));
      ctx.fillStyle = `rgba(214, 208, 255, ${0.25 + tw * 0.55})`;
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }

    // --- moon ---
    const mx = 760;
    const my = 128;
    const halo = ctx.createRadialGradient(mx, my, 40, mx, my, 240);
    halo.addColorStop(0, 'rgba(232, 236, 255, 0.35)');
    halo.addColorStop(1, 'rgba(232, 236, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, 240, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e9ecf7';
    ctx.beginPath();
    ctx.arc(mx, my, 62, 0, Math.PI * 2);
    ctx.fill();
    // craters
    ctx.fillStyle = 'rgba(180, 186, 214, 0.7)';
    ctx.beginPath(); ctx.arc(mx - 18, my - 12, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 16, my + 18, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 4, my - 26, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx - 8, my + 24, 5, 0, Math.PI * 2); ctx.fill();

    // --- bats ---
    for (const b of BATS) {
      const bx = ((b.x + t * b.sp) % 1.3 - 0.15) * W;
      const by = b.y * H + Math.sin(t * 2.2 + b.x * 40) * 14;
      const flap = Math.sin(t * 14 + b.x * 20);
      ctx.fillStyle = '#0a0712';
      ctx.beginPath();
      ctx.moveTo(bx - 12 * b.s, by - 2 * flap * b.s);
      ctx.quadraticCurveTo(bx - 5, by - 6 - 4 * flap * b.s, bx, by);
      ctx.quadraticCurveTo(bx + 5, by - 6 - 4 * flap * b.s, bx + 12 * b.s, by - 2 * flap * b.s);
      ctx.quadraticCurveTo(bx + 4, by + 3, bx, by + 2);
      ctx.closePath();
      ctx.fill();
    }

    // --- distant tree line ---
    ctx.fillStyle = '#0a0714';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 24) {
      const n = hash2(Math.floor(x / 24), 42);
      ctx.lineTo(x, H * 0.62 - 14 - n * 26);
    }
    ctx.lineTo(W, H * 0.62);
    ctx.closePath();
    ctx.fill();

    // --- ground ---
    const ground = ctx.createLinearGradient(0, H * 0.62, 0, H);
    ground.addColorStop(0, '#141024');
    ground.addColorStop(1, '#0a0814');
    ctx.fillStyle = ground;
    ctx.fillRect(0, H * 0.62, W, H * 0.38);

    // moonlight patch on the ground
    const patch = ctx.createRadialGradient(mx, H * 0.7, 10, mx, H * 0.7, 210);
    patch.addColorStop(0, 'rgba(190, 200, 235, 0.14)');
    patch.addColorStop(1, 'rgba(190, 200, 235, 0)');
    ctx.fillStyle = patch;
    ctx.beginPath();
    ctx.ellipse(mx, H * 0.72, 210, 70, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- tombstones ---
    for (const s of STONES) {
      ctx.save();
      ctx.translate(s.x, H * 0.78);
      ctx.rotate(s.tilt);
      ctx.fillStyle = '#211c30';
      rrTomb(ctx, -s.w / 2, -s.h, s.w, s.h);
      ctx.fill();
      // rim light
      ctx.strokeStyle = 'rgba(150, 160, 210, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-s.w / 2 + 3, -s.h + 12);
      ctx.quadraticCurveTo(0, -s.h - 8, s.w / 2 - 3, -s.h + 12);
      ctx.stroke();
      // cross on the big one
      if (s.h > 70) {
        ctx.strokeStyle = '#171226';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, -s.h + 14);
        ctx.lineTo(0, -14);
        ctx.moveTo(-9, -s.h + 26);
        ctx.lineTo(9, -s.h + 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    // --- ground fog ---
    for (let i = 0; i < 4; i++) {
      const fy = H * 0.8 + i * 34;
      const fx = ((t * (10 + i * 6)) % (W + 400)) - 200;
      const fog = ctx.createLinearGradient(fx - 260, fy, fx + 260, fy);
      fog.addColorStop(0, 'rgba(120, 130, 170, 0)');
      fog.addColorStop(0.5, `rgba(120, 130, 170, ${0.08 + 0.02 * i})`);
      fog.addColorStop(1, 'rgba(120, 130, 170, 0)');
      ctx.fillStyle = fog;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 280, 26 + i * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- title ---
    const pulse = 0.75 + 0.25 * Math.sin(t * 1.6);
    glowText(ctx, 'BONEBOUND', W / 2, H * 0.36, {
      font: '700 92px Georgia, serif',
      fill: '#efe9d8',
      glow: `rgba(154, 122, 255, ${0.5 * pulse + 0.2})`,
      blur: 34,
    });
    ctx.save();
    ctx.font = 'italic 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(158, 170, 210, ${flicker(t, 1) * 0.9})`;
    ctx.fillText('raise your hound. raid hollowmere. bank the haul — or lose it all.', W / 2, H * 0.47);
    ctx.restore();

    // --- start prompt ---
    const blink = (Math.sin(t * 3.2) + 1) / 2;
    glowText(ctx, '— press Enter · Space · click · tap to descend —', W / 2, H * 0.87, {
      font: '600 24px Georgia, serif',
      fill: `rgba(217, 208, 240, ${0.45 + blink * 0.55})`,
      glow: 'rgba(154, 122, 255, 0.3)',
      blur: 12,
    });

    // --- controls hint ---
    ctx.save();
    ctx.font = '16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(140, 132, 168, 0.85)';
    ctx.fillText('Move: WASD / arrows / thumbstick    Interact: E / touch button    Attack: hold Space / mouse / ATK', W / 2, H - 22);
    ctx.fillStyle = 'rgba(110, 100, 140, 0.7)';
    ctx.fillText('R — reset all progress', W / 2, H - 42);
    ctx.restore();

    // --- reset confirm overlay ---
    if (this.confirmReset) {
      ctx.fillStyle = 'rgba(4, 2, 8, 0.72)';
      ctx.fillRect(0, 0, W, H);
      const blink = (Math.sin(t * 3.2) + 1) / 2;
      glowText(ctx, 'RESET ALL PROGRESS?', W / 2, H * 0.44, {
        font: '700 42px Georgia, serif',
        fill: '#f0d8d8',
        glow: 'rgba(200, 80, 80, 0.5)',
        blur: 20,
      });
      glowText(ctx, `Enter — yes, wipe it${blink > 0.5 ? ' ▌' : ''}     Esc — keep my bones`, W / 2, H * 0.54, {
        font: '600 22px Georgia, serif',
        fill: '#d8c8c8',
        glow: 'rgba(200, 80, 80, 0.3)',
        blur: 10,
      });
    }

    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(2,1,6,0.6)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  },
};

function rrTomb(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x + w * 0.25, y);
  ctx.arcTo(x + w, y, x + w, y + h * 0.4, w * 0.37);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h * 0.4);
  ctx.arcTo(x, y, x + w * 0.25, y, w * 0.37);
  ctx.closePath();
}

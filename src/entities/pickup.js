// Ground loot drop: a bobbing item left where an enemy fell. Picked up by
// walking over it. Drawing takes ctx; no game logic here.

import { itemInfo } from '../rules/loot.js';

export function createDrop(x, y, itemId) {
  return {
    x,
    y,
    itemId,
    r: 14,
    born: 0,
    phase: Math.random() * Math.PI * 2,
  };
}

/** Advance bob timers. */
export function updateDrop(drop, dt) {
  drop.born += dt;
}

export function drawDrop(ctx, drop, t) {
  const info = itemInfo(drop.itemId) || { color: '#ccc' };
  const bob = Math.sin(t * 3 + drop.phase) * 3;
  const y = drop.y + bob;
  // ground glow so drops read on the dark palette
  const g = ctx.createRadialGradient(drop.x, y, 1, drop.x, y, 18);
  g.addColorStop(0, 'rgba(255, 220, 140, 0.30)');
  g.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(drop.x, y, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(drop.x, y);
  const color = info.color;
  switch (drop.itemId) {
    case 'copper-coin':
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    case 'silver-ring':
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#eef4fa';
      ctx.fillRect(-1.4, -8.4, 2.8, 3);
      break;
    case 'bone-charm':
      ctx.rotate(-0.5);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
      ctx.stroke();
      ctx.fillStyle = color;
      for (const ex of [-5, 5]) {
        ctx.beginPath();
        ctx.arc(ex, -1.8, 2, 0, Math.PI * 2);
        ctx.arc(ex, 1.8, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'gravewax-candle':
      ctx.fillStyle = color;
      ctx.fillRect(-3, -6, 6, 11);
      ctx.fillStyle = '#2a1f14';
      ctx.fillRect(-3, 2, 6, 3);
      const f = 0.7 + 0.3 * Math.sin(t * 9 + drop.phase);
      ctx.fillStyle = `rgba(255, 190, 90, ${f})`;
      ctx.beginPath();
      ctx.ellipse(0, -8, 2, 3.6 * f, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      ctx.fillStyle = color;
      ctx.fillRect(-4, -4, 8, 8);
  }
  ctx.restore();
}

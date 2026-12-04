// Shared scene plumbing: squad handling, zone HUD, bone pickups.
// DOM-free helpers that both Crypt and Graveyard scenes use.

import { createHound, updateHound, drawHound } from '../entities/hound.js';
import { withinRadius } from '../rules/movement.js';

/** Build hound entities from the stock squad, arranged behind the player. */
export function spawnSquad(game, player) {
  game.world.hounds = game.stock.squad.map((meta, i) => {
    const a = (i / Math.max(1, game.stock.squad.length)) * Math.PI * 2;
    const h = createHound(meta.id, player.x - Math.cos(a) * 60, player.y - Math.sin(a) * 60);
    return h;
  });
}

/** Update every hound to follow the player. */
export function updateSquad(game, dt) {
  const w = game.world;
  w.hounds.forEach((h, i) => {
    updateHound(h, w.player, dt, w.walk, w.tileSize, i);
  });
}

export function drawSquad(ctx, game, t) {
  for (const h of game.world.hounds) drawHound(ctx, h, t);
}

/**
 * Bone pickup check: any pickup within grab radius of the player is
 * collected (removed) and adds to carried bones. Returns count collected.
 */
export function collectBones(game) {
  const w = game.world;
  const p = w.player;
  let got = 0;
  w.bones = w.bones.filter((b) => {
    if (withinRadius(p.x, p.y, b.x, b.y, 26)) {
      got += 1;
      return false;
    }
    return true;
  });
  return got;
}

/** Draw bone pickups (bobbing, softly glowing). */
export function drawBones(ctx, game, t) {
  for (const b of game.world.bones || []) {
    const bob = Math.sin(t * 2.5 + b.x * 0.13 + b.y * 0.17) * 3;
    const x = b.x;
    const y = b.y + bob;
    // glow
    const g = ctx.createRadialGradient(x, y, 1, x, y, 16);
    g.addColorStop(0, 'rgba(230, 225, 190, 0.35)');
    g.addColorStop(1, 'rgba(230, 225, 190, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    // little crossed bone glyph
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.6);
    ctx.strokeStyle = '#ded5b0';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.fillStyle = '#e8e0be';
    for (const ex of [-5, 5]) {
      ctx.beginPath();
      ctx.arc(ex, -2, 2.4, 0, Math.PI * 2);
      ctx.arc(ex, 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Zone HUD: carried bones + hound count, top-right. */
export function drawHud(ctx, game, zoneName) {
  const w = game.viewW;
  ctx.save();
  ctx.font = '700 18px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  // bones pill
  const bones = game.stock.bones;
  const text = ` bones: ${bones}`;
  const tw = ctx.measureText(text).width;
  const pillW = tw + 44;
  const px = w - 20 - pillW;
  ctx.fillStyle = 'rgba(12, 10, 20, 0.72)';
  ctx.strokeStyle = 'rgba(154, 122, 255, 0.45)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, px, 12, pillW, 32, 16);
  ctx.fill();
  ctx.stroke();
  // bone glyph
  ctx.save();
  ctx.translate(px + 22, 28);
  ctx.rotate(0.6);
  ctx.strokeStyle = '#ded5b0';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();
  ctx.fillStyle = '#e8e0be';
  for (const ex of [-5, 5]) {
    ctx.beginPath();
    ctx.arc(ex, -2, 2.4, 0, Math.PI * 2);
    ctx.arc(ex, 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#dcd4f2';
  ctx.fillText(text, w - 32, 28);

  // hound pill
  const hounds = game.stock.squad.length;
  if (hounds > 0) {
    const htext = ` ${'●'.repeat(hounds)} hound${hounds > 1 ? 's' : ''}`;
    const htw = ctx.measureText(htext).width;
    const hpx = w - 20 - htw - 44;
    ctx.fillStyle = 'rgba(12, 10, 20, 0.72)';
    roundRect(ctx, hpx, 50, htw + 44, 32, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 235, 170, 0.5)';
    ctx.stroke();
    ctx.fillStyle = '#c9f5d8';
    ctx.fillText(htext, w - 32, 66);
  }

  // zone label, top-left
  ctx.font = 'italic 20px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(150, 140, 180, 0.75)';
  ctx.fillText(zoneName, 20, 28);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

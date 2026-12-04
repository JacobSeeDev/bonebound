// Player entity data + drawing. Data is plain/serializable; drawing takes ctx.

import { tryMove } from '../rules/movement.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    r: 13,
    speed: 220,
    facing: 'down', // 'up' | 'down' | 'left' | 'right'
    moving: false,
    walkT: 0,
    hp: 5,
    maxHp: 5,
    // combat fields (used by the raid scene + rules/combat)
    aimAngle: 0,       // live aim (mouse / thumbstick)
    strikeAngle: 0,    // locked at swing time
    nextStrikeAt: 0,
    iframesUntil: 0,
    flash: 0,
    kx: 0,
    ky: 0,
  };
}

export function updatePlayer(player, dt, axis, map, tileSize) {
  // Imported lazily to keep this module DOM-free-friendly? No: movement.js is
  // pure, safe to import statically.
  let vx = axis.x;
  let vy = axis.y;
  const mag = Math.hypot(vx, vy);
  if (mag > 1) { vx /= mag; vy /= mag; }
  player.moving = mag > 0.05;

  if (player.moving) {
    player.walkT += dt * (6 + mag * 6);
    if (Math.abs(vx) > Math.abs(vy)) {
      player.facing = vx > 0 ? 'right' : 'left';
    } else {
      player.facing = vy > 0 ? 'down' : 'up';
    }
    const step = player.speed * dt;
    const moved = tryMove(player, vx * step, vy * step, map, tileSize);
    player.x = moved.x;
    player.y = moved.y;
  } else {
    player.walkT += dt * 1.2;
  }
}

/**
 * The necromancer: a bold dark silhouette with a pale face, hood rim-light,
 * and a staff crowned with a green soul-orb. Drawn in world space.
 */
export function drawPlayer(ctx, player, t) {
  const { x, y } = player;
  const bob = player.moving ? Math.sin(player.walkT * 2.2) * 2.4 : Math.sin(player.walkT) * 1.1;
  const sway = player.moving ? Math.sin(player.walkT * 2.2) * 3 : 0;

  ctx.save();

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Staff (held on the facing side) with soul orb.
  const staffX = x + (player.facing === 'left' ? -14 : 14) + sway * 0.4;
  ctx.strokeStyle = '#3a2d20';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(staffX, y + 12 + bob);
  ctx.lineTo(staffX + 2, y - 34 + bob);
  ctx.stroke();
  const orbPulse = 0.7 + 0.3 * Math.sin(t * 3.1);
  const orb = ctx.createRadialGradient(staffX + 2, y - 38 + bob, 1, staffX + 2, y - 38 + bob, 14);
  orb.addColorStop(0, `rgba(140, 255, 190, ${0.9 * orbPulse})`);
  orb.addColorStop(0.35, `rgba(70, 220, 150, ${0.5 * orbPulse})`);
  orb.addColorStop(1, 'rgba(70, 220, 150, 0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(staffX + 2, y - 38 + bob, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bfffd9';
  ctx.beginPath();
  ctx.arc(staffX + 2, y - 38 + bob, 3.4, 0, Math.PI * 2);
  ctx.fill();

  // Cloaked body: a tall tapered silhouette.
  const bodyY = y + bob;
  ctx.fillStyle = '#191226';
  ctx.beginPath();
  ctx.moveTo(x - 13 + sway * 0.5, bodyY + 14);
  ctx.quadraticCurveTo(x - 15, bodyY - 8, x - 8, bodyY - 18);
  ctx.lineTo(x + 8, bodyY - 18);
  ctx.quadraticCurveTo(x + 15, bodyY - 8, x + 13 - sway * 0.5, bodyY + 14);
  ctx.closePath();
  ctx.fill();

  // Rim light on the hood (cold moonlight from above).
  ctx.strokeStyle = 'rgba(122, 108, 180, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 9, bodyY - 19);
  ctx.quadraticCurveTo(x, bodyY - 27, x + 9, bodyY - 19);
  ctx.stroke();

  // Hood + pale face.
  ctx.fillStyle = '#221833';
  ctx.beginPath();
  ctx.moveTo(x - 10, bodyY - 17);
  ctx.quadraticCurveTo(x, bodyY - 34, x + 10, bodyY - 17);
  ctx.quadraticCurveTo(x, bodyY - 13, x - 10, bodyY - 17);
  ctx.closePath();
  ctx.fill();

  const faceDark = player.facing === 'up';
  if (!faceDark) {
    ctx.fillStyle = '#d8cfae';
    ctx.beginPath();
    ctx.ellipse(x, bodyY - 18, 6, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye sockets (dark hollows with a faint ember).
    const ey = bodyY - 19;
    const eyeDx = player.facing === 'left' ? -1.6 : player.facing === 'right' ? 1.6 : 0;
    ctx.fillStyle = '#100a16';
    ctx.beginPath();
    ctx.ellipse(x - 2.2 + eyeDx, ey, 1.6, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 2.2 + eyeDx, ey, 1.6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 140, 80, ${0.5 + 0.4 * Math.sin(t * 5)})`;
    ctx.beginPath();
    ctx.arc(x - 2.2 + eyeDx, ey + 0.4, 0.8, 0, Math.PI * 2);
    ctx.arc(x + 2.2 + eyeDx, ey + 0.4, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

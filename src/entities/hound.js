// Grave Hound entity: data + steering (DOM-free) and canvas drawing.
// Follows the leader (the player) at a trailing offset; combat behaviors
// (attackTarget/hold) arrive in M3 and switch via the command state.

import { tryMove } from '../rules/movement.js';
import { createCommand, setCommand, clearTarget } from '../rules/minion.js';
import { readyToStrike, tryHit, houndStrikeSpec, STRIKE } from '../rules/combat.js';

const HOUND_MAX_HP = 10;
const HOUND_RETREAT_HP = 3;

export function createHound(id, x, y) {
  return {
    id,
    kind: 'grave-hound',
    x,
    y,
    r: 11,
    speed: 300,
    facing: 'down', // 'up' | 'down' | 'left' | 'right'
    moving: false,
    walkT: 0,
    command: createCommand(),
    hp: HOUND_MAX_HP,
    maxHp: HOUND_MAX_HP,
    iframesUntil: 0,
    flash: 0,
    kx: 0,
    ky: 0,
    nextStrikeAt: 0,
    strikeAngle: 0,
    downedUntil: 0,
    lastHurtAt: -99,
  };
}

const FACING_VEC = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Where hound `index` wants to stand: behind the leader, fanned out so a
 * pack doesn't stack on one point. Pure (returns target coords).
 */
export function followPoint(leader, index) {
  const back = FACING_VEC[leader.facing] || FACING_VEC.down;
  const side = index % 2 === 0 ? -1 : 1;
  const row = Math.floor(index / 2);
  const lateral = { x: -back.y, y: back.x }; // perpendicular
  return {
    x: leader.x - back.x * (44 + row * 30) + lateral.x * side * (16 + row * 10),
    y: leader.y - back.y * (44 + row * 30) + lateral.y * side * (16 + row * 10),
  };
}

/** Steer one hound toward its follow point. Mutates hound position/facing. */
export function updateHound(hound, leader, dt, map, tileSize, index) {
  const target = followPoint(leader, index);
  const dx = target.x - hound.x;
  const dy = target.y - hound.y;
  const dist = Math.hypot(dx, dy);

  hound.moving = dist > 10;
  if (hound.moving) {
    hound.walkT += dt * 12;
    if (Math.abs(dx) > Math.abs(dy)) hound.facing = dx > 0 ? 'right' : 'left';
    else hound.facing = dy > 0 ? 'down' : 'up';
    const step = Math.min(hound.speed * dt, dist);
    const moved = tryMove(hound, (dx / dist) * step, (dy / dist) * step, map, tileSize);
    hound.x = moved.x;
    hound.y = moved.y;
  } else {
    // face the leader while sitting, like a good hound
    if (Math.abs(leader.x - hound.x) > Math.abs(leader.y - hound.y)) {
      hound.facing = leader.x > hound.x ? 'right' : 'left';
    } else {
      hound.facing = leader.y > hound.y ? 'down' : 'up';
    }
    hound.walkT += dt * 1.5;
  }
}

/**
 * Hound behavior in the raid: obeys the command state.
 *  - attackTarget: seek the focused foe and bite (cooldown-gated).
 *  - follow (default / target gone): trail the leader.
 *  - low HP: breaks off and heals near the leader, never truly dies — it
 *    cowers (downed) and revives.
 * `ctx` = { now, dt, leader, target, map, tileSize, events }.
 */
export function updateHoundCombat(hound, ctx) {
  const { now, dt, leader, target, map, tileSize, events } = ctx;
  if (hound.flash > 0) hound.flash -= dt;

  // knockback decay
  if (hound.kx || hound.ky) {
    const moved = tryMove(hound, hound.kx * dt, hound.ky * dt, map, tileSize);
    hound.x = moved.x; hound.y = moved.y;
    hound.kx *= Math.pow(0.02, dt);
    hound.ky *= Math.pow(0.02, dt);
    if (Math.abs(hound.kx) < 4 && Math.abs(hound.ky) < 4) { hound.kx = 0; hound.ky = 0; }
  }

  // downed: cowers, then revives at the leader's side
  if (hound.hp <= 0) {
    if (hound.downedUntil === 0) hound.downedUntil = now + 6;
    if (now >= hound.downedUntil) {
      hound.hp = Math.ceil(hound.maxHp * 0.6);
      hound.downedUntil = 0;
      hound.iframesUntil = now + 1.2;
      hound.x = leader.x - 20;
      hound.y = leader.y + 20;
      if (events) events.push({ type: 'hound-revive', hound });
    }
    return;
  }

  // slow regen while unharmed for 4s
  if (now - hound.lastHurtAt > 4 && hound.hp < hound.maxHp) {
    hound.hp = Math.min(hound.maxHp, hound.hp + dt * 0.8);
  }

  const retreating = hound.hp < HOUND_RETREAT_HP;
  const focused = target && !target.dead && target.hp > 0;

  if (retreating || !focused) {
    // fall back to the leader (follow semantics)
    const back = followPoint(leader, 0);
    steerTo(hound, back.x, back.y, dt, map, tileSize);
    return;
  }

  // seek + bite the focused foe
  const dx = target.x - hound.x;
  const dy = target.y - hound.y;
  const dist = Math.hypot(dx, dy);
  const spec = houndStrikeSpec();
  if (Math.abs(dx) > Math.abs(dy)) hound.facing = dx > 0 ? 'right' : 'left';
  else hound.facing = dy > 0 ? 'down' : 'up';

  if (dist > spec.range - 6) {
    const step = Math.min(hound.speed * dt, dist);
    const moved = tryMove(hound, (dx / dist) * step, (dy / dist) * step, map, tileSize);
    hound.x = moved.x; hound.y = moved.y;
    hound.moving = true;
    hound.walkT += dt * 12;
  } else if (readyToStrike(hound, now)) {
    hound.nextStrikeAt = now + STRIKE.houndInterval;
    hound.strikeAngle = Math.atan2(dy, dx);
    const res = tryHit(hound, target, spec, now);
    if (res.hit) {
      // knock the foe back
      const kb = tryMove(target, res.knockback.x * 0.02, res.knockback.y * 0.02, map, tileSize);
      target.x = kb.x; target.y = kb.y;
      if (events) events.push({ type: 'hound-hit', hound, target, res });
    } else if (events) {
      events.push({ type: 'hound-swipe', hound, angle: hound.strikeAngle });
    }
  } else {
    hound.moving = false;
  }
}

/** Steer toward a point (shared by follow and retreat). */
export function steerTo(hound, tx, ty, dt, map, tileSize) {
  const dx = tx - hound.x;
  const dy = ty - hound.y;
  const dist = Math.hypot(dx, dy);
  hound.moving = dist > 10;
  if (hound.moving) {
    hound.walkT += dt * 12;
    if (Math.abs(dx) > Math.abs(dy)) hound.facing = dx > 0 ? 'right' : 'left';
    else hound.facing = dy > 0 ? 'down' : 'up';
    const step = Math.min(hound.speed * dt, dist);
    const moved = tryMove(hound, (dx / dist) * step, (dy / dist) * step, map, tileSize);
    hound.x = moved.x; hound.y = moved.y;
  } else {
    if (Math.abs(dx) > Math.abs(dy)) hound.facing = dx > 0 ? 'right' : 'left';
    else hound.facing = dy > 0 ? 'down' : 'up';
    hound.walkT += dt * 1.5;
  }
}

/**
 * The Grave Hound: a spectral hound silhouette, charcoal body with
 * bone-pale spine ridges, ember-green eyes, and a drifting wisp tail.
 */
export function drawHound(ctx, hound, t) {
  const { x, y } = hound;
  if (hound.hp <= 0) {
    // downed: lying low, faint
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#141019';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const bob = hound.moving ? Math.abs(Math.sin(hound.walkT)) * 2.6 : Math.sin(hound.walkT) * 1;
  const face = hound.facing;
  const flip = face === 'left';
  const vertical = face === 'up' || face === 'down';

  ctx.save();
  if (flip) {
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.translate(-x, -y);
  }

  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 13, 15, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // spectral wisp trailing behind the body
  const wisp = 0.5 + 0.5 * Math.sin(t * 2.4 + x * 0.05);
  const g = ctx.createRadialGradient(x - 16, y - 2, 1, x - 16, y - 2, 26);
  g.addColorStop(0, `rgba(110, 235, 170, ${0.18 * wisp})`);
  g.addColorStop(1, 'rgba(110, 235, 170, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x - 16, y - 2, 26, 0, Math.PI * 2);
  ctx.fill();

  // body: low-slung hound silhouette
  const bodyY = y + bob - 2;
  ctx.fillStyle = '#141019';
  ctx.beginPath();
  ctx.moveTo(x - 15, bodyY + 8);
  ctx.quadraticCurveTo(x - 17, bodyY - 6, x - 4, bodyY - 9);
  ctx.quadraticCurveTo(x + 8, bodyY - 11, x + 13, bodyY - 3);
  ctx.quadraticCurveTo(x + 16, bodyY + 4, x + 10, bodyY + 9);
  ctx.lineTo(x - 15, bodyY + 8);
  ctx.closePath();
  ctx.fill();

  // legs (trot animation)
  const legPh = hound.moving ? Math.sin(hound.walkT * 1.1) : 0;
  ctx.strokeStyle = '#141019';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (const [lx, ph] of [[-11, 0], [-5, Math.PI], [7, Math.PI * 0.5], [12, Math.PI * 1.5]]) {
    ctx.beginPath();
    ctx.moveTo(x + lx, bodyY + 7);
    ctx.lineTo(x + lx + legPh * ph * 3, y + 12);
    ctx.stroke();
  }

  // tail: bone-white tip
  ctx.strokeStyle = '#d9d2b8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - 15, bodyY);
  ctx.quadraticCurveTo(x - 22, bodyY - 4 - wisp * 3, x - 25, bodyY - 9 - wisp * 4);
  ctx.stroke();

  // head with muzzle
  const headX = x + 15;
  const headY = bodyY - 7 + (vertical ? 2 : 0);
  ctx.fillStyle = '#1a1421';
  ctx.beginPath();
  ctx.ellipse(headX, headY, 8, 6.5, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // muzzle
  ctx.beginPath();
  ctx.moveTo(headX + 5, headY + 1);
  ctx.lineTo(headX + 12, headY + 3);
  ctx.lineTo(headX + 5, headY + 5);
  ctx.closePath();
  ctx.fill();
  // ears
  ctx.beginPath();
  ctx.moveTo(headX - 3, headY - 5);
  ctx.lineTo(headX - 5, headY - 13);
  ctx.lineTo(headX + 1, headY - 6);
  ctx.closePath();
  ctx.fill();
  // jaw teeth glint
  ctx.fillStyle = '#e5ddc2';
  ctx.fillRect(headX + 7, headY + 3.5, 4, 1.2);

  // eye: ember-green glow
  const pulse = 0.65 + 0.35 * Math.sin(t * 3.7 + x * 0.03);
  const eg = ctx.createRadialGradient(headX + 1, headY - 1, 0.5, headX + 1, headY - 1, 9);
  eg.addColorStop(0, `rgba(150, 255, 190, ${0.85 * pulse})`);
  eg.addColorStop(1, 'rgba(150, 255, 190, 0)');
  ctx.fillStyle = eg;
  ctx.beginPath();
  ctx.arc(headX + 1, headY - 1, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#aeffc8';
  ctx.beginPath();
  ctx.arc(headX + 1, headY - 1, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // spine ridges: little bone studs
  ctx.fillStyle = '#cfc6a4';
  for (let i = 0; i < 4; i++) {
    const bx = x - 10 + i * 6;
    const by = bodyY - 8 - i * 0.3 + Math.sin(hound.walkT + i) * 0.8;
    ctx.beginPath();
    ctx.ellipse(bx, by, 1.6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // hit flash
  if (hound.flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, hound.flash / 0.14) * 0.7;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y - 4, hound.r + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

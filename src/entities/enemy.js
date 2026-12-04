// Enemy entity: data + AI state machine (approach → windup → strike →
// recover). The strike itself resolves through rules/combat.js; this module
// only moves and schedules. DOM-free.

import { tryMove } from '../rules/movement.js';
import {
  ENEMY_ARCHETYPES,
  readyToStrike,
  tryHit,
  enemyStrikeSpec,
} from '../rules/combat.js';

let nextId = 1;

export function createEnemy(archId, x, y) {
  const arch = ENEMY_ARCHETYPES[archId];
  return {
    id: `foe-${nextId++}`,
    archId,
    arch,
    x,
    y,
    r: arch.radius,
    hp: arch.hp,
    facing: 'down',
    state: 'approach',     // 'approach' | 'windup' | 'recover'
    strikeAt: 0,           // when the windup lands
    nextStrikeAt: 0,       // cooldown gate
    strikeAngle: 0,        // locked aim at windup start
    aimAngle: 0,           // live aim (approach facing)
    kx: 0, ky: 0,          // knockback velocity
    flash: 0,
    iframesUntil: 0,
    dead: false,
    deathT: 0,
    wobble: Math.random() * Math.PI * 2,
  };
}

function pickTarget(enemy, targets, now) {
  // nearest of player + hounds; hounds weigh slightly farther so the
  // necromancer is the preferred victim.
  let best = null;
  let bestD = Infinity;
  for (const t of targets) {
    if (t.dead || t.hp <= 0) continue;
    const d = Math.hypot(t.x - enemy.x, t.y - enemy.y) * (t.isHound ? 1.35 : 1);
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

/**
 * Advance the enemy. `ctx` = { now, dt, targets, map, tileSize, events }.
 * Targets are {x, y, r, hp, isHound?, entity} — the actual entity objects
 * (player/hound) so tryHit can apply damage + i-frames directly. `events`
 * receives {type: 'strike'|'hit', ...} for the scene's fx.
 */
export function updateEnemy(enemy, ctx) {
  const { now, dt, targets, map, tileSize, events } = ctx;
  if (enemy.dead) {
    enemy.deathT += dt;
    return;
  }
  if (enemy.flash > 0) enemy.flash -= dt;

  // knockback decay
  if (enemy.kx || enemy.ky) {
    const moved = tryMove(enemy, enemy.kx * dt, enemy.ky * dt, map, tileSize);
    enemy.x = moved.x; enemy.y = moved.y;
    enemy.kx *= Math.pow(0.02, dt);
    enemy.ky *= Math.pow(0.02, dt);
    if (Math.abs(enemy.kx) < 4 && Math.abs(enemy.ky) < 4) { enemy.kx = 0; enemy.ky = 0; }
  }

  const target = pickTarget(enemy, targets, now);
  if (!target) return;

  const spec = enemyStrikeSpec(enemy.arch);
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  const reach = spec.range + (target.r || 10);

  enemy.aimAngle = Math.atan2(dy, dx);
  if (Math.abs(dx) > Math.abs(dy)) enemy.facing = dx > 0 ? 'right' : 'left';
  else enemy.facing = dy > 0 ? 'down' : 'up';

  if (enemy.state === 'windup') {
    if (now >= enemy.strikeAt) {
      // resolve the strike against every target inside the locked arc
      enemy.state = 'recover';
      enemy.nextStrikeAt = now + enemy.arch.cooldown;
      events.push({ type: 'strike', enemy, angle: enemy.strikeAngle, spec });
      for (const t of targets) {
        if (t.dead || t.hp <= 0) continue;
        const res = tryHit(enemy, t.entity || t, spec, now);
        if (res.hit) {
          events.push({ type: 'hit', enemy, target: t, res, isPlayer: !!t.isPlayer, isHound: !!t.isHound });
        }
      }
    }
    return; // planted while winding up — readable, punishable
  }

  if (enemy.state === 'recover') {
    if (readyToStrike(enemy, now)) enemy.state = 'approach';
    return;
  }

  // approach
  if (dist <= reach && readyToStrike(enemy, now)) {
    enemy.state = 'windup';
    enemy.strikeAt = now + enemy.arch.windup;
    // lock the aim at windup start: sidestep to dodge
    enemy.strikeAngle = Math.atan2(dy, dx);
    events.push({ type: 'windup', enemy, angle: enemy.strikeAngle });
    return;
  }
  if (dist > reach * 0.8 && dist < enemy.arch.aggro) {
    const step = enemy.arch.speed * dt;
    const moved = tryMove(enemy, (dx / dist) * step, (dy / dist) * step, map, tileSize);
    enemy.x = moved.x;
    enemy.y = moved.y;
  }
}

/** Soft pairwise separation so foes don't stack into one blob. */
export function separateEnemies(enemies, dt) {
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.r + b.r + 2;
      if (d > 0 && d < min) {
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }
}

// ---- drawing ----

import { windupProgress } from '../rules/combat.js';

/**
 * The growing windup telegraph: an orange sector that sweeps out to full
 * range as the strike approaches, with a white-hot edge. Drawn under the
 * enemy body so the silhouette stays readable.
 */
export function drawTelegraph(ctx, enemy, t) {
  if (enemy.state !== 'windup') return;
  const prog = windupProgress(enemy, t);
  const arch = enemy.arch;
  const range = arch.range + 12;
  const half = arch.halfAngle;
  const a0 = enemy.strikeAngle - half;
  const a1 = enemy.strikeAngle + half;

  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  // dim full arc (what's coming)
  ctx.fillStyle = 'rgba(255, 120, 40, 0.10)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range, a0, a1);
  ctx.closePath();
  ctx.fill();
  // filled portion (how far along)
  const sweep = (a1 - a0) * Math.min(1, prog) + a0;
  const pulse = 0.18 + 0.16 * Math.sin(t * 18);
  ctx.fillStyle = `rgba(255, 130, 50, ${pulse})`;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range, a0, sweep);
  ctx.closePath();
  ctx.fill();
  // hot leading edge
  ctx.strokeStyle = `rgba(255, 220, 160, ${0.5 + prog * 0.5})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(sweep) * range, Math.sin(sweep) * range);
  ctx.stroke();
  // outer rim
  ctx.strokeStyle = 'rgba(255, 150, 70, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, range, a0, a1);
  ctx.stroke();
  ctx.restore();
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draw an enemy. Bold silhouettes on the dark palette; white flash overlay
 * on hit; a small hp sliver when wounded.
 */
export function drawEnemy(ctx, enemy, t) {
  const { x, y } = enemy;
  if (enemy.dead) {
    // fading corpse + ground stain
    const a = Math.max(0, 1 - enemy.deathT / 0.8);
    ctx.save();
    ctx.globalAlpha = a * 0.8;
    shadow(ctx, x, y, 16, 6);
    ctx.fillStyle = '#1a1016';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 15, 7, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  shadow(ctx, x, y, 15, 6);
  const bob = Math.sin(t * 5 + enemy.wobble) * 1.6;
  const face = enemy.facing;
  const flip = face === 'left';

  ctx.save();
  if (flip) {
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.translate(-x, -y);
  }

  if (enemy.archId === 'villager') drawVillager(ctx, x, y + bob, t, enemy);
  else if (enemy.archId === 'watchman') drawWatchman(ctx, x, y + bob, t, enemy);
  else drawTobias(ctx, x, y + bob, t, enemy);

  ctx.restore();

  // hit flash
  if (enemy.flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, enemy.flash / 0.14) * 0.8;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y - 4, enemy.r + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // hp sliver when wounded
  if (enemy.hp < enemy.arch.hp) {
    const w = 26;
    ctx.fillStyle = 'rgba(10,6,12,0.8)';
    ctx.fillRect(x - w / 2, y - enemy.r - 16, w, 4);
    ctx.fillStyle = '#e0563c';
    ctx.fillRect(x - w / 2, y - enemy.r - 16, w * Math.max(0, enemy.hp / enemy.arch.hp), 4);
  }
}

function drawVillager(ctx, x, y, t, e) {
  // ragged villager, pitchfork
  ctx.strokeStyle = '#4a3a24';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 13, y + 12);
  ctx.lineTo(x + 11, y - 24);
  ctx.stroke();
  ctx.strokeStyle = '#8e8a78';
  ctx.lineWidth = 1.4;
  for (const ty of [-24, -27]) {
    ctx.beginPath();
    ctx.moveTo(x + 8, y + ty);
    ctx.lineTo(x + 14, y + ty);
    ctx.stroke();
  }
  // hunched body
  ctx.fillStyle = '#2c2434';
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 14);
  ctx.quadraticCurveTo(x - 13, y - 6, x - 4, y - 14);
  ctx.quadraticCurveTo(x + 9, y - 16, x + 11, y - 2);
  ctx.quadraticCurveTo(x + 11, y + 10, x + 7, y + 14);
  ctx.closePath();
  ctx.fill();
  // head, hollow eyes
  ctx.fillStyle = '#c9b896';
  ctx.beginPath();
  ctx.ellipse(x - 1, y - 18, 6.4, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#171018';
  ctx.beginPath();
  ctx.ellipse(x - 3.4, y - 19, 1.6, 2.2, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 1.4, y - 19, 1.6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // rim light
  ctx.strokeStyle = 'rgba(150, 162, 210, 0.3)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 12);
  ctx.quadraticCurveTo(x - 11, y - 4, x - 4, y - 12);
  ctx.stroke();
}

function drawWatchman(ctx, x, y, t, e) {
  // watchman: cap, lantern, sturdier
  ctx.fillStyle = '#33283e';
  ctx.fillRect(x - 10, y - 12, 20, 26);
  ctx.fillStyle = '#3e3148';
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 12);
  ctx.quadraticCurveTo(x, y - 22, x + 10, y - 12);
  ctx.closePath();
  ctx.fill();
  // cap brim
  ctx.fillStyle = '#191019';
  ctx.fillRect(x - 8, y - 20, 16, 4);
  // face
  ctx.fillStyle = '#c9b896';
  ctx.beginPath();
  ctx.ellipse(x, y - 15, 6, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#171018';
  ctx.beginPath();
  ctx.ellipse(x - 2.4, y - 16, 1.4, 1.8, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 2.4, y - 16, 1.4, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  // lantern arm (glowing)
  const lx = x + 15;
  const f = 0.7 + 0.3 * Math.sin(t * 7 + x * 0.1);
  ctx.strokeStyle = '#4a3a24';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + 8, y - 4);
  ctx.lineTo(lx, y + 2);
  ctx.stroke();
  const g = ctx.createRadialGradient(lx, y + 2, 1, lx, y + 2, 22 * f);
  g.addColorStop(0, 'rgba(255, 200, 110, 0.5)');
  g.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(lx, y + 2, 22 * f, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b46a';
  ctx.fillRect(lx - 3, y - 3, 6, 9);
  ctx.strokeStyle = '#5a4224';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(lx - 3, y - 3, 6, 9);
  // rim light
  ctx.strokeStyle = 'rgba(150, 162, 210, 0.32)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 12);
  ctx.lineTo(x - 10, y - 10);
  ctx.stroke();
}

function drawTobias(ctx, x, y, t, e) {
  // Big Tobias: wide torch brute, orange underlight
  const w = 20;
  ctx.fillStyle = '#3d2723';
  ctx.beginPath();
  ctx.moveTo(x - w, y + 16);
  ctx.quadraticCurveTo(x - w - 4, y - 8, x - 8, y - 18);
  ctx.quadraticCurveTo(x + 10, y - 20, x + w, y - 6);
  ctx.quadraticCurveTo(x + w + 2, y + 8, x + 12, y + 16);
  ctx.closePath();
  ctx.fill();
  // head, heavy jaw
  ctx.fillStyle = '#c9b896';
  ctx.beginPath();
  ctx.ellipse(x + 1, y - 22, 8, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#171018';
  ctx.beginPath();
  ctx.ellipse(x - 2, y - 23, 1.8, 2.4, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 4, y - 23, 1.8, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // torch: held high, the light source
  const tx0 = x + 22;
  const ty0 = y - 26;
  ctx.strokeStyle = '#4a3a24';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x + 14, y - 6);
  ctx.lineTo(tx0, ty0 + 4);
  ctx.stroke();
  const f = 0.75 + 0.25 * Math.sin(t * 9);
  ctx.fillStyle = '#7a4a1e';
  ctx.fillRect(tx0 - 4, ty0 - 2, 8, 10);
  const g = ctx.createRadialGradient(tx0, ty0, 1, tx0, ty0, 34 * f);
  g.addColorStop(0, 'rgba(255, 160, 60, 0.55)');
  g.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(tx0, ty0, 34 * f, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 210, 110, ${f})`;
  ctx.beginPath();
  ctx.ellipse(tx0, ty0 - 4, 4, 7 * f, 0, 0, Math.PI * 2);
  ctx.fill();
  // warm underlight on the body
  ctx.fillStyle = `rgba(255, 140, 60, ${0.12 * f})`;
  ctx.beginPath();
  ctx.moveTo(x - w, y + 16);
  ctx.quadraticCurveTo(x - w - 4, y - 8, x - 8, y - 18);
  ctx.quadraticCurveTo(x + 10, y - 20, x + w, y - 6);
  ctx.quadraticCurveTo(x + w + 2, y + 8, x + 12, y + 16);
  ctx.closePath();
  ctx.fill();
}

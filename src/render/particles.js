// Simple particle pool: hits, deaths, extraction swirls, bone sparkle.

export function createParticles() {
  return { list: [] };
}

export function spawn(particles, x, y, opts = {}) {
  const {
    count = 6,
    color = '#e8e2d0',
    speed = 90,
    life = 0.5,
    size = 2.4,
    spread = Math.PI * 2,
    dir = 0,
    gravity = 0,
    swirl = 0,
  } = opts;
  for (let i = 0; i < count; i++) {
    const a = dir + (Math.random() - 0.5) * spread;
    const s = speed * (0.4 + Math.random() * 0.8);
    particles.list.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: life * (0.7 + Math.random() * 0.6),
      maxLife: life,
      size: size * (0.6 + Math.random() * 0.8),
      color,
      gravity,
      swirl,
    });
  }
}

/** A spiral of particles converging on (x, y) — extraction swirl. */
export function spawnSwirl(particles, x, y, opts = {}) {
  const { count = 26, color = '#b9a6ff', radius = 90, life = 0.9 } = opts;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const r = radius * (0.5 + Math.random() * 0.6);
    particles.list.push({
      x: x + Math.cos(a) * r,
      y: y + Math.sin(a) * r,
      vx: -Math.cos(a) * (r / life) * (0.8 + Math.random() * 0.4),
      vy: -Math.sin(a) * (r / life) * (0.8 + Math.random() * 0.4),
      life: life * (0.6 + Math.random() * 0.5),
      maxLife: life,
      size: 1.8 + Math.random() * 2.2,
      color,
      gravity: 0,
      swirl: 6 + Math.random() * 6,
    });
  }
}

export function updateParticles(particles, dt) {
  for (const p of particles.list) {
    p.life -= dt;
    if (p.swirl) {
      const c = Math.cos(p.swirl * dt);
      const s = Math.sin(p.swirl * dt);
      const vx = p.vx * c - p.vy * s;
      p.vy = p.vx * s + p.vy * c;
      p.vx = vx;
    }
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  particles.list = particles.list.filter((p) => p.life > 0);
}

export function drawParticles(ctx, particles) {
  for (const p of particles.list) {
    const a = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

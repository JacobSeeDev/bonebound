// Combat rules: pure geometry + arithmetic over plain entities.
// No DOM, no canvas. Scenes execute strikes; everything that decides
// outcomes lives here.

export const STRIKE = {
  playerRange: 56,        // px, center-to-center
  playerHalfAngle: 0.9,   // ~52deg half-arc of the player's scythe swing
  playerDamage: 2,
  playerInterval: 0.4,    // hold-Attack swing cadence (s)
  iframes: 1.0,           // invulnerability after taking a hit (s)
  knockback: 240,         // impulse px/s applied on hit
  houndRange: 38,
  houndHalfAngle: 1.2,
  houndDamage: 1,
  houndInterval: 0.55,
};

export const ENEMY_ARCHETYPES = {
  villager: {
    id: 'villager',
    name: 'Hollowmere Villager',
    hp: 3,
    damage: 1,
    speed: 96,
    windup: 0.65,       // s; the telegraph window
    range: 46,
    halfAngle: 0.85,
    cooldown: 1.15,     // recover between strikes
    tier: 1,            // loot tier
    radius: 12,
    aggro: 340,         // starts hunting within this range
  },
  watchman: {
    id: 'watchman',
    name: 'Hollowmere Watchman',
    hp: 5,
    damage: 1,
    speed: 122,
    windup: 0.8,
    range: 52,
    halfAngle: 0.8,
    cooldown: 1.0,
    tier: 2,
    radius: 13,
    aggro: 420,
  },
  tobias: {
    id: 'tobias',
    name: 'Big Tobias',
    hp: 8,
    damage: 2,
    speed: 70,
    windup: 1.05,
    range: 60,
    halfAngle: 1.1,
    cooldown: 1.6,
    tier: 3,
    radius: 17,
    aggro: 380,
  },
};

/** Shortest signed difference between two angles (radians). */
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Arc hit test: is (tx, ty) inside the sector centered at (cx, cy) aimed at
 * `aim` (radians) with the given range (center-to-center) and half-angle?
 */
export function inStrikeArc(cx, cy, aim, tx, ty, range, halfAngle) {
  const dx = tx - cx;
  const dy = ty - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > range) return false;
  if (dist < 3) return true; // overlapping: inside any arc
  const target = Math.atan2(dy, dx);
  return Math.abs(angleDelta(aim, target)) <= halfAngle;
}

/** Cooldown gate: can `entity` begin a strike at time `now`? */
export function readyToStrike(entity, now) {
  return (entity.nextStrikeAt == null || entity.nextStrikeAt <= now);
}

/** Windup progress 0..1 (used for the growing telegraph arc). */
export function windupProgress(entity, now) {
  if (entity.state !== 'windup') return 0;
  const arch = entity.arch;
  const total = arch.windup;
  const done = total - (entity.strikeAt - now);
  return Math.max(0, Math.min(1, done / total));
}

/**
 * Resolve one strike of `attacker` against `target`. Applies damage and
 * i-frames when it lands; the caller applies the returned knockback through
 * the tilemap. Does not touch positions.
 */
export function tryHit(attacker, target, spec, now) {
  if (target.dead || target.hp <= 0) return { hit: false, reason: 'dead' };
  if ((target.iframesUntil || 0) > now) return { hit: false, reason: 'iframes' };
  const aim = attacker.strikeAngle != null ? attacker.strikeAngle : attacker.aimAngle || 0;
  if (!inStrikeArc(attacker.x, attacker.y, aim, target.x, target.y, spec.range, spec.halfAngle)) {
    return { hit: false, reason: 'miss' };
  }
  target.hp -= spec.damage;
  target.iframesUntil = now + STRIKE.iframes;
  target.flash = 0.14;
  const ang = Math.atan2(target.y - attacker.y, target.x - attacker.x);
  return {
    hit: true,
    damage: spec.damage,
    angle: ang,
    knockback: {
      x: Math.cos(ang) * STRIKE.knockback,
      y: Math.sin(ang) * STRIKE.knockback,
    },
  };
}

/** Player/hound strike spec bundle (kept here so tests use the real one). */
export function playerStrikeSpec() {
  return {
    range: STRIKE.playerRange,
    halfAngle: STRIKE.playerHalfAngle,
    damage: STRIKE.playerDamage,
  };
}

export function houndStrikeSpec() {
  return {
    range: STRIKE.houndRange,
    halfAngle: STRIKE.houndHalfAngle,
    damage: STRIKE.houndDamage,
  };
}

export function enemyStrikeSpec(arch) {
  return {
    range: arch.range,
    halfAngle: arch.halfAngle,
    damage: arch.damage,
  };
}

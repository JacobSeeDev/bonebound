import { test } from 'node:test';
import assert from 'node:assert';
import {
  STRIKE,
  ENEMY_ARCHETYPES,
  angleDelta,
  inStrikeArc,
  readyToStrike,
  tryHit,
  playerStrikeSpec,
  houndStrikeSpec,
  enemyStrikeSpec,
  windupProgress,
} from '../src/rules/combat.js';

test('angleDelta: shortest signed difference', () => {
  assert.ok(Math.abs(angleDelta(0, 0.5) - 0.5) < 1e-9);
  assert.ok(Math.abs(angleDelta(Math.PI - 0.1, -Math.PI + 0.1) - 0.2) < 1e-9);
  assert.ok(Math.abs(Math.abs(angleDelta(0, Math.PI)) - Math.PI) < 1e-9);
  assert.ok(Math.abs(Math.abs(angleDelta(0, -Math.PI)) - Math.PI) < 1e-9);
});

test('inStrikeArc: hits inside the sector', () => {
  // straight ahead
  assert.equal(inStrikeArc(0, 0, 0, 40, 0, 56, 0.9), true);
  // just inside the half-angle at range edge
  assert.equal(inStrikeArc(0, 0, 0, 50 * Math.cos(0.89), 50 * Math.sin(0.89), 56, 0.9), true);
  // just outside the half-angle
  assert.equal(inStrikeArc(0, 0, 0, 50 * Math.cos(1.2), 50 * Math.sin(1.2), 56, 0.9), false);
  // beyond range
  assert.equal(inStrikeArc(0, 0, 0, 60, 0, 56, 0.9), false);
  // behind
  assert.equal(inStrikeArc(0, 0, 0, -40, 0, 56, 0.9), false);
});

test('inStrikeArc: aims at arbitrary angles', () => {
  const aim = Math.PI / 2; // facing down (+y)
  assert.equal(inStrikeArc(100, 100, aim, 100, 140, 56, 0.9), true);
  assert.equal(inStrikeArc(100, 100, aim, 100, 60, 56, 0.9), false);
  assert.equal(inStrikeArc(100, 100, aim, 130, 130, 56, 0.9), true); // 45deg off, within 51.5deg
});

test('inStrikeArc: overlapping entities always hit', () => {
  assert.equal(inStrikeArc(0, 0, Math.PI, 2, 0, 56, 0.9), true);
});

function mkAttacker(x, y, angle) {
  return { x, y, aimAngle: angle, strikeAngle: angle };
}
function mkTarget(x, y) {
  return { x, y, hp: 5, iframesUntil: 0, flash: 0 };
}

test('tryHit: lands damage, knockback, i-frames', () => {
  const atk = mkAttacker(0, 0, 0);
  const def = mkTarget(40, 0);
  const res = tryHit(atk, def, playerStrikeSpec(), 10);
  assert.equal(res.hit, true);
  assert.equal(def.hp, 5 - STRIKE.playerDamage);
  assert.equal(def.iframesUntil, 10 + STRIKE.iframes);
  assert.ok(res.knockback.x > 0);
  assert.ok(Math.abs(res.knockback.y) < 1);
});

test('tryHit: out of arc misses without side effects', () => {
  const atk = mkAttacker(0, 0, 0);
  const def = mkTarget(-40, 0);
  const res = tryHit(atk, def, playerStrikeSpec(), 10);
  assert.equal(res.hit, false);
  assert.equal(res.reason, 'miss');
  assert.equal(def.hp, 5);
  assert.equal(def.iframesUntil, 0);
});

test('tryHit: i-frames block a second hit', () => {
  const atk = mkAttacker(0, 0, 0);
  const def = mkTarget(40, 0);
  tryHit(atk, def, playerStrikeSpec(), 10);
  const res = tryHit(atk, def, playerStrikeSpec(), 10.5);
  assert.equal(res.hit, false);
  assert.equal(res.reason, 'iframes');
  assert.equal(def.hp, 5 - STRIKE.playerDamage);
  // after i-frames expire, hit lands again
  const res2 = tryHit(atk, def, playerStrikeSpec(), 10 + STRIKE.iframes + 0.01);
  assert.equal(res2.hit, true);
  assert.equal(def.hp, 5 - 2 * STRIKE.playerDamage);
});

test('tryHit: dead targets are skipped', () => {
  const atk = mkAttacker(0, 0, 0);
  const def = mkTarget(40, 0);
  def.hp = 0;
  const res = tryHit(atk, def, playerStrikeSpec(), 10);
  assert.equal(res.hit, false);
  assert.equal(res.reason, 'dead');
});

test('readyToStrike: cooldown gating', () => {
  const e = { nextStrikeAt: 5 };
  assert.equal(readyToStrike(e, 4.9), false);
  assert.equal(readyToStrike(e, 5), true);
  assert.equal(readyToStrike(e, 6), true);
  const fresh = {};
  assert.equal(readyToStrike(fresh, 0), true);
});

test('hound strike spec: shorter range, wide arc, 1 damage', () => {
  const spec = houndStrikeSpec();
  assert.equal(spec.damage, 1);
  assert.ok(spec.range < playerStrikeSpec().range);
  assert.ok(spec.halfAngle > playerStrikeSpec().halfAngle);
});

test('enemy archetypes: three distinct tiers, windup >= 0.65s, tobias hits hardest', () => {
  const ids = Object.keys(ENEMY_ARCHETYPES);
  assert.equal(ids.length, 3);
  for (const id of ids) {
    const a = ENEMY_ARCHETYPES[id];
    assert.ok(a.windup >= 0.65, id);
    assert.ok(a.hp > 0 && a.damage > 0 && a.speed > 0);
    assert.ok(a.tier >= 1 && a.tier <= 3);
  }
  assert.equal(ENEMY_ARCHETYPES.tobias.damage, 2);
  assert.ok(ENEMY_ARCHETYPES.tobias.hp > ENEMY_ARCHETYPES.watchman.hp);
  assert.ok(ENEMY_ARCHETYPES.watchman.hp > ENEMY_ARCHETYPES.villager.hp);
  const villager = enemyStrikeSpec(ENEMY_ARCHETYPES.villager);
  assert.equal(villager.range, ENEMY_ARCHETYPES.villager.range);
});

test('windupProgress: grows 0..1 across the windup window', () => {
  const e = {
    state: 'windup',
    arch: ENEMY_ARCHETYPES.villager,
    strikeAt: 10.65, // windup began at t=10
  };
  assert.equal(windupProgress(e, 10), 0);
  const mid = windupProgress(e, 10.325);
  assert.ok(mid > 0.4 && mid < 0.6, `mid=${mid}`);
  assert.equal(windupProgress(e, 10.65), 1);
  const notWinding = { state: 'approach' };
  assert.equal(windupProgress(notWinding, 5), 0);
});

import { test } from 'node:test';
import assert from 'node:assert';
import {
  createStock,
  addBones,
  canRaiseHound,
  raiseHound,
  scatterBones,
  shortfall,
  HOUND_RAISE_COST,
  MAX_HOUNDS,
  BONES_PER_ENTRY_MIN,
  BONES_PER_ENTRY_MAX,
} from '../src/rules/stock.js';
import { mulberry32 } from '../src/rules/rng.js';

const TILE = 48;
const MAP = [
  '#########',
  '#.......#',
  '#.......#',
  '#..E....#',
  '#.......#',
  '#########',
];

test('createStock: fresh stock is empty with default squad/bones', () => {
  const s = createStock();
  assert.equal(s.bones, 0);
  assert.deepEqual(s.squad, []);
  assert.equal(s.version, 1);
});

test('addBones: bone accounting accumulates', () => {
  const s = createStock();
  assert.equal(addBones(s, 3), 3);
  assert.equal(addBones(s, 4), 7);
  assert.equal(s.bones, 7);
});

test('canRaiseHound: exact cost is enough', () => {
  const s = createStock();
  addBones(s, HOUND_RAISE_COST);
  const gate = canRaiseHound(s);
  assert.equal(gate.ok, true);
  assert.equal(gate.shortfall, 0);
  assert.equal(gate.squadFull, false);
});

test('canRaiseHound: insufficient bones reports shortfall', () => {
  const s = createStock();
  addBones(s, HOUND_RAISE_COST - 1);
  const gate = canRaiseHound(s);
  assert.equal(gate.ok, false);
  assert.equal(gate.shortfall, 1);
  assert.equal(shortfall(s), 1);
});

test('raiseHound: exact bones deduct and squad grows', () => {
  const s = createStock();
  addBones(s, HOUND_RAISE_COST);
  const res = raiseHound(s, 12);
  assert.equal(res.ok, true);
  assert.equal(s.bones, 0);
  assert.equal(s.squad.length, 1);
  assert.equal(s.squad[0].kind, 'grave-hound');
  assert.equal(s.squad[0].raisedAt, 12);
});

test('raiseHound: insufficient bones is a no-op', () => {
  const s = createStock();
  addBones(s, HOUND_RAISE_COST - 2);
  const res = raiseHound(s);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'not-enough-bones');
  assert.equal(res.shortfall, 2);
  assert.equal(s.bones, HOUND_RAISE_COST - 2);
  assert.deepEqual(s.squad, []);
});

test('raiseHound: squad caps at MAX_HOUNDS, surplus bones kept', () => {
  const s = createStock();
  addBones(s, HOUND_RAISE_COST * 10);
  for (let i = 0; i < MAX_HOUNDS; i++) {
    assert.equal(raiseHound(s).ok, true, `raise ${i + 1} should succeed`);
  }
  const full = raiseHound(s);
  assert.equal(full.ok, false);
  assert.equal(full.reason, 'squad-full');
  assert.equal(s.squad.length, MAX_HOUNDS);
  assert.equal(s.bones, HOUND_RAISE_COST * (10 - MAX_HOUNDS));
  // ids stay unique
  const ids = new Set(s.squad.map((h) => h.id));
  assert.equal(ids.size, MAX_HOUNDS);
});

test('scatterBones: deterministic for a seed, positions on floor, unique tiles', () => {
  const a = scatterBones(MAP, TILE, 12345, 8);
  const b = scatterBones(MAP, TILE, 12345, 8);
  assert.deepEqual(a, b);
  assert.equal(a.length, 8);
  for (const p of a) {
    assert.equal(MAP[p.ty][p.tx], '.');
    assert.ok(Math.abs(p.x - (p.tx * TILE + TILE / 2)) <= TILE * 0.2 + 1e-9);
    assert.ok(Math.abs(p.y - (p.ty * TILE + TILE / 2)) <= TILE * 0.2 + 1e-9);
  }
  const keys = new Set(a.map((p) => `${p.tx},${p.ty}`));
  assert.equal(keys.size, a.length);
});

test('scatterBones: avoid tiles are excluded', () => {
  const door = { tx: 3, ty: 3 };
  const a = scatterBones(MAP, TILE, 999, 8, [door]);
  assert.ok(!a.some((p) => p.tx === door.tx && p.ty === door.ty));
});

test('scatterBones: clamps to available floors', () => {
  const tiny = [
    '#####',
    '#...#',
    '#####',
  ];
  const out = scatterBones(tiny, TILE, 1, 8);
  assert.equal(out.length, 3);
});

test('bone entry counts stay within 8..14', () => {
  for (let seed = 0; seed < 50; seed++) {
    const n = (function () {
      const rng = mulberry32(seed);
      return BONES_PER_ENTRY_MIN + Math.floor(rng() * (BONES_PER_ENTRY_MAX - BONES_PER_ENTRY_MIN + 1));
    })();
    assert.ok(n >= BONES_PER_ENTRY_MIN && n <= BONES_PER_ENTRY_MAX, `n=${n}`);
  }
});

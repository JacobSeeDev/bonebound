import { test } from 'node:test';
import assert from 'node:assert';
import { SAVE_KEY, saveStock, loadStock, stockOrFresh, clearSave, normalizeStock } from '../src/save.js';
import { createStock, addBones, raiseHound } from '../src/rules/stock.js';

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

test('save/load roundtrip keeps bones, squad, banked, recap', () => {
  const s = memStorage();
  const stock = createStock();
  addBones(stock, 13);
  raiseHound(stock, 12);
  stock.banked = { 'silver-ring': 2 };
  stock.recap = { outcome: 'extracted', kills: 3, deaths: 0, items: [], itemCount: 2, value: 16, bonesAtEnd: 7, bonesLost: 0, extracted: true };
  stock.muted = true;
  stock.raids = 1;

  assert.equal(saveStock(stock, s), true);
  const loaded = loadStock(s);
  assert.equal(loaded.bones, 7);
  assert.equal(loaded.squad.length, 1);
  assert.equal(loaded.squad[0].id, 'hound-1');
  assert.deepEqual(loaded.banked, { 'silver-ring': 2 });
  assert.equal(loaded.recap.outcome, 'extracted');
  assert.equal(loaded.muted, true);
  assert.equal(loaded.raids, 1);
});

test('loadStock: absent key returns null', () => {
  const s = memStorage();
  assert.equal(loadStock(s), null);
  assert.equal(stockOrFresh(s).bones, 0);
});

test('loadStock: corrupt JSON falls back to null (fresh stock via stockOrFresh)', () => {
  const s = memStorage();
  s.setItem(SAVE_KEY, '{this is not json');
  assert.equal(loadStock(s), null);
  const fresh = stockOrFresh(s);
  assert.equal(fresh.bones, 0);
  assert.deepEqual(fresh.squad, []);
});

test('loadStock: wrong version is rejected', () => {
  const s = memStorage();
  const stock = createStock();
  stock.version = 2;
  saveStock(stock, s);
  assert.equal(loadStock(s), null);
});

test('loadStock: wrong field types are rejected, not crash', () => {
  const s = memStorage();
  for (const bad of [
    { version: 1, bones: 'lots', squad: [], banked: {} },
    { version: 1, bones: 1, squad: 'pack', banked: {} },
    { version: 1, bones: 1, squad: [], banked: { 'x': -3 } },
    { version: 1, bones: 1, squad: [], banked: { 'x': 1.5 } },
    { version: 1, bones: 1, squad: [], banked: {}, recap: 'none' },
    null,
    17,
    'string',
  ]) {
    s.setItem(SAVE_KEY, JSON.stringify(bad));
    assert.equal(loadStock(s), null, JSON.stringify(bad));
  }
});

test('clearSave removes the key', () => {
  const s = memStorage();
  saveStock(createStock(), s);
  clearSave(s);
  assert.equal(loadStock(s), null);
});

test('normalizeStock: trims zero-count banked entries and fills defaults', () => {
  const out = normalizeStock({
    version: 1, bones: 5, squad: [{ id: 'h' }],
    banked: { 'copper-coin': 0, 'bone-charm': 2 },
  });
  assert.deepEqual(out.banked, { 'bone-charm': 2 });
  assert.equal(out.muted, false);
  assert.equal(out.raids, 0);
  assert.equal(out.recap, null);
});

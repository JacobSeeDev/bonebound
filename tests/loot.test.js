import { test } from 'node:test';
import assert from 'node:assert';
import {
  LOOT_TABLE,
  pickItem,
  rollDrops,
  addToBag,
  mergeBags,
  bagValue,
  bagEntries,
  bagCount,
  itemInfo,
  itemName,
} from '../src/rules/loot.js';

// Deterministic rng: plays back a scripted sequence.
function seqRng(values) {
  let i = 0;
  return () => {
    const v = values[Math.min(i, values.length - 1)];
    i += 1;
    return v;
  };
}

test('loot table: four items, weights sum to 100', () => {
  assert.equal(LOOT_TABLE.length, 4);
  const ids = LOOT_TABLE.map((it) => it.id);
  assert.ok(ids.includes('copper-coin'));
  assert.ok(ids.includes('silver-ring'));
  assert.ok(ids.includes('bone-charm'));
  assert.ok(ids.includes('gravewax-candle'));
  const total = LOOT_TABLE.reduce((s, it) => s + it.weight, 0);
  assert.equal(total, 100);
});

test('pickItem: deterministic weighted selection', () => {
  // roll 0.00..0.49999 -> copper coin (weight 50)
  assert.equal(pickItem(seqRng([0.0])), 'copper-coin');
  assert.equal(pickItem(seqRng([0.49])), 'copper-coin');
  // 0.5..0.74999 -> silver ring
  assert.equal(pickItem(seqRng([0.5])), 'silver-ring');
  assert.equal(pickItem(seqRng([0.74])), 'silver-ring');
  // 0.75..0.89999 -> bone charm
  assert.equal(pickItem(seqRng([0.75])), 'bone-charm');
  // 0.9.. -> gravewax candle
  assert.equal(pickItem(seqRng([0.9])), 'gravewax-candle');
  assert.equal(pickItem(seqRng([0.9999])), 'gravewax-candle');
});

test('pickItem: every item reachable across a scan', () => {
  const seen = new Set();
  for (let i = 0; i < 100; i++) {
    seen.add(pickItem(() => i / 100));
  }
  for (const it of LOOT_TABLE) assert.ok(seen.has(it.id), it.id);
});

test('rollDrops: at least one item, tier gates bonus rolls', () => {
  // rng values: [pick, bonusRoll, pick, thirdRoll, pick...]
  // villager (tier1): bonus 0.25 -> 0.24 gives a second item, 0.25+ doesn't
  let drops = rollDrops(1, seqRng([0.0, 0.24, 0.5]));
  assert.equal(drops.length, 2);
  assert.deepEqual(drops, ['copper-coin', 'silver-ring']);

  drops = rollDrops(1, seqRng([0.0, 0.9]));
  assert.equal(drops.length, 1);
  assert.equal(drops[0], 'copper-coin');

  // tobias (tier3): bonus 0.75, plus a 0.5 third chance
  drops = rollDrops(3, seqRng([0.9, 0.1, 0.2, 0.49]));
  assert.equal(drops.length, 3);
  assert.deepEqual(drops, ['gravewax-candle', 'copper-coin', 'copper-coin']);

  drops = rollDrops(3, seqRng([0.9, 0.9, 0.9]));
  assert.equal(drops.length, 1);
});

test('rollDrops: tier clamping keeps unknown tiers sane', () => {
  const drops = rollDrops(99, seqRng([0.0, 0.9]));
  assert.equal(drops.length, 1);
  const drops0 = rollDrops(0, seqRng([0.0, 0.9]));
  assert.equal(drops0.length, 1);
});

test('bag helpers: add, merge, count, value', () => {
  const bag = {};
  addToBag(bag, 'copper-coin', 2);
  addToBag(bag, 'silver-ring');
  addToBag(bag, 'copper-coin'); // stacks to 3
  assert.deepEqual(bag, { 'copper-coin': 3, 'silver-ring': 1 });
  assert.equal(bagCount(bag), 4);
  assert.equal(bagValue(bag), 3 * 1 + 8);

  const into = { 'bone-charm': 1 };
  mergeBags(into, bag);
  assert.deepEqual(into, { 'bone-charm': 1, 'copper-coin': 3, 'silver-ring': 1 });
});

test('bagEntries: table order, zero-count skipped, values computed', () => {
  const entries = bagEntries({ 'silver-ring': 2, 'gravewax-candle': 1 });
  assert.deepEqual(entries, [
    { id: 'silver-ring', name: 'Silver Ring', count: 2, value: 16 },
    { id: 'gravewax-candle', name: 'Gravewax Candle', count: 1, value: 3 },
  ]);
  assert.deepEqual(bagEntries({}), []);
});

test('itemInfo/itemName: lookup and fallback', () => {
  assert.equal(itemInfo('silver-ring').value, 8);
  assert.equal(itemName('bone-charm'), 'Bone Charm');
  assert.equal(itemInfo('nope'), null);
  assert.equal(itemName('nope'), 'nope');
});

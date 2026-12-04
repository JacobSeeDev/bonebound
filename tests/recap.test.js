import { test } from 'node:test';
import assert from 'node:assert';
import {
  createRun,
  recordKill,
  recordDeath,
  addLoot,
  finishRun,
  assembleRecap,
  recapLine,
  itemNames,
} from '../src/rules/recap.js';
import { createStock, addBones, bankRun, loseCarried } from '../src/rules/stock.js';

test('createRun: clean slate', () => {
  const r = createRun();
  assert.equal(r.zone, 'hollowmere');
  assert.equal(r.kills, 0);
  assert.equal(r.deaths, 0);
  assert.equal(r.outcome, null);
  assert.deepEqual(r.loot, {});
});

test('assembleRecap: extracted run lists banked haul', () => {
  const stock = createStock();
  addBones(stock, 4);
  const run = createRun();
  recordKill(run); recordKill(run); recordKill(run);
  addLoot(run, 'copper-coin', 2);
  addLoot(run, 'silver-ring', 1);
  finishRun(run, 'extracted');
  bankRun(run, stock); // extraction merges into the vault
  const recap = assembleRecap(run, stock);
  assert.equal(recap.outcome, 'extracted');
  assert.equal(recap.extracted, true);
  assert.equal(recap.kills, 3);
  assert.equal(recap.deaths, 0);
  assert.equal(recap.itemCount, 3);
  assert.equal(recap.value, 2 * 1 + 8);
  assert.equal(recap.bonesAtEnd, 4);
  assert.equal(recap.bonesLost, 0);
  assert.ok(recapLine(recap).includes('3 kills'));
  assert.ok(recapLine(recap).includes('escaped'));
  assert.equal(itemNames(recap), '2 Copper Coin, 1 Silver Ring');
});

test('assembleRecap: died run mourns the lost haul, no bones left', () => {
  const stock = createStock();
  addBones(stock, 9);
  const run = createRun();
  recordKill(run);
  addLoot(run, 'gravewax-candle');
  addLoot(run, 'bone-charm');
  finishRun(run, 'died');
  recordDeath(run);
  const lost = loseCarried(run, stock);
  assert.equal(lost.bones, 9);
  assert.deepEqual(lost.loot, { 'gravewax-candle': 1, 'bone-charm': 1 });
  assert.equal(stock.bones, 0);

  const recap = assembleRecap(run, stock);
  assert.equal(recap.outcome, 'died');
  assert.equal(recap.extracted, false);
  assert.equal(recap.kills, 1);
  assert.equal(recap.deaths, 1);
  assert.equal(recap.itemCount, 2);
  assert.equal(recap.value, 3 + 5);
  assert.equal(recap.bonesAtEnd, 0);
  assert.equal(recap.bonesLost, 9);
  assert.ok(recapLine(recap).includes('died'));
});

test('assembleRecap: unfinished run yields null', () => {
  const run = createRun();
  recordKill(run);
  assert.equal(assembleRecap(run, createStock()), null);
  assert.equal(recapLine(null), 'No raid yet.');
});

test('finishRun: outcome is write-once', () => {
  const run = createRun();
  assert.equal(finishRun(run, 'extracted'), 'extracted');
  assert.equal(finishRun(run, 'died'), 'extracted');
  assert.equal(run.outcome, 'extracted');
});

test('bankRun: merges into vault and keeps bones', () => {
  const stock = createStock();
  stock.banked = { 'copper-coin': 1 };
  const run = createRun();
  addLoot(run, 'copper-coin', 2);
  addLoot(run, 'silver-ring');
  const res = bankRun(run, stock);
  assert.equal(res.items, 2);
  assert.deepEqual(stock.banked, { 'copper-coin': 3, 'silver-ring': 1 });
});

// Recap rules: the LAST RAID summary object. Pure.

import { bagEntries, bagValue, bagCount, itemName } from './loot.js';

export function createRun(zone = 'hollowmere') {
  return {
    zone,
    kills: 0,
    deaths: 0,
    outcome: null,   // 'extracted' | 'died'
    loot: {},        // {itemId: count} — carried this run
    bonesAtStart: 0,
    bonesAtEnd: 0,
    bonesLost: 0,
  };
}

export function recordKill(run) {
  run.kills += 1;
}

export function recordDeath(run) {
  run.deaths += 1;
}

/** Enemy died and dropped items: note them as carried. */
export function addLoot(run, itemId, n = 1) {
  run.loot[itemId] = (run.loot[itemId] || 0) + n;
}

/** Seal the run with an outcome (idempotent guard). */
export function finishRun(run, outcome) {
  if (run.outcome) return run.outcome;
  run.outcome = outcome;
  return outcome;
}

/**
 * Assemble the LAST RAID recap from a finished run.
 * `stockAfter` is the stock as it stands once the run resolved (extract
 * merged the loot; death already stripped it) — the recap still lists what
 * the haul contained, from `run.loot` / `lostLoot`.
 */
export function assembleRecap(run, stockAfter = null) {
  if (!run || !run.outcome) return null;
  const died = run.outcome === 'died';
  const bag = died ? (run.lostLoot || {}) : run.loot;
  const entries = bagEntries(bag);
  return {
    zone: run.zone,
    outcome: run.outcome,
    kills: run.kills,
    deaths: run.deaths,
    items: entries,
    itemCount: bagCount(bag),
    value: bagValue(bag),
    bonesAtEnd: died ? 0 : (stockAfter ? stockAfter.bones : run.bonesAtEnd),
    bonesLost: died ? run.bonesLost : 0,
    extracted: !died,
  };
}

/** One-line summary for toasts/HUD ("2 kills · 3 items worth 12"). */
export function recapLine(recap) {
  if (!recap) return 'No raid yet.';
  const bits = [
    `${recap.kills} kill${recap.kills === 1 ? '' : 's'}`,
    recap.deaths > 0 ? 'you died' : 'escaped',
  ];
  if (recap.itemCount > 0) {
    bits.push(`${recap.itemCount} item${recap.itemCount === 1 ? '' : 's'} worth ${recap.value}`);
  } else {
    bits.push('no loot');
  }
  return bits.join(' · ');
}

/** Names list for panels: "2 Copper Coin, 1 Silver Ring". */
export function itemNames(recap) {
  return (recap?.items || []).map((e) => `${e.count} ${itemName(e.id)}`).join(', ');
}

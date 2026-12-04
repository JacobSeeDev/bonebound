// Loot rules: table + weighted rolls with an injected rng. Pure.

export const LOOT_TABLE = [
  { id: 'copper-coin', name: 'Copper Coin', weight: 50, value: 1, color: '#c98a4b' },
  { id: 'silver-ring', name: 'Silver Ring', weight: 25, value: 8, color: '#c9d6e4' },
  { id: 'bone-charm', name: 'Bone Charm', weight: 15, value: 5, color: '#e5dcc0' },
  { id: 'gravewax-candle', name: 'Gravewax Candle', weight: 10, value: 3, color: '#e8b46a' },
];

const BY_ID = new Map(LOOT_TABLE.map((it) => [it.id, it]));
const TOTAL_WEIGHT = LOOT_TABLE.reduce((s, it) => s + it.weight, 0);

export function itemInfo(id) {
  return BY_ID.get(id) || null;
}

export function itemName(id) {
  return BY_ID.get(id)?.name || id;
}

/** Weighted pick of one item id. rng: () => [0, 1). */
export function pickItem(rng) {
  let roll = rng() * TOTAL_WEIGHT;
  for (const it of LOOT_TABLE) {
    roll -= it.weight;
    if (roll < 0) return it.id;
  }
  return LOOT_TABLE[LOOT_TABLE.length - 1].id;
}

// Bonus-drop chance per enemy tier (second/third item).
const BONUS_CHANCE = { 1: 0.25, 2: 0.5, 3: 0.75 };

/**
 * Roll the drops an enemy of `tier` leaves on the ground.
 * Always at least one item; tiered chance of more. Returns item ids
 * (with repeats possible — coins can stack).
 */
export function rollDrops(tier, rng) {
  const t = Math.max(1, Math.min(3, tier));
  const drops = [pickItem(rng)];
  const bonus = BONUS_CHANCE[t];
  if (rng() < bonus) drops.push(pickItem(rng));
  if (t >= 3 && rng() < 0.5) drops.push(pickItem(rng));
  return drops;
}

/** Add n of itemId to a loot bag ({id: count}). */
export function addToBag(bag, itemId, n = 1) {
  bag[itemId] = (bag[itemId] || 0) + n;
  return bag;
}

/** Merge a bag into another (mutates `into`). */
export function mergeBags(into, from) {
  for (const [id, n] of Object.entries(from || {})) {
    into[id] = (into[id] || 0) + n;
  }
  return into;
}

/** Total gold value of a bag. */
export function bagValue(bag) {
  let v = 0;
  for (const [id, n] of Object.entries(bag || {})) {
    v += (BY_ID.get(id)?.value || 0) * n;
  }
  return v;
}

/** Bag as ordered [{id, name, count, value}] (table order, zero entries skipped). */
export function bagEntries(bag) {
  return LOOT_TABLE
    .filter((it) => (bag[it.id] || 0) > 0)
    .map((it) => ({ id: it.id, name: it.name, count: bag[it.id], value: it.value * bag[it.id] }));
}

export function bagCount(bag) {
  return Object.values(bag || {}).reduce((s, n) => s + n, 0);
}

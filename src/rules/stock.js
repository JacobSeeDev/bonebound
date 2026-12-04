// Stock: the session-persistent layer (carried bones, squad, banked loot).
// Pure logic, no DOM. The Crypt/Graveyard scenes call these; save/load (M3)
// will serialize the same plain object.

import { mulberry32 } from './rng.js';

export const HOUND_RAISE_COST = 6;
export const MAX_HOUNDS = 3;
export const BONES_PER_ENTRY_MIN = 8;
export const BONES_PER_ENTRY_MAX = 14;

export function createStock() {
  return {
    version: 1,
    bones: 0,        // carried bones (lost on death)
    squad: [],       // [{ id, kind: 'grave-hound', raisedAt }]
    banked: {},      // banked loot counts ({itemId: count})
    recap: null,     // last raid summary
    muted: false,
    raids: 0,        // completed raids (extracted or died)
  };
}

/** Total number of banked items. */
export function bankedCount(stock) {
  return Object.values(stock.banked || {}).reduce((s, n) => s + n, 0);
}

/** Carry n more bones. Returns the new total. */
export function addBones(stock, n) {
  stock.bones += n;
  return stock.bones;
}

/** How many more bones the next raise needs (0 if affordable). */
export function shortfall(stock) {
  return Math.max(0, HOUND_RAISE_COST - stock.bones);
}

/** Gate check for raising the next Grave Hound. Never mutates. */
export function canRaiseHound(stock) {
  const full = stock.squad.length >= MAX_HOUNDS;
  const enough = stock.bones >= HOUND_RAISE_COST;
  return {
    ok: enough && !full,
    cost: HOUND_RAISE_COST,
    shortfall: enough ? 0 : HOUND_RAISE_COST - stock.bones,
    squadFull: full,
  };
}

/** Spend bones and add a hound to the squad. No-op (with reason) if gated. */
export function raiseHound(stock, now = 0) {
  const gate = canRaiseHound(stock);
  if (!gate.ok) {
    return {
      ok: false,
      reason: gate.squadFull ? 'squad-full' : 'not-enough-bones',
      shortfall: gate.shortfall,
    };
  }
  stock.bones -= HOUND_RAISE_COST;
  const hound = { id: `hound-${stock.squad.length + 1}`, kind: 'grave-hound', raisedAt: now };
  stock.squad.push(hound);
  return { ok: true, hound, spent: HOUND_RAISE_COST, bonesLeft: stock.bones };
}

const isFloor = (ch) => ch === '.';

/**
 * Scatter `count` bone pickups over floor tiles of `map`, deterministically
 * from `seed`. Avoids the door tiles in `avoid` (tile coords) and duplicate
 * tiles. Returns [{ tx, ty, x, y }] with pixel centers.
 */
export function scatterBones(map, tileSize, seed, count, avoid = []) {
  const rng = mulberry32(seed);
  const floors = [];
  for (let ty = 0; ty < map.length; ty++) {
    for (let tx = 0; tx < map[ty].length; tx++) {
      if (isFloor(map[ty][tx])) floors.push({ tx, ty });
    }
  }
  const avoidKeys = new Set(avoid.map((a) => `${a.tx},${a.ty}`));
  const taken = new Set();
  const out = [];
  const want = Math.min(count, floors.length);
  let guard = want * 40;
  while (out.length < want && guard-- > 0) {
    const cell = floors[Math.floor(rng() * floors.length)];
    const key = `${cell.tx},${cell.ty}`;
    if (taken.has(key) || avoidKeys.has(key)) continue;
    taken.add(key);
    const jitterX = (rng() - 0.5) * (tileSize * 0.4);
    const jitterY = (rng() - 0.5) * (tileSize * 0.4);
    out.push({
      tx: cell.tx,
      ty: cell.ty,
      x: cell.tx * tileSize + tileSize / 2 + jitterX,
      y: cell.ty * tileSize + tileSize / 2 + jitterY,
    });
  }
  return out;
}

/** How many bones the graveyard yields this entry (8–14). */
export function bonesForEntry(rng) {
  return BONES_PER_ENTRY_MIN + Math.floor(rng() * (BONES_PER_ENTRY_MAX - BONES_PER_ENTRY_MIN + 1));
}

// ---- raid outcomes (M3) ----

/**
 * Extraction: merge the run's carried loot into the banked vault.
 * Bones carried home are kept. Mutates `stock.banked`; run loot is cleared
 * by the caller (it is now banked). Returns the banked entries.
 */
export function bankRun(run, stock) {
  const banked = { ...run.loot };
  for (const [id, n] of Object.entries(run.loot || {})) {
    stock.banked[id] = (stock.banked[id] || 0) + n;
  }
  run.bonesAtEnd = stock.bones;
  return { banked, items: Object.keys(banked).length };
}

/**
 * Death in the raid zone: carried bones and loot are lost. Returns what was
 * lost so the recap can mourn it. Mutates stock.bones and run.
 */
export function loseCarried(run, stock) {
  const lost = {
    bones: stock.bones,
    loot: { ...run.loot },
  };
  stock.bones = 0;
  run.bonesLost = lost.bones;
  run.lostLoot = lost.loot;
  run.loot = {};
  run.bonesAtEnd = 0;
  return lost;
}

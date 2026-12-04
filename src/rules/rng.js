// Deterministic seeded RNG (mulberry32). Pure, no DOM.

/** Returns a rng function producing floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [lo, hi] inclusive from an rng. */
export function intInRange(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** Seed mixing so small seed deltas spread out. */
export function mixSeed(...parts) {
  let h = 0x9e3779b9;
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 2654435761);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

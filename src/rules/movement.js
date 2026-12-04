// Pure movement/collision rules: no DOM, no canvas. Works on plain tile grids.

export const SOLID_CHARS = new Set(['#', 'W']);

export function tileAt(map, tx, ty) {
  if (ty < 0 || ty >= map.length) return '#';
  const row = map[ty];
  if (tx < 0 || tx >= row.length) return '#';
  return row[tx];
}

export function isSolid(map, tx, ty) {
  return SOLID_CHARS.has(tileAt(map, tx, ty));
}

/** Circle (x, y, r) vs axis-aligned tile grid overlap test. Coordinates in pixels. */
export function circleHitsTiles(x, y, r, map, tileSize) {
  const minTx = Math.floor((x - r) / tileSize);
  const maxTx = Math.floor((x + r) / tileSize);
  const minTy = Math.floor((y - r) / tileSize);
  const maxTy = Math.floor((y + r) / tileSize);
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isSolid(map, tx, ty)) continue;
      // Closest point on the tile AABB to the circle center.
      const cx = Math.max(tx * tileSize, Math.min(x, (tx + 1) * tileSize));
      const cy = Math.max(ty * tileSize, Math.min(y, (ty + 1) * tileSize));
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

/**
 * Move a circle entity through the tilemap, resolving each axis separately
 * so the entity slides along walls. Mutates nothing; returns the new position.
 */
export function tryMove(entity, dx, dy, map, tileSize) {
  const { x, y, r } = entity;
  let nx = x;
  let ny = y;
  if (dx !== 0 && !circleHitsTiles(x + dx, y, r, map, tileSize)) nx = x + dx;
  if (dy !== 0 && !circleHitsTiles(nx, y + dy, r, map, tileSize)) ny = y + dy;
  return { x: nx, y: ny };
}

/** Find every map cell whose char is in `chars`, as pixel centers. */
export function findMarkers(map, chars, tileSize) {
  const want = new Set(chars);
  const out = [];
  for (let ty = 0; ty < map.length; ty++) {
    for (let tx = 0; tx < map[ty].length; tx++) {
      const c = map[ty][tx];
      if (want.has(c)) {
        out.push({
          char: c,
          tx,
          ty,
          x: tx * tileSize + tileSize / 2,
          y: ty * tileSize + tileSize / 2,
        });
      }
    }
  }
  return out;
}

/** Replace marker chars with floor so the walkable grid stays clean. */
export function stripMarkers(map, floor = '.') {
  return map.map((row) => row.replace(/[AIRGHPS]/g, floor));
}

/** Distance check for interactions. */
export function withinRadius(ax, ay, bx, by, r) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy <= r * r;
}

/** Nearest of `points` to (x, y) within `radius`, or null. */
export function nearestPoint(x, y, points, radius) {
  let best = null;
  let bestD = radius * radius;
  for (const p of points) {
    const dx = x - p.x;
    const dy = y - p.y;
    const d = dx * dx + dy * dy;
    if (d <= bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

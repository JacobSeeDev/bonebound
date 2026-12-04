import { test } from 'node:test';
import assert from 'node:assert';
import {
  circleHitsTiles,
  tryMove,
  findMarkers,
  stripMarkers,
  isSolid,
  nearestPoint,
  withinRadius,
} from '../src/rules/movement.js';

const T = 48;
const MAP = [
  '##########',
  '#........#',
  '#........#',
  '#..A..I..#',
  '#........#',
  '#...G....#',
  '##########',
];

test('isSolid: walls and out-of-bounds are solid, floors are not', () => {
  assert.equal(isSolid(MAP, 0, 0), true);
  assert.equal(isSolid(MAP, 1, 1), false);
  assert.equal(isSolid(MAP, 99, 99), true);
  assert.equal(isSolid(MAP, -1, 2), true);
});

test('circleHitsTiles: overlap detection vs walls', () => {
  // Wall runs along x=0..48. Circle at x=60, r=10: no hit.
  assert.equal(circleHitsTiles(60, 72, 10, MAP, T), false);
  // Pushed to x=45 (center row): overlaps wall column.
  assert.equal(circleHitsTiles(45, 72, 10, MAP, T), true);
  // Far inside the room.
  assert.equal(circleHitsTiles(240, 240, 14, MAP, T), false);
  // Corner of the map: touching outer wall.
  assert.equal(circleHitsTiles(50, 50, 14, MAP, T), true);
});

test('tryMove: wall blocks movement on one axis, allows slide on the other', () => {
  const e = { x: 72, y: 240, r: 12 }; // just right of the left wall, mid-room
  // Moving left into the wall: x clamps.
  const blocked = tryMove(e, -30, 0, MAP, T);
  assert.equal(blocked.x, 72);
  assert.equal(blocked.y, 240);
  // Moving left+down: x blocked, y still moves (slide).
  const slide = tryMove(e, -30, 20, MAP, T);
  assert.equal(slide.x, 72);
  assert.equal(slide.y, 260);
  // Free diagonal.
  const free = tryMove(e, 20, 20, MAP, T);
  assert.deepEqual(free, { x: 92, y: 260 });
});

test('tryMove: cannot tunnel through the bottom wall', () => {
  const e = { x: 240, y: 216, r: 12 }; // just above bottom wall (rows 7)
  const moved = tryMove(e, 0, 200, MAP, T);
  assert.equal(moved.y, 216); // y blocked entirely, even by a big step
  assert.equal(moved.x, 240);
});

test('findMarkers and stripMarkers', () => {
  const markers = findMarkers(MAP, ['A', 'I', 'G'], T);
  assert.equal(markers.length, 3);
  const altar = markers.find((m) => m.char === 'A');
  assert.equal(altar.tx, 3);
  assert.equal(altar.ty, 3);
  assert.equal(altar.x, 3 * T + T / 2);

  const stripped = stripMarkers(MAP);
  assert.equal(stripped[3], '#........#');
  assert.equal(stripped[5], '#........#');
  // Original untouched
  assert.equal(MAP[3], '#..A..I..#');
});

test('withinRadius and nearestPoint', () => {
  assert.equal(withinRadius(0, 0, 3, 4, 5), true);
  assert.equal(withinRadius(0, 0, 3, 4, 4), false);

  const pts = [
    { x: 10, y: 0, id: 'a' },
    { x: 100, y: 0, id: 'b' },
  ];
  assert.equal(nearestPoint(12, 0, pts, 30).id, 'a');
  assert.equal(nearestPoint(50, 0, pts, 30), null); // both too far
  assert.equal(nearestPoint(90, 0, pts, 30).id, 'b');
});

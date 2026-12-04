// Graveyard: the gathering zone. Moonlit sky band, iron fence, scattered
// graves, drifting mist, and bone pickups (8–14 per entry, seeded layout).
// The crypt archway at the top leads back to the hub.

import { createCamera, setMapBounds, snapTo, follow } from '../render/camera.js';
import { createPlayer, updatePlayer, drawPlayer } from '../entities/player.js';
import { findMarkers, nearestPoint } from '../rules/movement.js';
import { mulberry32, mixSeed } from '../rules/rng.js';
import {
  scatterBones,
  addBones,
  bonesForEntry,
} from '../rules/stock.js';
import { hash2, flicker } from '../render/draw.js';
import {
  spawnSquad,
  updateSquad,
  drawSquad,
  collectBones,
  drawBones,
  drawHud,
} from './common.js';

const TILE = 48;
const MAP_W = 46; // tiles
const MAP_H = 36;
const SKY_ROWS = 4;         // drawn as sky band (solid tiles)
const GRAVE_SEED = 0x51ce;
const TREE_COUNT = 6;
const GRAVE_COUNT = 30;

/** Deterministic graveyard map: border + fence + scattered graves/trees. */
function buildMap() {
  const rng = mulberry32(GRAVE_SEED);
  const rows = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = new Array(MAP_W).fill('.');
    for (let x = 0; x < MAP_W; x++) {
      const border = y === 0 || y === MAP_H - 1 || x === 0 || x === MAP_W - 1;
      if (y < SKY_ROWS) row[x] = '#';
      else if (border) row[x] = '#';
      else if (y === SKY_ROWS) row[x] = '#'; // fence row (door punched below)
    }
    rows.push(row);
  }
  // crypt archway: a 3-wide gap in the fence row + approach tiles
  const doorX = Math.floor(MAP_W / 2);
  for (let dx = -1; dx <= 1; dx++) {
    rows[SKY_ROWS][doorX + dx] = '.';
    rows[SKY_ROWS - 1][doorX + dx] = '.'; // walkable notch up to the sky band
  }
  // place door marker on the approach
  rows[SKY_ROWS - 1][doorX] = 'E';

  // scattered graves, keeping the central path & door approach clear
  const occupied = new Set();
  const key = (x, y) => `${x},${y}`;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = 0; dy <= 3; dy++) occupied.add(key(doorX + dx, SKY_ROWS + 1 + dy));
  }
  const graveTiles = new Set();
  let placed = 0;
  let guard = 500;
  while (placed < GRAVE_COUNT && guard-- > 0) {
    const x = 2 + Math.floor(rng() * (MAP_W - 4));
    const y = SKY_ROWS + 2 + Math.floor(rng() * (MAP_H - SKY_ROWS - 4));
    if (occupied.has(key(x, y))) continue;
    // spacing: keep 1 tile around each grave
    let clear = true;
    for (let dy = -1; dy <= 1 && clear; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (occupied.has(key(x + dx, y + dy))) { clear = false; break; }
      }
    }
    if (!clear) continue;
    rows[y][x] = 'W';
    occupied.add(key(x, y));
    graveTiles.add(key(x, y));
    placed++;
  }

  // dead trees (solid, tall)
  const trees = [];
  let treeCount = 0;
  guard = 200;
  while (treeCount < TREE_COUNT && guard-- > 0) {
    const x = 2 + Math.floor(rng() * (MAP_W - 4));
    const y = SKY_ROWS + 4 + Math.floor(rng() * (MAP_H - SKY_ROWS - 6));
    if (occupied.has(key(x, y)) || Math.abs(x - doorX) < 3) continue;
    let clear = true;
    for (let dy = -1; dy <= 1 && clear; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (occupied.has(key(x + dx, y + dy))) { clear = false; break; }
      }
    }
    if (!clear) continue;
    rows[y][x] = 'T';
    occupied.add(key(x, y));
    trees.push({
      tx: x, ty: y,
      x: x * TILE + TILE / 2,
      y: y * TILE + TILE / 2 + 14,
    });
    treeCount++;
  }

  // walk grid: trees solid like walls, door marker floor
  const walk = rows.map((row) => row.join('').replace(/T/g, 'W').replace(/E/g, '.'));
  return { map: rows.map((r) => r.join('')), walk, trees, graveTiles, doorX };
}

export const graveyardScene = {
  id: 'graveyard',
  interactHintActive: false,

  enter(game, params = {}) {
    const built = buildMap();
    const markers = findMarkers(built.map, ['E'], TILE);

    const door = markers.find((m) => m.char === 'E');
    const mapW = MAP_W * TILE;
    const mapH = MAP_H * TILE;
    const cam = createCamera(game.viewW, game.viewH);
    setMapBounds(cam, mapW, mapH);

    // session: bone scatter is per entry, seeded by entry count
    game.session.entries += 1;
    const rng = mulberry32(mixSeed(game.session.entries, 0xb0ae5));
    const count = bonesForEntry(rng);
    const bones = scatterBones(
      built.walk,
      TILE,
      mixSeed(game.session.entries, 0x51ce),
      count,
      [{ tx: door.tx, ty: door.ty }, { tx: door.tx, ty: door.ty + 1 }]
    );

    const player = createPlayer(door.x, door.ty * TILE + TILE + 26);

    game.world = {
      zone: 'graveyard',
      walk: built.walk,
      markers,
      door,
      graveTiles: built.graveTiles,
      trees: built.trees,
      tileSize: TILE,
      mapW,
      mapH,
      player,
      cam,
      bones,
      hounds: [],
    };
    snapTo(cam, player.x, player.y);
    spawnSquad(game, player);
    game.addToast('The graveyard. Bones lie among the graves.', 3);
  },

  update(dt, game) {
    const w = game.world;
    updatePlayer(w.player, dt, game.input.axis(), w.walk, TILE);
    updateSquad(game, dt);

    // bone pickups
    const got = collectBones(game);
    if (got > 0) {
      addBones(game.stock, got);
      game.addToast(`+${got} bone${got > 1 ? 's' : ''} (${game.stock.bones} carried)`, 1.6);
    }

    // archway back to the crypt
    const nearDoor = nearestPoint(w.player.x, w.player.y, [w.door], 74);
    this.interactHintActive = !!nearDoor;
    if (nearDoor && game.input.consumeInteract()) {
      game.addToast('You slip back into the crypt.');
      game.setScene('crypt', { spawnAt: 'gate' });
      return;
    }

    follow(w.cam, w.player.x, w.player.y, dt);
  },

  render(ctx, game) {
    const w = game.world;
    const t = game.time;
    const cam = w.cam;

    ctx.fillStyle = '#05060e';
    ctx.fillRect(0, 0, game.viewW, game.viewH);
    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    this.drawSky(ctx, w, t, cam);
    this.drawGround(ctx, w);
    this.drawFence(ctx, w);
    this.drawGraves(ctx, w);
    this.drawTrees(ctx, w, t);
    this.drawMoonlight(ctx, w, t);
    this.drawArchway(ctx, w, t);
    drawBones(ctx, game, t);
    drawSquad(ctx, game, t);
    drawPlayer(ctx, w.player, t);
    this.drawMist(ctx, w, t);
    this.drawHint(ctx, game);

    ctx.restore();

    // cold vignette, slightly stronger than the crypt
    const g = ctx.createRadialGradient(
      game.viewW / 2, game.viewH / 2, game.viewH * 0.34,
      game.viewW / 2, game.viewH / 2, game.viewH * 0.95
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,3,10,0.62)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, game.viewW, game.viewH);

    drawHud(ctx, game, 'THE GRAVEYARD');
  },

  // ---- atmosphere pieces ----

  drawSky(ctx, w, t, cam) {
    // Sky occupies the top band of the map itself (rows 0..SKY_ROWS-1).
    const skyTop = 0;
    const skyBottom = SKY_ROWS * TILE;
    const g = ctx.createLinearGradient(0, skyTop, 0, skyBottom);
    g.addColorStop(0, '#070819');
    g.addColorStop(0.6, '#101430');
    g.addColorStop(1, '#1a1e3e');
    ctx.fillStyle = g;
    ctx.fillRect(0, skyTop, w.mapW, skyBottom);

    // stars
    for (let i = 0; i < 160; i++) {
      const sx = hash2(i, 13) * w.mapW;
      const sy = hash2(i, 29) * (skyBottom - 30);
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.5 + hash2(i, 31) * 2) + i));
      ctx.fillStyle = `rgba(210, 215, 250, ${0.2 + tw * 0.5})`;
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }

    // moon: big, low, haloed
    const mx = w.mapW * 0.72;
    const my = skyBottom * 0.62;
    const halo = ctx.createRadialGradient(mx, my, 50, mx, my, 300);
    halo.addColorStop(0, 'rgba(226, 232, 255, 0.32)');
    halo.addColorStop(1, 'rgba(226, 232, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, 300, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef1fa';
    ctx.beginPath();
    ctx.arc(mx, my, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(176, 184, 214, 0.6)';
    for (const [dx, dy, r] of [[-16, -10, 8], [14, 16, 6], [3, -22, 4], [-7, 20, 5]]) {
      ctx.beginPath();
      ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // drifting cloud veil across the moon
    const cx = ((t * 14) % (w.mapW + 500)) - 250;
    ctx.fillStyle = 'rgba(16, 18, 42, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, my - 6, 190, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 120, my + 8, 140, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // far tree line silhouette against the sky
    ctx.fillStyle = '#0a0c18';
    ctx.beginPath();
    ctx.moveTo(0, skyBottom);
    for (let x = 0; x <= w.mapW; x += 28) {
      const n = hash2(Math.floor(x / 28), 77);
      ctx.lineTo(x, skyBottom - 8 - n * 34);
    }
    ctx.lineTo(w.mapW, skyBottom);
    ctx.closePath();
    ctx.fill();
  },

  drawGround(ctx, w) {
    for (let ty = SKY_ROWS; ty < w.walk.length; ty++) {
      for (let tx = 0; tx < w.walk[ty].length; tx++) {
        const c = w.walk[ty][tx];
        if (c === '#') continue;
        const n = hash2(tx, ty);
        // moonlit grass: cold green-grey with variance
        const base = 14 + n * 8;
        ctx.fillStyle = `rgb(${base + 6}, ${base + 16}, ${base + 4})`;
        ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        // grass tufts
        if (n > 0.55) {
          ctx.strokeStyle = 'rgba(46, 66, 48, 0.55)';
          ctx.lineWidth = 1.2;
          const gx = tx * TILE + 8 + n * 26;
          const gy = ty * TILE + 10 + hash2(ty, tx) * 26;
          ctx.beginPath();
          ctx.moveTo(gx, gy + 5);
          ctx.lineTo(gx - 2, gy);
          ctx.moveTo(gx + 3, gy + 5);
          ctx.lineTo(gx + 5, gy);
          ctx.moveTo(gx + 1, gy + 5);
          ctx.lineTo(gx + 1, gy - 2);
          ctx.stroke();
        }
        // dead leaves
        if (hash2(tx * 5, ty * 3) > 0.88) {
          ctx.fillStyle = 'rgba(84, 66, 40, 0.5)';
          ctx.beginPath();
          ctx.ellipse(tx * TILE + 10 + n * 24, ty * TILE + 24, 3.4, 1.8, n * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // worn dirt path from the archway down the middle
    const doorX = w.door.x;
    const g = ctx.createLinearGradient(0, SKY_ROWS * TILE, 0, w.mapH);
    g.addColorStop(0, 'rgba(58, 46, 34, 0.55)');
    g.addColorStop(1, 'rgba(48, 40, 30, 0.15)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(doorX - 40, SKY_ROWS * TILE);
    for (let y = SKY_ROWS * TILE; y <= w.mapH; y += TILE) {
      const wob = Math.sin(y * 0.01) * 26;
      ctx.lineTo(doorX - 58 + wob, y);
    }
    ctx.lineTo(doorX + 58, w.mapH);
    for (let y = w.mapH; y >= SKY_ROWS * TILE; y -= TILE) {
      const wob = Math.sin(y * 0.01) * 26;
      ctx.lineTo(doorX + 58 + wob, y);
    }
    ctx.closePath();
    ctx.fill();
  },

  drawFence(ctx, w) {
    // iron fence along SKY_ROWS and the outer border below the sky
    for (let tx = 0; tx < w.walk[SKY_ROWS].length; tx++) {
      const c = w.walk[SKY_ROWS][tx];
      const x = tx * TILE;
      const y = SKY_ROWS * TILE;
      if (c === '#') {
        // post + rails + spear tips
        ctx.strokeStyle = '#181527';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + TILE / 2, y + 40);
        ctx.lineTo(x + TILE / 2, y - 4);
        ctx.stroke();
        ctx.fillStyle = '#241f33';
        for (const bx of [x + 10, x + TILE - 10]) {
          ctx.beginPath();
          ctx.moveTo(bx, y + 36);
          ctx.lineTo(bx, y + 6);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(bx, y + 4, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = '#211c31';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y + 14);
        ctx.lineTo(x + TILE, y + 14);
        ctx.moveTo(x, y + 30);
        ctx.lineTo(x + TILE, y + 30);
        ctx.stroke();
      }
    }
    // side/bottom fence: dark hedge-wall
    for (let ty = SKY_ROWS; ty < w.walk.length; ty++) {
      for (let tx = 0; tx < w.walk[ty].length; tx++) {
        const c = w.walk[ty][tx];
        if (c !== '#' || (tx !== 0 && tx !== w.walk[ty].length - 1 && ty !== w.walk.length - 1)) continue;
        const x = tx * TILE;
        const y = ty * TILE;
        const n = hash2(tx + 40, ty + 9);
        ctx.fillStyle = `rgb(${16 + n * 8}, ${26 + n * 12}, ${18 + n * 8})`;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = 'rgba(60, 92, 60, 0.35)';
        for (let i = 0; i < 5; i++) {
          const hx = x + hash2(tx * 3 + i, ty) * TILE;
          const hy = y + hash2(tx, ty * 3 + i) * TILE;
          ctx.beginPath();
          ctx.arc(hx, hy, 4 + hash2(i, tx + ty) * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  },

  drawGraves(ctx, w) {
    for (const gkey of w.graveTiles) {
      const tx = Number(gkey.split(',')[0]);
      const ty = Number(gkey.split(',')[1]);
      const x = tx * TILE + TILE / 2;
      const y = ty * TILE + TILE / 2;
      const n = hash2(tx * 7, ty * 5);
        const style = n < 0.45 ? 'tomb' : n < 0.8 ? 'cross' : 'obelisk';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((hash2(tx, ty) - 0.5) * 0.24);
        // mound of fresh earth before the stone
        ctx.fillStyle = 'rgba(40, 30, 22, 0.7)';
        ctx.beginPath();
        ctx.ellipse(0, 16, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        // moon rim light
        if (style === 'tomb') {
          ctx.fillStyle = '#232030';
          rrTomb(ctx, -14, -34, 28, 40);
          ctx.fill();
          ctx.strokeStyle = 'rgba(150, 162, 210, 0.4)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, -22);
          ctx.quadraticCurveTo(0, -38, 10, -22);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(10, 10, 16, 0.8)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-6, -8);
          ctx.lineTo(6, -8);
          ctx.moveTo(-6, -2);
          ctx.lineTo(3, -2);
          ctx.stroke();
        } else if (style === 'cross') {
          ctx.fillStyle = '#262236';
          ctx.fillRect(-16, -6, 32, 14); // base
          ctx.fillRect(-4, -40, 8, 36);
          ctx.fillRect(-13, -30, 26, 8);
          ctx.strokeStyle = 'rgba(150, 162, 210, 0.35)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(-4, -40, 8, 36);
        } else {
          ctx.fillStyle = '#232032';
          ctx.beginPath();
          ctx.moveTo(-8, 12);
          ctx.lineTo(-8, -34);
          ctx.lineTo(0, -46);
          ctx.lineTo(8, -34);
          ctx.lineTo(8, 12);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(150, 162, 210, 0.4)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-4, -32);
          ctx.lineTo(-4, 8);
          ctx.stroke();
        }
        ctx.restore();
    }
  },

  drawTrees(ctx, w, t) {
    // 'W'-grid trees were placed as 'T' in the raw map; we stored them in
    // markers? Simpler: re-scan the raw map is gone, so trees are tracked at
    // enter time — but we replaced T with W. Keep a decor list instead.
    for (const tr of w.trees || []) {
      const sway = Math.sin(t * 0.7 + tr.x) * 0.03;
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.rotate(sway);
      // trunk
      ctx.strokeStyle = '#120e18';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.quadraticCurveTo(4, -20, -2, -48);
      ctx.stroke();
      // gnarled branches
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(1, -18);
      ctx.quadraticCurveTo(18, -34, 26, -52);
      ctx.moveTo(-1, -30);
      ctx.quadraticCurveTo(-20, -44, -28, -62);
      ctx.moveTo(0, -40);
      ctx.quadraticCurveTo(10, -58, 6, -74);
      ctx.stroke();
      // rim light
      ctx.strokeStyle = 'rgba(140, 155, 205, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3, 12);
      ctx.quadraticCurveTo(0, -20, -4, -46);
      ctx.stroke();
      ctx.restore();
    }
  },

  drawMoonlight(ctx, w, t) {
    // pooling moon glow across the ground
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mx = w.mapW * 0.72;
    const g = ctx.createRadialGradient(mx, SKY_ROWS * TILE, 60, mx, SKY_ROWS * TILE, 700);
    g.addColorStop(0, 'rgba(150, 165, 215, 0.10)');
    g.addColorStop(1, 'rgba(150, 165, 215, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, SKY_ROWS * TILE, w.mapW, w.mapH - SKY_ROWS * TILE);
    // a few wandering wisps of light
    for (let i = 0; i < 5; i++) {
      const wx = (hash2(i, 3) * w.mapW + t * (6 + i * 3)) % w.mapW;
      const wy = SKY_ROWS * TILE + 60 + hash2(i, 7) * (w.mapH - SKY_ROWS * TILE - 120) + Math.sin(t * 0.6 + i) * 22;
      const wg = ctx.createRadialGradient(wx, wy, 2, wx, wy, 46);
      wg.addColorStop(0, `rgba(170, 190, 235, ${0.05 + 0.03 * Math.sin(t + i * 2)})`);
      wg.addColorStop(1, 'rgba(170, 190, 235, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx, wy, 46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  drawArchway(ctx, w, t) {
    const d = w.door;
    const x = d.x;
    const y = SKY_ROWS * TILE;
    // crypt door frame punched into the fence
    ctx.fillStyle = '#0a0d1c';
    ctx.fillRect(x - 74, y - 6, 148, TILE + 10);
    const g = ctx.createLinearGradient(x, y - 6, x, y + TILE + 4);
    g.addColorStop(0, `rgba(255, 200, 110, ${0.16 * flicker(t, 4)})`);
    g.addColorStop(1, 'rgba(255, 180, 90, 0.02)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 74, y - 6, 148, TILE + 10);
    // stone frame
    ctx.strokeStyle = '#3a3450';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(x - 66, y + TILE);
    ctx.lineTo(x - 66, y - 4);
    ctx.quadraticCurveTo(x, y - 40, x + 66, y - 4);
    ctx.lineTo(x + 66, y + TILE);
    ctx.stroke();
    // candle lanterns either side
    for (const lx of [x - 78, x + 78]) {
      const f = flicker(t, lx);
      ctx.fillStyle = '#3a2d20';
      ctx.fillRect(lx - 3, y + 4, 6, 18);
      ctx.fillStyle = `rgba(255, 190, 100, ${0.7 * f})`;
      ctx.beginPath();
      ctx.ellipse(lx, y + 2, 3, 5.5 * f, 0, 0, Math.PI * 2);
      ctx.fill();
      const lg = ctx.createRadialGradient(lx, y + 2, 1, lx, y + 2, 34 * f);
      lg.addColorStop(0, `rgba(255, 170, 80, ${0.3 * f})`);
      lg.addColorStop(1, 'rgba(255, 170, 80, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, y + 2, 34 * f, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  drawMist(ctx, w, t) {
    // ground fog: broad slow bands, denser near the fence
    for (let i = 0; i < 8; i++) {
      const fy = SKY_ROWS * TILE + 40 + ((i * 137) % (w.mapH - SKY_ROWS * TILE - 80));
      const fx = ((t * (14 + i * 5) + i * 311) % (w.mapW + 700)) - 350;
      const g = ctx.createLinearGradient(fx - 320, fy, fx + 320, fy);
      g.addColorStop(0, 'rgba(130, 145, 180, 0)');
      g.addColorStop(0.5, `rgba(130, 145, 180, ${0.10 + 0.03 * Math.sin(t * 0.5 + i * 1.7)})`);
      g.addColorStop(1, 'rgba(130, 145, 180, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx, fy + Math.sin(t * 0.4 + i) * 8, 340, 30 + (i % 3) * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  drawHint(ctx, game) {
    if (!this.interactHintActive) return;
    const w = game.world;
    const d = w.door;
    const bob = Math.sin(game.time * 4) * 3;
    ctx.save();
    ctx.font = '700 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = 'E — BACK TO THE CRYPT';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(12, 10, 20, 0.8)';
    ctx.fillRect(d.x - tw / 2 - 10, d.y - 60 + bob - 12, tw + 20, 24);
    ctx.strokeStyle = 'rgba(154, 122, 255, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(d.x - tw / 2 - 10, d.y - 60 + bob - 12, tw + 20, 24);
    ctx.fillStyle = '#e6defa';
    ctx.fillText(label, d.x, d.y - 60 + bob);
    ctx.restore();
  },
};

function rrTomb(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x + w * 0.25, y);
  ctx.arcTo(x + w, y, x + w, y + h * 0.45, w * 0.37);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h * 0.45);
  ctx.arcTo(x, y, x + w * 0.25, y, w * 0.37);
  ctx.closePath();
}

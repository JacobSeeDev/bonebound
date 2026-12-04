// Home Crypt: the hub. Altar (raise hounds), Inventory pedestal, LAST RAID
// plaque, graveyard gate (now open). Walkable tilemap, candle/moonlight
// atmosphere, camera follow, and the hound pack at your heels.

import { createCamera, setMapBounds, snapTo, follow } from '../render/camera.js';
import { createPlayer, updatePlayer, drawPlayer } from '../entities/player.js';
import { createHound } from '../entities/hound.js';
import {
  findMarkers,
  stripMarkers,
  nearestPoint,
  withinRadius,
} from '../rules/movement.js';
import {
  canRaiseHound,
  raiseHound,
  HOUND_RAISE_COST,
  MAX_HOUNDS,
  bankedCount,
} from '../rules/stock.js';
import { bagEntries, bagValue, itemInfo } from '../rules/loot.js';
import { recapLine, itemNames } from '../rules/recap.js';
import { hash2, flicker, glowCircle, vignette, glowText } from '../render/draw.js';
import { spawnSquad, updateSquad, drawSquad, drawHud } from './common.js';

const TILE = 48;

// A: Altar, R: Recap plaque, I: Inventory, G: graveyard Gate,
// H: Hollowmere raid gate, S: spawn.
const RAW_MAP = [
  '##########################',
  '#........................#',
  '#..R....A...........I....#',
  '#........................#',
  '#...##...........##......#',
  '#...##...........##......#',
  '#........................#',
  '#.........S..............#',
  '#........####............#',
  '#........#..#............#',
  '#........#..#............#',
  '#...##...........##......#',
  '#...##...........##......#',
  '#..H.....................#',
  '#...........G............#',
  '##########################',
];

// Marker copy for the panels (I: vault, R: recap — both rendered in-world).
const MARKER_INFO = {
  R: { title: 'LAST RAID' },
  I: { title: 'INVENTORY' },
  H: { title: 'HOLLOWMERE GATE' },
};

function parseMap() {
  const markers = findMarkers(RAW_MAP, ['A', 'R', 'I', 'G', 'H', 'S'], TILE);
  const walk = stripMarkers(RAW_MAP);
  return { markers, walk };
}

function markerPos(markers, char) {
  return markers.find((m) => m.char === char);
}

export const cryptScene = {
  id: 'crypt',
  interactHintActive: false,

  enter(game, params = {}) {
    const { markers, walk } = parseMap();
    const spawn = params.spawnAt === 'gate'
      ? markerPos(markers, 'G')
      : params.spawnAt === 'raidgate'
        ? markerPos(markers, 'H')
        : markerPos(markers, 'S');
    const mapW = walk[0].length * TILE;
    const mapH = walk.length * TILE;
    const cam = createCamera(game.viewW, game.viewH);
    setMapBounds(cam, mapW, mapH);

    let px = spawn.x;
    let py = spawn.y;
    if (params.spawnAt === 'gate') py -= TILE; // step out above the gate
    if (params.spawnAt === 'raidgate') px += TILE; // step right of the gate
    const player = createPlayer(px, py);

    game.world = {
      zone: 'crypt',
      walk,
      markers,
      tileSize: TILE,
      interactMarkers: markers.filter((m) => m.char !== 'S'),
      player,
      cam,
      mapW,
      mapH,
      hounds: [],
      motes: [], // dust in the moonbeam
    };
    for (let i = 0; i < 26; i++) {
      game.world.motes.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.6 + Math.random() * 1.6,
        sp: 0.01 + Math.random() * 0.03,
      });
    }
    snapTo(cam, px, py);
    spawnSquad(game, player);
    if (params.spawnAt === 'gate') {
      game.addToast('Back in the crypt. The gate settles shut behind you.', 2.6);
    }
    if (params.spawnAt === 'raidgate') {
      const from = game.stock.recap;
      if (from && from.outcome === 'died') {
        game.addToast('You wake on the cold slab. The crypt kept your hound; not your bones.', 3.4);
      } else if (from && from.outcome === 'extracted') {
        game.addToast('Home with the haul. Check the vault and the LAST RAID plaque.', 3.2);
      }
    }
  },

  update(dt, game) {
    const w = game.world;
    updatePlayer(w.player, dt, game.input.axis(), w.walk, TILE);
    updateSquad(game, dt);

    const near = nearestPoint(w.player.x, w.player.y, w.interactMarkers, 70);
    this.interactHintActive = !!near;
    this.nearMarker = near;

    if (near && game.input.consumeInteract()) {
      this.interact(game, near);
      if (game.sceneId !== 'crypt') return; // transitioned away
    }

    follow(w.cam, w.player.x, w.player.y, dt);
  },

  /** Real interactions: Altar raises hounds, Gate opens the graveyard,
   *  H is the raid gate, I/R report vault + recap. */
  interact(game, near) {
    if (near.char === 'A') {
      const gate = canRaiseHound(game.stock);
      if (gate.squadFull) {
        game.addToast(`The pack is full — ${MAX_HOUNDS} hounds walk beside you already.`, 3);
        return;
      }
      if (!gate.ok) {
        game.addToast(`Not enough bones — the Altar wants ${HOUND_RAISE_COST}, you carry ${game.stock.bones}. Need ${gate.shortfall} more.`, 3.4);
        return;
      }
      const res = raiseHound(game.stock, game.time);
      const w = game.world;
      const hound = createHound(res.hound.id, near.x, near.y + 40);
      hound.facing = 'down';
      w.hounds.push(hound);
      game.addToast(`The Grave Hound ${res.hound.id} rises from the bones. It will follow you.`, 3.4);
      return;
    }
    if (near.char === 'G') {
      game.addToast('You push open the gate and step into the graveyard...');
      game.setScene('graveyard', { from: 'crypt' });
      return;
    }
    if (near.char === 'H') {
      game.addToast('The hellgate drinks the light. Hollowmere waits beyond...', 3);
      game.setScene('raid', {});
      return;
    }
    if (near.char === 'I') {
      const n = bankedCount(game.stock);
      if (n === 0) {
        game.addToast('The vault is empty. Extract loot from Hollowmere to fill it.', 3.2);
      } else {
        const entries = bagEntries(game.stock.banked);
        game.addToast(`Vault: ${itemNamesFromEntries(entries)} (worth ${bagValue(game.stock.banked)}).`, 3.6);
      }
      return;
    }
    if (near.char === 'R') {
      const recap = game.stock.recap;
      if (!recap) {
        game.addToast('No raid yet. Your legend begins at the hellgate.', 3.2);
      } else {
        game.addToast(`LAST RAID — ${recapLine(recap)}`, 3.6);
      }
      return;
    }
  },

  render(ctx, game) {
    const w = game.world;
    const t = game.time;
    const cam = w.cam;

    ctx.fillStyle = '#07060c';
    ctx.fillRect(0, 0, game.viewW, game.viewH);
    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    this.drawFloor(ctx, w, t);
    this.drawWalls(ctx, w);
    this.drawMoonbeam(ctx, w, t);
    this.drawSetPieces(ctx, w, t);
    this.drawPanels(ctx, game);
    drawSquad(ctx, game, t);
    drawPlayer(ctx, w.player, t);
    this.drawInteractionHint(ctx, game);

    ctx.restore();

    vignette(ctx, game.viewW, game.viewH, 0.5);
    drawHud(ctx, game, 'THE HOME CRYPT');
  },

  // ---- rendering pieces ----

  drawFloor(ctx, w, t) {
    for (let ty = 0; ty < w.walk.length; ty++) {
      for (let tx = 0; tx < w.walk[ty].length; tx++) {
        if (w.walk[ty][tx] === '#') continue;
        const n = hash2(tx, ty);
        const base = 18 + n * 10; // stone shade variance
        ctx.fillStyle = `rgb(${base + 4}, ${base}, ${base + 12})`;
        ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        // slab seams
        ctx.strokeStyle = 'rgba(8, 6, 14, 0.8)';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
        // occasional crack
        if (n > 0.86) {
          ctx.strokeStyle = 'rgba(10, 8, 18, 0.9)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          const cx0 = tx * TILE + 8 + n * 20;
          ctx.moveTo(cx0, ty * TILE + 6);
          ctx.lineTo(cx0 + 6, ty * TILE + 20);
          ctx.lineTo(cx0 - 5, ty * TILE + 34);
          ctx.stroke();
        }
        // mossy flecks
        if (hash2(tx * 3, ty * 7) > 0.9) {
          ctx.fillStyle = 'rgba(52, 74, 48, 0.35)';
          ctx.beginPath();
          ctx.arc(tx * TILE + 12 + n * 22, ty * TILE + 30, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  },

  drawWalls(ctx, w) {
    for (let ty = 0; ty < w.walk.length; ty++) {
      for (let tx = 0; tx < w.walk[ty].length; tx++) {
        if (w.walk[ty][tx] !== '#') continue;
        const x = tx * TILE;
        const y = ty * TILE;
        const n = hash2(tx + 100, ty);
        ctx.fillStyle = `rgb(${30 + n * 8}, ${24 + n * 6}, ${44 + n * 10})`;
        ctx.fillRect(x, y, TILE, TILE);
        // brick pattern
        ctx.strokeStyle = 'rgba(10, 8, 18, 0.9)';
        ctx.lineWidth = 2;
        for (let by = 0; by < 2; by++) {
          ctx.beginPath();
          ctx.moveTo(x, y + by * 24 + 24);
          ctx.lineTo(x + TILE, y + by * 24 + 24);
          ctx.stroke();
        }
        const off = (ty % 2) * 24;
        for (let bx = 0; bx < 2; bx++) {
          const bx0 = x + ((bx * 24 + off) % TILE);
          if (bx0 > x && bx0 < x + TILE) {
            ctx.beginPath();
            ctx.moveTo(bx0, y);
            ctx.lineTo(bx0, y + TILE);
            ctx.stroke();
          }
        }
        // front face: if the tile below is floor, draw a lighter lip
        const below = w.walk[ty + 1] && w.walk[ty + 1][tx];
        if (below && below !== '#') {
          ctx.fillStyle = 'rgba(96, 84, 128, 0.5)';
          ctx.fillRect(x, y + TILE - 7, TILE, 7);
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(x, y + TILE, TILE, 5);
        }
      }
    }
  },

  drawMoonbeam(ctx, w, t) {
    // A grate in the ceiling lets moonlight in near the spawn.
    const beam = w.markers.find((m) => m.char === 'S');
    const bx = beam.x;
    const by = beam.y;
    const g = ctx.createLinearGradient(bx, by - 190, bx, by + 120);
    g.addColorStop(0, 'rgba(190, 205, 240, 0.16)');
    g.addColorStop(1, 'rgba(190, 205, 240, 0.02)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - 26, by - 190);
    ctx.lineTo(bx + 26, by - 190);
    ctx.lineTo(bx + 78, by + 120);
    ctx.lineTo(bx - 78, by + 120);
    ctx.closePath();
    ctx.fill();
    // dust motes drifting in the beam
    for (const m of w.motes) {
      const my = ((m.y + t * m.sp) % 1);
      const mx = bx + (m.x - 0.5) * 120 * (0.3 + my * 0.7);
      ctx.fillStyle = `rgba(210, 220, 250, ${0.25 + 0.2 * m.x})`;
      ctx.beginPath();
      ctx.arc(mx, by - 150 + my * 260, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  drawSetPieces(ctx, w, t) {
    for (const m of w.markers) {
      switch (m.char) {
        case 'A': this.drawAltar(ctx, m, t); break;
        case 'I': this.drawInventory(ctx, m, t); break;
        case 'R': this.drawRecapPlaque(ctx, m, t); break;
        case 'G': this.drawGate(ctx, m, t); break;
        case 'H': this.drawRaidGate(ctx, m, t); break;
        case 'S': this.drawSpawnGrate(ctx, m, t); break;
      }
    }
  },

  /** The hellgate to Hollowmere: a hungry dark arch, embers rising. */
  drawRaidGate(ctx, m, t) {
    const { x, y } = m;
    ctx.save();
    // arch frame
    ctx.fillStyle = '#0a0710';
    ctx.beginPath();
    ctx.moveTo(x - 34, y + 26);
    ctx.lineTo(x - 34, y - 18);
    ctx.quadraticCurveTo(x, y - 52, x + 34, y - 18);
    ctx.lineTo(x + 34, y + 26);
    ctx.closePath();
    ctx.fill();
    // swirling dark
    const g = ctx.createRadialGradient(x, y - 4, 3, x, y - 4, 40);
    g.addColorStop(0, `rgba(120, 40, 70, ${0.5 + 0.15 * Math.sin(t * 1.8)})`);
    g.addColorStop(1, 'rgba(10, 4, 10, 0.95)');
    ctx.fillStyle = g;
    ctx.fill();
    // frame stones
    ctx.strokeStyle = '#3a2a30';
    ctx.lineWidth = 6;
    ctx.stroke();
    // ember sparks drifting up
    for (let i = 0; i < 6; i++) {
      const ph = (t * 0.5 + i / 6) % 1;
      const ex = x + Math.sin(i * 2.4 + t) * 14;
      const ey = y + 18 - ph * 44;
      ctx.fillStyle = `rgba(255, ${110 + i * 12}, 60, ${0.7 * (1 - ph)})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    this.label(ctx, x, y - 64, 'HOLLOWMERE');
  },

  drawAltar(ctx, m, t) {
    const { x, y } = m;
    // stone slab on stepped base
    ctx.fillStyle = '#241d38';
    ctx.fillRect(x - 40, y + 6, 80, 16);
    ctx.fillStyle = '#2d2444';
    ctx.fillRect(x - 30, y - 8, 60, 14);
    ctx.fillStyle = '#3a2f56';
    ctx.fillRect(x - 22, y - 20, 44, 12);
    // skull
    ctx.fillStyle = '#cfc6a8';
    ctx.beginPath();
    ctx.ellipse(x, y - 30, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241d38';
    ctx.fillRect(x - 5, y - 34, 4, 5);
    ctx.fillRect(x + 1, y - 34, 4, 5);
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 20);
    ctx.lineTo(x - 3, y - 14);
    ctx.lineTo(x - 1, y - 20);
    ctx.moveTo(x + 1, y - 20);
    ctx.lineTo(x + 3, y - 14);
    ctx.lineTo(x + 5, y - 20);
    ctx.stroke();
    // candles
    for (const [cx, cseed] of [[x - 26, 1], [x + 26, 2], [x - 40, 3]]) {
      const f = flicker(t, cseed);
      ctx.fillStyle = '#d8cfa8';
      ctx.fillRect(cx - 2, y - 14, 4, 10);
      glowCircle(ctx, cx, y - 18, 26 * f, 'rgba(255, 170, 80, ALPHA)', 0.5);
      ctx.fillStyle = `rgba(255, 200, 110, ${f})`;
      ctx.beginPath();
      ctx.ellipse(cx, y - 18, 2, 4.5 * f, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // faint necrotic rune glow under the slab
    glowCircle(ctx, x, y + 4, 60, 'rgba(110, 255, 180, ALPHA)', 0.08 * (0.6 + 0.4 * Math.sin(t * 1.7)));
    // label
    this.label(ctx, x, y - 62, 'ALTAR');
  },

  drawInventory(ctx, m, t) {
    const { x, y } = m;
    // an iron-strapped reliquary chest
    ctx.fillStyle = '#2a2038';
    ctx.fillRect(x - 24, y - 12, 48, 26);
    ctx.fillStyle = '#38294c';
    ctx.beginPath();
    ctx.moveTo(x - 24, y - 12);
    ctx.quadraticCurveTo(x, y - 30, x + 24, y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b5a36';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 12);
    ctx.lineTo(x - 12, y + 14);
    ctx.moveTo(x + 12, y - 12);
    ctx.lineTo(x + 12, y + 14);
    ctx.stroke();
    ctx.fillStyle = '#8f7442';
    ctx.fillRect(x - 4, y - 8, 8, 10);
    // soft gold shimmer
    glowCircle(ctx, x, y - 4, 34 * flicker(t, 5), 'rgba(255, 210, 110, ALPHA)', 0.16);
    this.label(ctx, x, y - 48, 'INVENTORY');
  },

  drawRecapPlaque(ctx, m, t) {
    const { x, y } = m;
    // stone stele with a blank slate
    ctx.fillStyle = '#262040';
    ctx.fillRect(x - 18, y - 46, 36, 64);
    ctx.fillStyle = '#312a4e';
    ctx.fillRect(x - 22, y - 52, 44, 10);
    ctx.fillStyle = '#151024';
    ctx.fillRect(x - 12, y - 38, 24, 44);
    ctx.strokeStyle = 'rgba(122, 108, 180, 0.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 32 + i * 9);
      ctx.lineTo(x + 8 - i * 2, y - 32 + i * 9);
      ctx.stroke();
    }
    glowCircle(ctx, x, y - 16, 40 * flicker(t, 9), 'rgba(140, 150, 220, ALPHA)', 0.1);
    this.label(ctx, x, y - 66, 'LAST RAID');
  },

  drawGate(ctx, m, t) {
    const { x, y } = m;
    // arched doorway to the graveyard, cold light beyond
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 44, y + 24);
    ctx.lineTo(x - 44, y - 26);
    ctx.arcTo(x - 44, y - 44, x, y - 44, 44);
    ctx.arcTo(x + 44, y - 44, x + 44, y - 26, 44);
    ctx.lineTo(x + 44, y + 24);
    ctx.closePath();
    ctx.fillStyle = '#0c1420';
    ctx.fill();
    // graveyard glow beyond
    const g = ctx.createLinearGradient(x, y - 44, x, y + 24);
    g.addColorStop(0, `rgba(120, 160, 210, ${0.35 + 0.1 * Math.sin(t * 1.3)})`);
    g.addColorStop(1, 'rgba(60, 90, 120, 0.12)');
    ctx.fillStyle = g;
    ctx.fill();
    // iron bars
    ctx.strokeStyle = '#1a1626';
    ctx.lineWidth = 4;
    for (let bx = -32; bx <= 32; bx += 16) {
      ctx.beginPath();
      ctx.moveTo(x + bx, y + 24);
      ctx.lineTo(x + bx, y - 40 + Math.abs(bx) * 0.1);
      ctx.stroke();
    }
    // steps
    ctx.fillStyle = '#2c2544';
    ctx.fillRect(x - 52, y + 24, 104, 8);
    ctx.fillStyle = '#231d38';
    ctx.fillRect(x - 58, y + 32, 116, 8);
    ctx.restore();
    this.label(ctx, x, y - 66, 'GRAVEYARD GATE');
  },

  drawSpawnGrate(ctx, m, t) {
    const { x, y } = m;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glowCircle(ctx, x, y - 60, 80, 'rgba(180, 195, 235, ALPHA)', 0.1 + 0.03 * Math.sin(t * 0.8));
    ctx.restore();
  },

  /**
   * In-world panels: the Inventory vault list and the LAST RAID plaque
   * reveal their contents when the player stands near.
   */
  drawPanels(ctx, game) {
    const w = game.world;
    const p = w.player;
    for (const m of w.markers) {
      if (m.char === 'I' && withinRadius(p.x, p.y, m.x, m.y, 190)) {
        this.drawInventoryPanel(ctx, game, m);
      }
      if (m.char === 'R' && withinRadius(p.x, p.y, m.x, m.y, 190)) {
        this.drawRecapPanel(ctx, game, m);
      }
    }
  },

  drawInventoryPanel(ctx, game, m) {
    const entries = bagEntries(game.stock.banked);
    const lines = entries.map((e) => `${e.count} × ${e.name}`);
    const total = bankedCount(game.stock);
    const rows = Math.max(2, lines.length + 2);
    const px = m.x + 60;
    const py = m.y - 60;
    const wid = 210;
    const hei = 22 + rows * 20;
    panelBox(ctx, px, py, wid, hei, 'rgba(217, 164, 65, 0.5)');
    ctx.save();
    ctx.font = '700 15px Georgia, serif';
    ctx.fillStyle = '#ffd98a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`VAULT — ${total} item${total === 1 ? '' : 's'}`, px + 14, py + 16);
    ctx.font = '600 14px Georgia, serif';
    if (total === 0) {
      ctx.fillStyle = 'rgba(180, 170, 150, 0.8)';
      ctx.fillText('empty — raid Hollowmere', px + 14, py + 40);
    } else {
      lines.forEach((l, i) => {
        ctx.fillStyle = '#e8dcc0';
        ctx.fillText(l, px + 14, py + 40 + i * 20);
      });
      ctx.fillStyle = 'rgba(217, 164, 65, 0.9)';
      ctx.fillText(`worth ${bagValue(game.stock.banked)} in all`, px + 14, py + 40 + lines.length * 20);
    }
    ctx.restore();
  },

  drawRecapPanel(ctx, game, m) {
    const recap = game.stock.recap;
    const px = m.x - 60 - 220;
    const py = m.y - 60;
    const lines = [];
    if (recap) {
      lines.push(recap.outcome === 'extracted' ? 'outcome: EXTRACTED' : 'outcome: DIED IN HOLLOWMERE');
      lines.push(`kills: ${recap.kills}   deaths: ${recap.deaths}`);
      if (recap.itemCount > 0) {
        lines.push(`haul: ${itemNames(recap)} (worth ${recap.value})`);
        lines.push(recap.extracted ? 'banked in the vault' : 'lost to the dark');
      } else {
        lines.push('haul: nothing');
      }
      if (recap.bonesLost > 0) lines.push(`bones lost: ${recap.bonesLost}`);
    } else {
      lines.push('no raids yet');
      lines.push('the hellgate waits west');
    }
    const rows = lines.length + 1;
    const wid = 230;
    const hei = 22 + rows * 20;
    panelBox(ctx, px, py, wid, hei, 'rgba(140, 150, 220, 0.5)');
    ctx.save();
    ctx.font = '700 15px Georgia, serif';
    ctx.fillStyle = '#c4d2f5';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LAST RAID', px + 14, py + 16);
    ctx.font = '600 13.5px Georgia, serif';
    lines.forEach((l, i) => {
      ctx.fillStyle = i === 0 && recap
        ? (recap.extracted ? '#b8e6a0' : '#e08a7a')
        : '#d5d0e8';
      ctx.fillText(l, px + 14, py + 42 + i * 20);
    });
    ctx.restore();
  },

  label(ctx, x, y, text) {
    ctx.save();
    ctx.font = '700 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = 'rgba(196, 186, 220, 0.85)';
    ctx.fillText(text, x, y);
    ctx.restore();
  },

  markerTitle(char, game) {
    if (char === 'A') {
      const gate = canRaiseHound(game.stock);
      if (gate.squadFull) return 'ALTAR (PACK FULL)';
      return `ALTAR (raise: ${HOUND_RAISE_COST} bones)`;
    }
    if (char === 'G') return 'GRAVEYARD GATE';
    if (char === 'H') return 'HOLLOWMERE (raid!)';
    return MARKER_INFO[char] ? MARKER_INFO[char].title : '???';
  },

  drawInteractionHint(ctx, game) {
    const near = this.nearMarker;
    if (!near) return;
    const title = this.markerTitle(near.char, game);
    const { x, y } = near;
    ctx.save();
    const bob = Math.sin(game.time * 4) * 3;
    ctx.font = '700 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = `E — ${title}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(12, 10, 20, 0.8)';
    ctx.fillRect(x - tw / 2 - 10, y - 96 + bob - 12, tw + 20, 24);
    ctx.strokeStyle = 'rgba(154, 122, 255, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - tw / 2 - 10, y - 96 + bob - 12, tw + 20, 24);
    ctx.fillStyle = '#e6defa';
    ctx.fillText(label, x, y - 96 + bob);
    ctx.restore();
  },
};

function itemNamesFromEntries(entries) {
  return entries.map((e) => `${e.count} ${e.name}`).join(', ');
}

function panelBox(ctx, x, y, w, h, border) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 18, 0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

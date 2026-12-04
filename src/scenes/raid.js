// Hollowmere: the raid zone. Night streets, 3 enemy archetypes with
// windup telegraphs, hold-Attack combat, tap-to-focus hound command,
// ground loot, and the extraction portal. All outcomes resolve through
// src/rules (combat, loot, recap, stock).

import { createCamera, setMapBounds, snapTo, follow, screenToWorld } from '../render/camera.js';
import { createPlayer, updatePlayer, drawPlayer } from '../entities/player.js';
import { createHound, updateHoundCombat, drawHound, followPoint, steerTo } from '../entities/hound.js';
import {
  createEnemy,
  updateEnemy,
  separateEnemies,
  drawEnemy,
  drawTelegraph,
} from '../entities/enemy.js';
import { createDrop, updateDrop, drawDrop } from '../entities/pickup.js';
import { createParticles, spawn, spawnSwirl, updateParticles, drawParticles } from '../render/particles.js';
import { findMarkers, stripMarkers, withinRadius, tryMove } from '../rules/movement.js';
import { mulberry32, mixSeed } from '../rules/rng.js';
import {
  STRIKE,
  readyToStrike,
  tryHit,
  playerStrikeSpec,
} from '../rules/combat.js';
import { rollDrops, bagEntries, bagCount, itemInfo } from '../rules/loot.js';
import {
  createRun,
  recordKill,
  recordDeath,
  addLoot,
  finishRun,
  assembleRecap,
} from '../rules/recap.js';
import { bankRun, loseCarried } from '../rules/stock.js';
import { setCommand, clearTarget } from '../rules/minion.js';
import { hash2, flicker, vignette } from '../render/draw.js';
import { drawHud } from './common.js';

const TILE = 48;

// Hand-authored town. '#' buildings/walls, '.' street, S spawn, P portal.
const RAW_MAP = [
  '########################################',
  '#......####......######......####......#',
  '#......####......######......####..P...#',
  '#......####......######......####......#',
  '#......................................#',
  '#..####......########......####........#',
  '#..####......########......####........#',
  '#..####......########......####........#',
  '#......................................#',
  '#......######....####....######........#',
  '#......######....####....######........#',
  '#......######....####....######........#',
  '#...................##.................#',
  '#..####......##########......####......#',
  '#..####......##########......####......#',
  '#..####......##########......####......#',
  '#......................................#',
  '#......####......######......####......#',
  '#......####......######......####......#',
  '#......####......######......####......#',
  '#......................................#',
  '#......................................#',
  '#....####..............................#',
  '#....####..............................#',
  '#....####...............S..............#',
  '########################################',
];

// Enemy layout: 4 villagers, 2 watchmen, Big Tobias by the portal.
const ENEMY_SPOTS = [
  { arch: 'villager', tx: 22, ty: 10 },
  { arch: 'villager', tx: 25, ty: 18 },
  { arch: 'villager', tx: 10, ty: 8 },
  { arch: 'villager', tx: 26, ty: 21 },
  { arch: 'watchman', tx: 8, ty: 16 },
  { arch: 'watchman', tx: 26, ty: 13 },
  { arch: 'tobias', tx: 33, ty: 4 },
];

const LOOT_GRAB_RADIUS = 24;
const PORTAL_USE_RADIUS = 64;

function parseMap() {
  const markers = findMarkers(RAW_MAP, ['S', 'P'], TILE);
  const walk = stripMarkers(RAW_MAP);
  return { markers, walk };
}

export const raidScene = {
  id: 'raid',
  interactHintActive: false,

  enter(game, params = {}) {
    const { markers, walk } = parseMap();
    const spawnM = markers.find((m) => m.char === 'S');
    const portalM = markers.find((m) => m.char === 'P');
    const mapW = walk[0].length * TILE;
    const mapH = walk.length * TILE;
    const cam = createCamera(game.viewW, game.viewH);
    setMapBounds(cam, mapW, mapH);

    const player = createPlayer(spawnM.x, spawnM.y);
    const seed = mixSeed(Math.floor(game.session.entries * 7919 + 13), 0xfeed);
    const enemies = ENEMY_SPOTS.map((s) =>
      createEnemy(s.arch, s.tx * TILE + TILE / 2, s.ty * TILE + TILE / 2));
    const hounds = game.stock.squad.map((meta, i) =>
      createHound(meta.id, spawnM.x - 30 - i * 24, spawnM.y + 20));

    // fresh run
    const run = createRun('hollowmere');
    run.bonesAtStart = game.stock.bones;
    game.run = run;

    game.world = {
      zone: 'raid',
      walk,
      markers,
      portal: portalM,
      tileSize: TILE,
      mapW,
      mapH,
      player,
      cam,
      hounds,
      enemies,
      drops: [],
      particles: createParticles(),
      effects: [],        // swipe arcs (visuals)
      combatEvents: [],   // transient per-frame combat events
      focusId: null,
      endT: null,         // death / extraction cinematic timer
      ending: null,       // 'died' | 'extracted'
      lootRng: mulberry32(seed),
      lastAim: 0,
    };
    snapTo(cam, player.x, player.y);
    game.addToast('Hollowmere sleeps. Loot it. Then reach the portal to bank.', 4);
    if (game.stock.squad.length === 0) {
      game.addToast('You came alone. The Altar would lend you a hound...', 3.4);
    }
  },

  update(dt, game) {
    const w = game.world;
    const now = game.time;
    const run = game.run;

    // --- end-of-raid cinematics ---
    if (w.ending) {
      updateParticles(w.particles, dt);
      w.effects.forEach((e) => (e.age += dt));
      w.effects = w.effects.filter((e) => e.age < e.dur);
      w.endT -= dt;
      if (w.endT <= 0) {
        game.setScene('crypt', { spawnAt: 'raidgate' });
      }
      return;
    }

    const p = w.player;

    // --- aim (mouse on desktop, movement dir on touch) ---
    const FACING_ANGLE = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };
    const touchAim = game.input.touchAim();
    if (touchAim) {
      p.aimAngle = Math.atan2(touchAim.y, touchAim.x);
    } else if (!game.input.isTouch()) {
      const m = game.input.mousePos();
      const world = screenToWorld(w.cam, m.x, m.y);
      p.aimAngle = Math.atan2(world.y - p.y, world.x - p.x);
    } else if (FACING_ANGLE[p.facing] != null) {
      p.aimAngle = FACING_ANGLE[p.facing];
    }

    // --- movement ---
    updatePlayer(p, dt, game.input.axis(), w.walk, TILE);

    // knockback decay
    if (p.kx || p.ky) {
      const moved = tryMove(p, p.kx * dt, p.ky * dt, w.walk, TILE);
      p.x = moved.x; p.y = moved.y;
      p.kx *= Math.pow(0.02, dt);
      p.ky *= Math.pow(0.02, dt);
      if (Math.abs(p.kx) < 4 && Math.abs(p.ky) < 4) { p.kx = 0; p.ky = 0; }
    }
    if (p.flash > 0) p.flash -= dt;

    // --- hold-Attack: swing every 0.4s in the aim direction ---
    if (game.input.attackDown() && readyToStrike(p, now)) {
      p.nextStrikeAt = now + STRIKE.playerInterval;
      p.strikeAngle = p.aimAngle;
      const spec = playerStrikeSpec();
      w.effects.push({ type: 'swipe', x: p.x, y: p.y, angle: p.aimAngle, age: 0, dur: 0.18 });
      let hits = 0;
      for (const e of w.enemies) {
        if (e.dead || e.hp <= 0) continue;
        const res = tryHit(p, e, spec, now);
        if (res.hit) {
          hits += 1;
          e.kx = res.knockback.x;
          e.ky = res.knockback.y;
          spawn(w.particles, e.x, e.y - 6, {
            count: 7, color: '#ffd9a0', speed: 130, life: 0.35, size: 2.2, dir: res.angle, spread: 2.2,
          });
        }
      }
      if (hits > 0) {
        // tiny hitstop feel: a short, brighter flash frame
        w.effects.push({ type: 'hitflash', age: 0, dur: 0.08 });
      }
    }

    // --- tap/click to focus the hound ---
    const tap = game.input.consumeTap();
    if (tap && w.hounds.length > 0) {
      const world = screenToWorld(w.cam, tap.x, tap.y);
      let hitEnemy = null;
      let bestD = 34 * 34;
      for (const e of w.enemies) {
        if (e.dead || e.hp <= 0) continue;
        const d = (e.x - world.x) ** 2 + (e.y - world.y) ** 2;
        if (d < bestD) { bestD = d; hitEnemy = e; }
      }
      const hound = w.hounds[0];
      if (hitEnemy) {
        setCommand(hound.command, 'attackTarget', hitEnemy.id);
        w.focusId = hitEnemy.id;
        spawn(w.particles, hitEnemy.x, hitEnemy.y - 10, {
          count: 6, color: '#8ef0b0', speed: 60, life: 0.5, size: 2,
        });
      } else {
        clearTarget(hound.command);
        w.focusId = null;
      }
    }

    // --- hounds ---
    const focused = w.enemies.find((e) => e.id === w.focusId && !e.dead && e.hp > 0) || null;
    w.hounds.forEach((h, i) => {
      if (i === 0) {
        updateHoundCombat(h, {
          now, dt, leader: p, target: focused, map: w.walk, tileSize: TILE, events: w.combatEvents,
        });
      } else {
        const fp = followPoint(p, i);
        steerTo(h, fp.x, fp.y, dt, w.walk, TILE);
      }
      if (h.flash > 0) h.flash -= dt;
    });

    // --- enemies ---
    const targets = [];
    if (p.hp > 0) { p.isPlayer = true; targets.push(p); }
    for (const h of w.hounds) {
      if (h.hp > 0) { h.isHound = true; targets.push(h); }
    }
    for (const e of w.enemies) {
      updateEnemy(e, { now, dt, targets, map: w.walk, tileSize: TILE, events: w.combatEvents });
    }
    separateEnemies(w.enemies, dt);

    // process the frame's combat events (strikes that landed)
    this.processEvents(game);
    w.combatEvents.length = 0;
    w.effects.forEach((e) => (e.age += dt));
    w.effects = w.effects.filter((e) => e.age < e.dur);

    // --- enemy deaths + loot drops ---
    for (const e of w.enemies) {
      if (!e.dead && e.hp <= 0) {
        e.dead = true;
        e.deathT = 0;
        recordKill(run);
        const ids = rollDrops(e.arch.tier, w.lootRng);
        ids.forEach((id, k) => {
          const ang = (k / Math.max(1, ids.length)) * Math.PI * 2;
          w.drops.push(createDrop(
            e.x + Math.cos(ang) * 14,
            e.y + Math.sin(ang) * 10,
            id
          ));
        });
        spawn(w.particles, e.x, e.y - 8, {
          count: 16, color: '#c9b8d8', speed: 150, life: 0.6, size: 2.6,
        });
        spawn(w.particles, e.x, e.y - 8, {
          count: 8, color: '#7a2f2f', speed: 90, life: 0.7, size: 3,
        });
      }
    }

    // --- ground drops: pickup by overlap ---
    w.drops = w.drops.filter((d) => {
      updateDrop(d, dt);
      if (withinRadius(p.x, p.y, d.x, d.y, LOOT_GRAB_RADIUS)) {
        addLoot(run, d.itemId);
        game.addToast(`Picked up ${itemInfo(d.itemId).name} (${bagCount(run.loot)} carried)`, 1.8);
        spawn(w.particles, d.x, d.y - 4, {
          count: 8, color: itemInfo(d.itemId).color, speed: 70, life: 0.4, size: 2,
        });
        return false;
      }
      return true;
    });

    updateParticles(w.particles, dt);

    // --- portal ---
    const nearPortal = withinRadius(p.x, p.y, w.portal.x, w.portal.y, PORTAL_USE_RADIUS);
    this.interactHintActive = nearPortal;
    if (nearPortal && game.input.consumeInteract()) {
      this.extract(game);
      return;
    }

    // --- death check ---
    if (p.hp <= 0) {
      this.playerDied(game);
      return;
    }

    follow(w.cam, p.x, p.y, dt);
  },

  /** Apply enemy strike results to the player / hounds. */
  processEvents(game) {
    const w = game.world;
    const now = game.time;
    for (const ev of w.combatEvents) {
      if (ev.type === 'hit') {
        const t = ev.target;
        t.kx = ev.res.knockback.x * (t.isPlayer ? 1 : 1.2);
        t.ky = ev.res.knockback.y * (t.isPlayer ? 1 : 1.2);
        if (t.isHound) t.lastHurtAt = now;
        if (t.isPlayer) {
          spawn(w.particles, t.x, t.y - 8, {
            count: 10, color: '#e0563c', speed: 120, life: 0.45, size: 2.4, dir: ev.res.angle + Math.PI, spread: 2,
          });
          w.effects.push({ type: 'hitflash', age: 0, dur: 0.08 });
          game.addToast(`Struck! ${t.hp} heart${t.hp === 1 ? '' : 's'} left.`, 1.6);
        } else {
          spawn(w.particles, t.x, t.y - 6, {
            count: 6, color: '#8ef0b0', speed: 100, life: 0.35, size: 2,
          });
        }
      }
      if (ev.type === 'strike') {
        // a visible slash where the foe's telegraph ended
        w.effects.push({ type: 'foe-slash', x: ev.enemy.x, y: ev.enemy.y, angle: ev.angle, age: 0, dur: 0.16 });
      }
      if (ev.type === 'hound-hit') {
        spawn(w.particles, ev.target.x, ev.target.y - 6, {
          count: 6, color: '#8ef0b0', speed: 110, life: 0.3, size: 2, dir: ev.res.angle, spread: 2,
        });
        w.effects.push({ type: 'hitflash', age: 0, dur: 0.08 });
      }
      if (ev.type === 'hound-swipe') {
        w.effects.push({ type: 'bite', x: ev.hound.x, y: ev.hound.y, angle: ev.angle, age: 0, dur: 0.14 });
      }
    }
  },

  /** Extraction: bank the run and head home. */
  extract(game) {
    const w = game.world;
    const run = game.run;
    if (w.ending) return;
    finishRun(run, 'extracted');
    const res = bankRun(run, game.stock);
    game.stock.recap = assembleRecap(run, game.stock);
    game.stock.raids += 1;
    spawnSwirl(w.particles, w.portal.x, w.portal.y - 10, { count: 40, radius: 110, life: 1.1 });
    w.ending = 'extracted';
    w.endT = 1.1;
    const items = res.items;
    game.addToast(
      items > 0
        ? `The portal takes you — ${bagCount(run.loot)} item${bagCount(run.loot) === 1 ? '' : 's'} banked.`
        : 'The portal takes you home, pockets empty.',
      3.2
    );
    game.addToast('Extracted. The haul is safe in the crypt vault.', 3.2);
  },

  /** Death: carried bones and loot are lost; the hound limps home. */
  playerDied(game) {
    const w = game.world;
    const run = game.run;
    if (w.ending) return;
    finishRun(run, 'died');
    recordDeath(run);
    const lost = loseCarried(run, game.stock);
    game.stock.recap = assembleRecap(run, game.stock);
    game.stock.raids += 1;
    w.ending = 'died';
    w.endT = 1.3;
    spawn(w.particles, w.player.x, w.player.y - 10, {
      count: 30, color: '#8a2f3c', speed: 170, life: 0.9, size: 3,
    });
    const lootN = bagCount(lost.loot);
    game.addToast('You fall. The dark takes its due...', 3);
    if (lootN > 0) game.addToast(`${lootN} carried item${lootN === 1 ? '' : 's'} lost, ${lost.bones} bones lost.`, 3.4);
    else if (lost.bones > 0) game.addToast(`${lost.bones} carried bones lost.`, 3);
  },

  // ---------------- rendering ----------------

  render(ctx, game) {
    const w = game.world;
    const t = game.time;
    const cam = w.cam;

    ctx.fillStyle = '#06060e';
    ctx.fillRect(0, 0, game.viewW, game.viewH);
    ctx.save();
    ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

    this.drawGround(ctx, w);
    this.drawWalls(ctx, w);
    this.drawLanterns(ctx, w, t);
    this.drawPortal(ctx, w, t, game);
    this.drawDrops(ctx, w, t);
    this.drawFocusRing(ctx, w, t);

    // telegraphs under bodies
    for (const e of w.enemies) drawTelegraph(ctx, e, t);
    for (const h of w.hounds) drawHound(ctx, h, t);
    for (const e of w.enemies) drawEnemy(ctx, e, t);

    // player (blink during i-frames)
    if (w.player.hp > 0) {
      const blink = w.player.iframesUntil > t && Math.sin(t * 30) > 0;
      if (!blink) drawPlayer(ctx, w.player, t);
      if (w.player.flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, w.player.flash / 0.14) * 0.8;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(w.player.x, w.player.y - 6, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    this.drawEffects(ctx, w, game);
    drawParticles(ctx, w.particles);
    this.drawHint(ctx, game);
    this.drawEndingOverlay(ctx, game);

    ctx.restore();

    vignette(ctx, game.viewW, game.viewH, 0.52);
    this.drawRaidHud(ctx, game);
    drawHud(ctx, game, 'HOLLOWMERE — RAID');
  },

  drawGround(ctx, w) {
    for (let ty = 0; ty < w.walk.length; ty++) {
      for (let tx = 0; tx < w.walk[ty].length; tx++) {
        if (w.walk[ty][tx] === '#') continue;
        const n = hash2(tx, ty);
        const base = 16 + n * 9;
        ctx.fillStyle = `rgb(${base + 5}, ${base + 3}, ${base + 11})`;
        ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        // cobble stones
        ctx.fillStyle = `rgba(30, 26, 44, ${0.5 + n * 0.3})`;
        for (let i = 0; i < 3; i++) {
          const cx = tx * TILE + ((hash2(tx * 3 + i, ty) * 40) | 0) + 4;
          const cy = ty * TILE + ((hash2(tx, ty * 3 + i) * 40) | 0) + 4;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 7 + hash2(i, tx + ty) * 5, 5 + hash2(i + 3, tx) * 4, n * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        // damp patches
        if (n > 0.82) {
          ctx.fillStyle = 'rgba(24, 34, 50, 0.35)';
          ctx.fillRect(tx * TILE + 8, ty * TILE + 20, 26, 14);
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
        const n = hash2(tx + 7, ty + 3);
        // building body: timber-and-plaster night tones
        ctx.fillStyle = `rgb(${34 + n * 10}, ${26 + n * 8}, ${40 + n * 12})`;
        ctx.fillRect(x, y, TILE, TILE);
        // plaster texture
        ctx.fillStyle = 'rgba(90, 80, 110, 0.18)';
        if (n > 0.5) ctx.fillRect(x + 6, y + 8, 14, 10);
        // timber frame
        ctx.strokeStyle = 'rgba(16, 12, 20, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
        if (n > 0.35) {
          ctx.beginPath();
          ctx.moveTo(x + 8, y + 4);
          ctx.lineTo(x + 8, y + TILE - 4);
          ctx.stroke();
        }
        // facade lip where a street is below
        const below = w.walk[ty + 1] && w.walk[ty + 1][tx];
        if (below && below !== '#') {
          ctx.fillStyle = 'rgba(120, 96, 150, 0.4)';
          ctx.fillRect(x, y + TILE - 7, TILE, 7);
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fillRect(x, y + TILE, TILE, 4);
        }
      }
    }
  },

  drawLanterns(ctx, w, t) {
    // street lanterns at fixed corners
    const spots = [];
    for (let ty = 0; ty < w.walk.length; ty += 8) {
      for (let tx = 6; tx < w.walk[0].length; tx += 13) {
        if (w.walk[ty][tx] === '.') spots.push({ x: tx * TILE + 24, y: ty * TILE + 24 });
      }
    }
    for (const s of spots) {
      const f = flicker(t, s.x);
      // post
      ctx.strokeStyle = '#1a1414';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y + 10);
      ctx.lineTo(s.x, s.y - 34);
      ctx.stroke();
      // lamp
      const g = ctx.createRadialGradient(s.x, s.y - 38, 2, s.x, s.y - 38, 60 * f);
      g.addColorStop(0, 'rgba(255, 190, 100, 0.35)');
      g.addColorStop(1, 'rgba(255, 190, 100, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 38, 60 * f, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 210, 120, ${0.8 * f})`;
      ctx.fillRect(s.x - 4, s.y - 44, 8, 10);
      ctx.strokeStyle = '#241c18';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(s.x - 4, s.y - 44, 8, 10);
    }
  },

  drawPortal(ctx, w, t, game) {
    const { x, y } = w.portal;
    const run = game.run;
    const total = ENEMY_SPOTS.length;
    const kills = run ? run.kills : 0;
    const openK = Math.max(0.25, Math.min(1, kills >= Math.ceil(total / 2) ? 1 : 0.3 + kills / total));
    const spin = t * 1.4;
    ctx.save();
    // stone ring
    ctx.fillStyle = '#2b2440';
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 34, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a3f66';
    ctx.lineWidth = 5;
    ctx.stroke();
    // swirling void
    const g = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, 30);
    g.addColorStop(0, `rgba(150, 110, 255, ${0.75 * openK})`);
    g.addColorStop(0.5, `rgba(90, 60, 190, ${0.4 * openK})`);
    g.addColorStop(1, 'rgba(20, 10, 40, 0.9)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 24, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    // sparks orbiting faster as it opens
    for (let i = 0; i < 7; i++) {
      const a = spin + (i / 7) * Math.PI * 2;
      const r = 26 + Math.sin(t * 2 + i) * 6;
      ctx.fillStyle = `rgba(190, 160, 255, ${0.5 * openK})`;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y - 6 + Math.sin(a) * r * 1.15, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // steps
    ctx.fillStyle = '#241d38';
    ctx.fillRect(x - 40, y + 24, 80, 8);
    ctx.fillStyle = '#1d1830';
    ctx.fillRect(x - 46, y + 32, 92, 8);
    ctx.restore();
  },

  drawDrops(ctx, w, t) {
    for (const d of w.drops) drawDrop(ctx, d, t);
  },

  drawFocusRing(ctx, w, t) {
    const foe = w.enemies.find((e) => e.id === w.focusId && !e.dead && e.hp > 0);
    if (!foe) return;
    ctx.save();
    ctx.strokeStyle = `rgba(140, 240, 180, ${0.5 + 0.3 * Math.sin(t * 6)})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(foe.x, foe.y - 2, foe.r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  },

  drawEffects(ctx, w, game) {
    for (const e of w.effects) {
      const k = e.age / e.dur;
      if (e.type === 'swipe') {
        const spec = playerStrikeSpec();
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);
        ctx.globalAlpha = (1 - k) * 0.85;
        // crescent slash
        ctx.strokeStyle = '#cfe8ff';
        ctx.lineWidth = 7 * (1 - k * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, spec.range * 0.8, -spec.halfAngle * (0.4 + k), spec.halfAngle * (0.4 + k));
        ctx.stroke();
        ctx.strokeStyle = 'rgba(160, 220, 255, 0.5)';
        ctx.lineWidth = 14 * (1 - k);
        ctx.beginPath();
        ctx.arc(0, 0, spec.range * 0.75, -spec.halfAngle * 0.7, spec.halfAngle * 0.7);
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'foe-slash') {
        // the enemy's swing landing: hot orange crescent
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#ffb37a';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 46, -0.7, 0.7);
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'bite') {
        // hound nip: quick green flick
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#8ef0b0';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(10, -6);
        ctx.lineTo(34, 0);
        ctx.lineTo(10, 6);
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'hitflash') {
        // brief brightness pump on landing hits
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.10;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#fff';
        ctx.fillRect(w.cam.x, w.cam.y, game.viewW, game.viewH);
        ctx.restore();
      }
    }
  },

  drawHint(ctx, game) {
    if (!this.interactHintActive) return;
    const w = game.world;
    const { x, y } = w.portal;
    const bob = Math.sin(game.time * 4) * 3;
    ctx.save();
    ctx.font = '700 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = 'E — EXTRACT THROUGH THE PORTAL';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(12, 10, 20, 0.85)';
    ctx.fillRect(x - tw / 2 - 10, y - 96 + bob - 12, tw + 20, 24);
    ctx.strokeStyle = 'rgba(150, 110, 255, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - tw / 2 - 10, y - 96 + bob - 12, tw + 20, 24);
    ctx.fillStyle = '#e6defa';
    ctx.fillText(label, x, y - 96 + bob);
    ctx.restore();
  },

  drawEndingOverlay(ctx, game) {
    const w = game.world;
    if (!w.ending) return;
    const k = Math.max(0, 1 - w.endT / 1.1);
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, k);
    ctx.fillStyle = w.ending === 'died' ? '#180208' : '#0d0620';
    ctx.fillRect(w.cam.x, w.cam.y, game.viewW, game.viewH);
    ctx.restore();
  },

  /** Hearts, carried loot, bones, kill progress — the raid HUD. */
  drawRaidHud(ctx, game) {
    const w = game.world;
    const run = game.run;

    // hearts, top-left
    ctx.save();
    for (let i = 0; i < w.player.maxHp; i++) {
      const x = 24 + i * 30;
      const y = 30;
      const filled = i < w.player.hp;
      drawHeart(ctx, x, y, 11, filled);
    }
    ctx.restore();

    // kill progress under hearts
    const total = w.enemies.length;
    const kills = run ? run.kills : 0;
    ctx.save();
    ctx.font = '600 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(214, 200, 240, 0.8)';
    ctx.fillText(`kills: ${kills} / ${total}${kills >= Math.ceil(total / 2) ? ' — the portal hums' : ''}`, 20, 62);
    ctx.restore();

    // carried loot, right side under the bones pill
    if (run && bagCount(run.loot) > 0) {
      const entries = bagEntries(run.loot);
      ctx.save();
      ctx.font = '600 15px Georgia, serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      let y = 96;
      ctx.fillStyle = 'rgba(12, 10, 20, 0.72)';
      const wid = 190;
      ctx.fillRect(game.viewW - 20 - wid, 88, wid, 12 + entries.length * 20);
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(game.viewW - 20 - wid, 88, wid, 12 + entries.length * 20);
      ctx.fillStyle = '#d9c48a';
      ctx.fillText('carried:', game.viewW - 30, 100);
      for (const e of entries) {
        ctx.fillStyle = (itemInfo(e.id) || {}).color || '#ccc';
        ctx.fillText(`${e.count} ${e.name}`, game.viewW - 30, y + 16);
        y += 20;
      }
      ctx.restore();
    }
  },
};

function drawHeart(ctx, x, y, s, filled) {
  ctx.save();
  ctx.translate(x, y);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.9);
    ctx.bezierCurveTo(-s * 1.2, 0, -s * 0.6, -s * 0.9, 0, -s * 0.3);
    ctx.bezierCurveTo(s * 0.6, -s * 0.9, s * 1.2, 0, 0, s * 0.9);
    ctx.closePath();
  };
  if (filled) {
    const g = ctx.createRadialGradient(0, -2, 1, 0, 0, s * 1.4);
    g.addColorStop(0, '#ff7d6e');
    g.addColorStop(1, '#b0223a');
    ctx.fillStyle = g;
    path();
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(60, 30, 40, 0.6)';
    path();
    ctx.fill();
    ctx.strokeStyle = 'rgba(160, 80, 90, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

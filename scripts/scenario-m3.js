// M3 smoke: raise hound → raid Hollowmere → tap-focus → fight → pick up a
// drop → die (lose carried bones + loot, keep hound) → raid again → extract
// (bank loot) → Crypt recap + inventory panels → reload persistence +
// corrupt-save fallback. Drives the real game; renders every frame.
async () => {
  const { game, input, ctx } = window.__bbDebug;
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      game.update(1 / 60);
      game.render(ctx);
      input.endFrame();
    }
  };
  const checks = [];
  const check = (name, ok, extra = '') => {
    checks.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
    return ok;
  };
  const interact = () => { input.state.keyPressed.add('interact'); };
  const key = window.__bbDebug.saveKey;

  // fresh save state for a clean run
  window.localStorage.clear();

  // boot -> title -> crypt
  step(5);
  input.state.keyPressed.add('confirm');
  step(1);
  check('entered crypt', game.sceneId === 'crypt', game.sceneId);

  const marker = (c) => game.world.markers.find((m) => m.char === c);

  // --- raise a hound (bones granted directly to keep the test focused) ---
  game.stock.bones = 20;
  step(1); // stock snapshot -> save
  const altar = marker('A');
  game.world.player.x = altar.x + 40;
  game.world.player.y = altar.y + 20;
  step(2);
  interact();
  step(1);
  check('hound raised', game.stock.squad.length === 1, `squad=${game.stock.squad.length}`);
  check('bones deducted', game.stock.bones === 14, `bones=${game.stock.bones}`);

  // --- enter the raid via the hellgate ---
  const hgate = marker('H');
  game.world.player.x = hgate.x + 40;
  game.world.player.y = hgate.y;
  step(2);
  interact();
  step(1);
  check('hellgate -> raid', game.sceneId === 'raid', game.sceneId);

  let w = game.world;
  check('7 enemies placed', w.enemies.length === 7, `n=${w.enemies.length}`);
  check('3 archetypes', new Set(w.enemies.map((e) => e.archId)).size === 3,
    [...new Set(w.enemies.map((e) => e.archId))].join(','));
  check('portal exists', !!w.portal && w.portal.char === 'P');
  check('player hp 5', w.player.hp === 5, `hp=${w.player.hp}`);
  check('run started with bones', game.run && game.run.bonesAtStart === 14, `bonesAtStart=${game.run && game.run.bonesAtStart}`);
  check('hound in raid', w.hounds.length === 1, `hounds=${w.hounds.length}`);

  // --- tap-to-focus on an enemy ---
  const foe = w.enemies.find((e) => !e.dead);
  input.state.tap = { x: foe.x - w.cam.x, y: foe.y - w.cam.y };
  step(1);
  const hound = w.hounds[0];
  check('tap focuses hound', hound.command.mode === 'attackTarget' && hound.command.targetId === foe.id,
    `mode=${hound.command.mode} target=${hound.command.targetId}`);

  // tap empty ground clears focus
  input.state.tap = { x: 480, y: 480 };
  step(1);
  check('tap ground clears focus', hound.command.mode === 'follow', `mode=${hound.command.mode}`);

  // --- fight: hold attack, aim at the foe, keep hp topped ---
  const fight = (target, maxFrames = 240) => {
    for (let i = 0; i < maxFrames && !target.dead; i++) {
      const p = w.player;
      p.x = target.x - 44;
      p.y = target.y;
      input.state.mouse.x = target.x - w.cam.x;
      input.state.mouse.y = target.y - w.cam.y;
      input.state.keys.add('attack');
      step(1);
      if (p.hp < 5) p.hp = 5;
    }
  };
  fight(foe);
  check('enemy killed by held attack', foe.dead, `hp=${foe.hp} kills=${game.run.kills}`);
  check('kill recorded', game.run.kills === 1, `kills=${game.run.kills}`);
  const dropCount = w.drops.length;
  check('loot dropped on ground', dropCount >= 1, `drops=${dropCount}`);

  // --- pick the drop up ---
  if (dropCount > 0) {
    const d = w.drops[0];
    w.player.x = d.x;
    w.player.y = d.y;
    step(3);
    check('drop picked up into carried loot', Object.keys(game.run.loot).length > 0,
      JSON.stringify(game.run.loot));
  }

  // --- die: lose carried bones + loot, keep the hound ---
  const carriedLoot = { ...game.run.loot };
  const carriedBones = game.stock.bones;
  w.player.hp = 1;
  w.player.iframesUntil = 0;
  const killer = w.enemies.find((e) => !e.dead);
  hound.x = killer.x + 600; // park the hound so the player is the target
  hound.y = killer.y;
  w.player.x = killer.x - 30;
  w.player.y = killer.y;
  input.state.keys.delete('attack');
  let died = false;
  for (let i = 0; i < 300 && !died; i++) {
    step(1);
    died = game.world.ending === 'died' || game.sceneId === 'crypt';
    if (game.sceneId === 'raid' && game.world.player.hp <= 0) died = true;
  }
  check('player died in raid', died, `ending=${game.world.ending || game.sceneId}`);
  step(90); // death cinematic -> crypt
  check('back in crypt after death', game.sceneId === 'crypt', game.sceneId);
  check('carried bones lost', game.stock.bones === 0, `bones=${game.stock.bones}`);
  check('banked still empty', Object.keys(game.stock.banked).length === 0, JSON.stringify(game.stock.banked));
  check('recap: died outcome', game.stock.recap && game.stock.recap.outcome === 'died',
    game.stock.recap && game.stock.recap.outcome);
  check('recap mourns lost loot', game.stock.recap && game.stock.recap.itemCount > 0,
    `items=${game.stock.recap && game.stock.recap.itemCount}`);
  check('recap notes lost bones', game.stock.recap && game.stock.recap.bonesLost === carriedBones,
    `bonesLost=${game.stock.recap && game.stock.recap.bonesLost} carried=${carriedBones}`);
  check('hound retained after death', game.stock.squad.length === 1, `squad=${game.stock.squad.length}`);
  check('run cleared outside raid', game.run === null);

  // --- raid again, fight, extract ---
  const hgate2 = marker('H');
  game.world.player.x = hgate2.x + 40;
  game.world.player.y = hgate2.y;
  step(2);
  interact();
  step(1);
  check('re-entered raid', game.sceneId === 'raid', game.sceneId);
  w = game.world;
  check('fresh run kills', game.run.kills === 0, `kills=${game.run.kills}`);
  const foe2 = w.enemies.find((e) => !e.dead);
  fight(foe2);
  check('second kill', foe2.dead, `kills=${game.run.kills}`);
  for (const d of [...w.drops]) {
    w.player.x = d.x; w.player.y = d.y;
    step(2);
  }
  const carried2 = Object.keys(game.run.loot).length;
  check('loot carried for extraction', carried2 > 0, JSON.stringify(game.run.loot));

  // --- extract through the portal ---
  w.player.x = w.portal.x;
  w.player.y = w.portal.y;
  w.player.hp = 5;
  step(2);
  interact();
  step(1);
  check('extraction triggered', w.ending === 'extracted' || game.sceneId === 'crypt', `ending=${w.ending}`);
  step(90);
  check('back in crypt after extract', game.sceneId === 'crypt', game.sceneId);
  const bankedIds = Object.keys(game.stock.banked);
  check('loot banked', bankedIds.length > 0, JSON.stringify(game.stock.banked));
  check('recap: extracted outcome', game.stock.recap && game.stock.recap.outcome === 'extracted',
    game.stock.recap && game.stock.recap.outcome);
  check('raid counter', game.stock.raids === 2, `raids=${game.stock.raids}`);

  // --- crypt panels: vault + last raid (in-world) ---
  const inv = marker('I');
  game.world.player.x = inv.x + 40;
  game.world.player.y = inv.y;
  step(2);
  interact();
  step(1);
  const invToast = game.toasts.map((t) => t.text).join(' | ');
  check('vault toast lists banked', /Vault:/.test(invToast), invToast.slice(-160));
  const rec = marker('R');
  game.world.player.x = rec.x + 40;
  game.world.player.y = rec.y;
  step(2);
  interact();
  step(1);
  const recToast = game.toasts.map((t) => t.text).join(' | ');
  check('recap toast', /LAST RAID/.test(recToast) && /kill/.test(recToast), recToast.slice(-200));

  // --- persistence: save written, reload path restores ---
  const raw = window.localStorage.getItem(key);
  check('save written to localStorage', !!raw && raw.includes('banked'), raw ? raw.slice(0, 80) : 'null');
  const fresh = window.__bbDebug.freshStock();
  check('reload path restores banked', Object.keys(fresh.banked).length === bankedIds.length,
    JSON.stringify(fresh.banked));
  check('reload path keeps squad', fresh.squad.length === 1, `squad=${fresh.squad.length}`);
  check('reload path keeps recap', fresh.recap && fresh.recap.outcome === 'extracted');

  // --- corrupt-save fallback ---
  window.localStorage.setItem(key, '{"version":1,"bones":"lots",');
  const corrupt = window.__bbDebug.freshStock();
  check('corrupt save falls back to fresh', corrupt.bones === 0 && corrupt.squad.length === 0,
    `bones=${corrupt.bones} squad=${corrupt.squad.length}`);
  // restore the real save so nothing else is affected
  window.localStorage.setItem(key, JSON.stringify(game.stock));
  const restored = window.__bbDebug.freshStock();
  check('restored save loads', Object.keys(restored.banked).length === bankedIds.length);

  step(10);
  return { ok: checks.every((c) => c.startsWith('PASS')), checks };
}

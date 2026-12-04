// M2 smoke: title -> crypt -> graveyard (gather bones) -> crypt (raise at
// altar) -> hound follows; then back to graveyard (bones persist, hound
// comes along). Drives the real game in the real page; renders every frame
// to catch drawing errors. Checks DOM/canvas state only — no screenshots.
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

  // boot -> title -> crypt
  step(5);
  input.state.keyPressed.add('confirm');
  step(1);
  check('entered crypt', game.sceneId === 'crypt', game.sceneId);

  // --- to the graveyard via the gate ---
  const gate = game.world.markers.find((m) => m.char === 'G');
  game.world.player.x = gate.x;
  game.world.player.y = gate.y - 48;
  step(2);
  interact();
  step(1);
  check('gate -> graveyard', game.sceneId === 'graveyard', game.sceneId);

  const gy = game.world;
  const boneCount = gy.bones.length;
  check('bones scattered 8..14', boneCount >= 8 && boneCount <= 14, `count=${boneCount}`);
  check('player spawns near door', Math.abs(gy.player.x - gy.door.x) < 60, `x=${Math.round(gy.player.x)} door=${gy.door.x}`);

  // --- gather every bone by teleport-walking over each pickup ---
  for (const b of [...gy.bones]) {
    game.world.player.x = b.x;
    game.world.player.y = b.y;
    step(2);
  }
  check('all bones collected', game.world.bones.length === 0, `left=${game.world.bones.length}`);
  check('bones carried in stock', game.stock.bones === boneCount, `carried=${game.stock.bones}`);

  // --- back to the crypt through the archway ---
  const door = game.world.door;
  game.world.player.x = door.x;
  game.world.player.y = door.ty * 48 + 48 + 26;
  step(2);
  interact();
  step(1);
  check('archway -> crypt', game.sceneId === 'crypt', game.sceneId);
  check('bones persist across zones', game.stock.bones === boneCount, `carried=${game.stock.bones}`);
  check('player spawned near gate', Math.abs(game.world.player.y - (gate.y - 48)) < 8, `y=${Math.round(game.world.player.y)}`);

  // --- raise a hound at the altar ---
  const altar = game.world.markers.find((m) => m.char === 'A');
  game.world.player.x = altar.x + 40;
  game.world.player.y = altar.y + 20;
  step(2);
  interact();
  step(1);
  check('hound raised', game.stock.squad.length === 1, `squad=${game.stock.squad.length}`);
  check('bones deducted', game.stock.bones === boneCount - 6, `carried=${game.stock.bones}`);
  check('hound entity in world', game.world.hounds.length === 1, `hounds=${game.world.hounds.length}`);
  const texts = game.toasts.map((t) => t.text).join(' | ');
  check('raise toast', /Grave Hound/.test(texts), texts.slice(-160));

  // --- hound follows the player ---
  const hound = game.world.hounds[0];
  const d0 = Math.hypot(hound.x - game.world.player.x, hound.y - game.world.player.y);
  game.world.player.x += 150; // walk away (teleport)
  game.world.player.y += 100;
  step(120); // 2 seconds of follow
  const d1 = Math.hypot(hound.x - game.world.player.x, hound.y - game.world.player.y);
  check('hound closes distance to follow point', d1 < d0 || d1 < 70, `d0=${Math.round(d0)} d1=${Math.round(d1)}`);
  check('hound near leader', d1 < 90, `d=${Math.round(d1)}`);

  // --- shortfall path: not enough bones for a second hound ---
  const savedBones = game.stock.bones;
  game.world.player.x = altar.x + 40;
  game.world.player.y = altar.y + 20;
  step(2);
  game.stock.bones = 2;
  interact();
  step(1);
  const t2 = game.toasts.map((t) => t.text).join(' | ');
  check('shortfall toast', /Not enough bones/.test(t2), t2.slice(-160));
  check('no second hound on shortfall', game.stock.squad.length === 1, `squad=${game.stock.squad.length}`);
  game.stock.bones = savedBones;

  // --- hound follows across the zone transition ---
  game.world.player.x = gate.x;
  game.world.player.y = gate.y - 48;
  step(2);
  interact();
  step(1);
  check('gate -> graveyard with hound', game.sceneId === 'graveyard', game.sceneId);
  check('hound entity re-created in graveyard', game.world.hounds.length === 1, `hounds=${game.world.hounds.length}`);
  // follow in the graveyard too
  const h2 = game.world.hounds[0];
  game.world.player.x += 200;
  game.world.player.y += 150;
  step(180);
  const d2 = Math.hypot(h2.x - game.world.player.x, h2.y - game.world.player.y);
  check('hound follows in graveyard', d2 < 90, `d=${Math.round(d2)}`);

  // --- bone regen on re-entry (a new scatter exists) ---
  check('bones re-scattered on entry', game.world.bones.length >= 8 && game.world.bones.length <= 14, `count=${game.world.bones.length}`);
  // collect one bone
  if (game.world.bones.length) {
    const b = game.world.bones[0];
    game.world.player.x = b.x; game.world.player.y = b.y;
    step(2);
    check('bone collected on second entry', game.world.bones.length >= 0 && game.stock.bones === savedBones + 1, `carried=${game.stock.bones}`);
  }

  step(10);
  return { ok: checks.every((c) => c.startsWith('PASS')), checks };
}

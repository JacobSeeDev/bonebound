// M2 visual smoke: canvas pixel probes for the moonlit graveyard look —
// moon in the sky band, pale bone pickups, grass ground, crypt candle glow.
// (No image files are read; everything is sampled from the live canvas.)
async () => {
  const { game, input, ctx, canvas } = window.__bbDebug;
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

  // helper: brightest pixel in a screen-space box
  function probe(sx, sy, w, h) {
    const d = ctx.getImageData(sx, sy, w, h).data;
    let best = null;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (!best || lum > best.lum) best = { lum, r: d[i], g: d[i + 1], b: d[i + 2] };
    }
    return best;
  }

  // --- enter the graveyard ---
  step(5);
  input.state.keyPressed.add('confirm');
  step(1);
  const gate = game.world.markers && game.world.markers.find((m) => m.char === 'G');
  if (!gate) {
    return { ok: false, checks: ['FAIL gate marker not found', `scene=${game.sceneId}`, `markers=${(game.world.markers || []).map((m) => m.char).join('')}`] };
  }
  game.world.player.x = gate.x;
  game.world.player.y = gate.y - 48;
  step(2);
  input.state.keyPressed.add('interact');
  step(30); // settle the camera

  const w = game.world;
  const cam = w.cam;

  // moon: bright disc in the sky band (walk right first to bring it into view)
  input.state.keys.add('right');
  step(150);
  input.state.keys.delete('right');
  step(10);
  const moonX = Math.round(w.mapW * 0.72 - cam.x);
  const moonY = Math.round(192 * 0.62 - cam.y);
  if (moonX > 40 && moonX < 920 && moonY > 10 && moonY < 190) {
    const m = probe(Math.max(0, moonX - 40), Math.max(0, moonY - 40), 80, 80);
    // clouds sometimes veil the moon; it must still be clearly the brightest thing around
    check('moon is bright in the sky band', m && m.lum > 120, `lum=${m && Math.round(m.lum)} at ${moonX},${moonY}`);
  } else {
    check('moon is on screen', false, `screen pos ${moonX},${moonY}`);
  }

  // sky above the fence is dark blue, not floor-colored (avoid the HUD label)
  const sky = probe(300, 30, 60, 30);
  check('night sky is dark', sky && sky.lum < 90, `lum=${sky && Math.round(sky.lum)} rgb(${sky && sky.r},${sky && sky.g},${sky && sky.b})`);
  check('sky leans blue', sky && sky.b > sky.r, `rgb(${sky && sky.r},${sky && sky.g},${sky && sky.b})`);

  // ground is moonlit grass: scan a few spots, at least one green and above sky
  let greenGround = false;
  let brightGround = false;
  let groundInfo = 'no samples';
  for (const sx of [200, 300, 400, 500, 600]) {
    const g = probe(sx, 300, 40, 20);
    groundInfo = `rgb(${g.r},${g.g},${g.b}) @${sx}`;
    if (g.g > g.b) greenGround = true;
    if (g.lum > sky.lum + 5) brightGround = true;
  }
  check('ground brighter than sky', brightGround, `${groundInfo} vs sky=${sky && Math.round(sky.lum)}`);
  check('ground leans green somewhere', greenGround, groundInfo);

  // bone pickups: stand next to one and look for the pale glyph
  const bone = w.bones.find((b) => b.ty >= 6) || w.bones[0];
  w.player.x = bone.x;
  w.player.y = bone.y + 40;
  step(15); // camera settles on the bone
  const bsx = Math.round(bone.x - cam.x);
  const bsy = Math.round(bone.y - cam.y);
  const bp = probe(Math.max(0, bsx - 14), Math.max(0, bsy - 14), 28, 28);
  check('bone pickups visible as pale glyphs', bp && bp.lum > 150, `lum=${bp && Math.round(bp.lum)} at ${bsx},${bsy}`);

  // vignette: corners darker than center
  const corner = probe(0, 480, 40, 40);
  const center = probe(460, 260, 40, 40);
  check('vignette darkens edges', corner && center && corner.lum < center.lum, `corner=${corner && Math.round(corner.lum)} center=${center && Math.round(center.lum)}`);

  // --- back in the crypt: candle warmth at the altar ---
  input.state.keyPressed.add('interact');
  game.world.player.x = game.world.door.x;
  game.world.player.y = game.world.door.ty * 48 + 48 + 26;
  step(2);
  if (game.sceneId !== 'crypt') {
    return { ok: false, checks: ['FAIL expected crypt after door interact', `scene=${game.sceneId}`] };
  }
  // walk to the altar, then settle the camera there
  const altar = game.world.markers.find((m) => m.char === 'A');
  game.world.player.x = altar.x + 40;
  game.world.player.y = altar.y + 20;
  step(30);
  const asx = Math.round(altar.x - game.world.cam.x);
  const asy = Math.round(altar.y - game.world.cam.y);
  if (asx > 60 && asx < 900 && asy > 60 && asy < 480) {
    const a = probe(Math.max(0, asx - 60), Math.max(0, asy - 80), 120, 120);
    check('crypt altar glows (candle/orb light)', a && a.lum > 90, `lum=${a && Math.round(a.lum)}`);
  } else {
    check('altar on screen', false, `${asx},${asy}`);
  }

  step(5);
  return { ok: checks.every((c) => c.startsWith('PASS')), checks };
}

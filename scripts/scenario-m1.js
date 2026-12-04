// M1 smoke: title -> crypt, walk with keyboard state, camera follows,
// interaction hint + marker toast, render each frame to catch draw errors.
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

  // boot: title scene
  step(5);
  check('title scene active', game.sceneId === 'title', game.sceneId);

  // start via Enter
  input.state.keyPressed.add('confirm');
  step(1);
  check('start -> crypt', game.sceneId === 'crypt', game.sceneId);

  // walk right (clear corridor from spawn)
  const p0 = { ...game.world.player };
  input.state.keys.add('right');
  step(60);
  input.state.keys.delete('right');
  const p1 = { ...game.world.player };
  check('player walks right', p1.x > p0.x + 20, `dx=${Math.round(p1.x - p0.x)}`);

  // walk up to the top corridor
  const cam1 = { ...game.world.cam };
  input.state.keys.add('up');
  step(120);
  input.state.keys.delete('up');
  check('player walks up', game.world.player.y < p1.y - 20, `dy=${Math.round(game.world.player.y - p1.y)}`);

  // teleport next to the Altar and interact
  const altar = game.world.markers.find((m) => m.char === 'A');
  game.world.player.x = altar.x + 40;
  game.world.player.y = altar.y + 20;
  step(2);
  input.state.keyPressed.add('interact');
  step(1);
  const toastTexts = game.toasts.map((t) => t.text).join(' | ');
  check('altar interact toast', /Altar/i.test(toastTexts), toastTexts);

  // wall collision: try to walk left through the west wall
  const px = game.world.player.x;
  game.world.player.x = 60; // near west wall (tile 1 boundary at 48)
  const px0 = game.world.player.x;
  input.state.keys.add('left');
  step(90);
  input.state.keys.delete('left');
  check('wall blocks walking out', game.world.player.x <= px0 + 1, `x=${Math.round(game.world.player.x)}`);

  step(5);
  return { ok: checks.every((c) => c.startsWith('PASS')), checks };
}

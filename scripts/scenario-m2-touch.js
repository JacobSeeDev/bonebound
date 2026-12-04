// M2 touch smoke: synthetic TouchEvents drive the real input handlers.
// Tap to start, thumbstick to walk, interact button to use the gate.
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

  const rect = () => canvas.getBoundingClientRect();
  const scale = () => rect().width / canvas.width;
  const toCss = (px, py) => ({
    clientX: rect().left + px * scale(),
    clientY: rect().top + py * scale(),
  });

  const touch = (type, id, px, py) => {
    const { clientX, clientY } = toCss(px, py);
    const t = new Touch({ identifier: id, target: canvas, clientX, clientY });
    canvas.dispatchEvent(new TouchEvent(type, {
      bubbles: true, cancelable: true,
      touches: type === 'touchend' ? [] : [t],
      targetTouches: [], changedTouches: [t],
    }));
  };

  // --- boot: title, tap to start (right side so it is not the stick zone) ---
  step(5);
  touch('touchstart', 1, 700, 200);
  touch('touchend', 1, 700, 200);
  step(1);
  check('tap starts the game', game.sceneId === 'crypt', game.sceneId);
  check('touch mode active', input.isTouch() === true);

  // --- thumbstick: hold left, drag right, player walks ---
  const x0 = game.world.player.x;
  touch('touchstart', 2, 200, 300);
  touch('touchmove', 2, 258, 300);
  step(90);
  touch('touchend', 2, 258, 300);
  check('thumbstick moves player', game.world.player.x > x0 + 50, `dx=${Math.round(game.world.player.x - x0)}`);

  // --- interact button: near the gate, press the on-screen E ---
  const gate = game.world.markers.find((m) => m.char === 'G');
  game.world.player.x = gate.x;
  game.world.player.y = gate.y - 48;
  step(2);
  const btn = input.interactButton;
  touch('touchstart', 3, btn.x, btn.y);
  touch('touchend', 3, btn.x, btn.y);
  step(2);
  check('interact button opens the gate', game.sceneId === 'graveyard', game.sceneId);

  // --- thumbstick walks in the graveyard too ---
  const gy0 = game.world.player.y;
  touch('touchstart', 4, 200, 300);
  touch('touchmove', 4, 200, 360);
  step(90);
  touch('touchend', 4, 200, 360);
  check('thumbstick walks in graveyard', game.world.player.y > gy0 + 40, `dy=${Math.round(game.world.player.y - gy0)}`);

  step(5);
  return { ok: checks.every((c) => c.startsWith('PASS')), checks };
}

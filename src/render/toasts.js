// Floating world messages. Pure-ish state handled as plain objects.

export function toast(list, text, dur, now) {
  list.push({ text, born: now, dur });
  if (list.length > 3) list.shift();
}

export function drawToasts(ctx, list, now, w, h) {
  const live = list.filter((tm) => now - tm.born < tm.dur);
  list.length = 0;
  list.push(...live);
  if (!live.length) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let i = 0;
  for (const tm of live) {
    const age = now - tm.born;
    const alpha = age < 0.25 ? age / 0.25 : tm.dur - age < 0.4 ? (tm.dur - age) / 0.4 : 1;
    const y = h - 96 - i * 44 - Math.min(age * 18, 14);
    ctx.font = '600 22px Georgia, serif';
    const tw = ctx.measureText(tm.text).width;
    ctx.globalAlpha = 0.72 * alpha;
    ctx.fillStyle = '#0c0a14';
    rrPath(ctx, w / 2 - tw / 2 - 16, y - 18, tw + 32, 36, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(154, 122, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#dcd4f2';
    ctx.fillText(tm.text, w / 2, y);
    i++;
  }
  ctx.restore();
}

function rrPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

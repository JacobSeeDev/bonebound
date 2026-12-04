// Camera: follows a target, clamped to the zone, with mild smoothing.

export function createCamera(viewW, viewH) {
  return { x: 0, y: 0, viewW, viewH, mapW: 0, mapH: 0 };
}

export function setMapBounds(cam, mapW, mapH) {
  cam.mapW = mapW;
  cam.mapH = mapH;
}

export function snapTo(cam, tx, ty) {
  cam.x = clampCamX(cam, tx - cam.viewW / 2);
  cam.y = clampCamY(cam, ty - cam.viewH / 2);
}

export function follow(cam, tx, ty, dt, speed = 8) {
  const gx = clampCamX(cam, tx - cam.viewW / 2);
  const gy = clampCamY(cam, ty - cam.viewH / 2);
  const t = Math.min(1, speed * dt);
  cam.x += (gx - cam.x) * t;
  cam.y += (gy - cam.y) * t;
}

function clampCamX(cam, x) {
  if (cam.mapW <= cam.viewW) return (cam.mapW - cam.viewW) / 2;
  return Math.max(0, Math.min(x, cam.mapW - cam.viewW));
}

function clampCamY(cam, y) {
  if (cam.mapH <= cam.viewH) return (cam.mapH - cam.viewH) / 2;
  return Math.max(0, Math.min(y, cam.mapH - cam.viewH));
}

export function worldToScreen(cam, wx, wy) {
  return { x: wx - cam.x, y: wy - cam.y };
}

export function screenToWorld(cam, sx, sy) {
  return { x: sx + cam.x, y: sy + cam.y };
}

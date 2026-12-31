import { CFG } from './config.js';

const DT = 1 / 240;

function fly(speed, angle, from, dir, stopAtBounce) {
  let h = 0, y = from.y, vh = speed * Math.cos(angle), vy = speed * Math.sin(angle), t = 0, bounced = -1;
  const pts = [[from.x, y, from.z]];
  while (t < 4) {
    const v = Math.hypot(vh, vy);
    // 空気の抵抗と、順回転で沈む力
    const ax = -CFG.drag * v * vh + CFG.topspin * v * vy;
    const ay = -CFG.gravity - CFG.drag * v * vy - CFG.topspin * v * vh;
    vh += ax * DT; vy += ay * DT; h += vh * DT; y += vy * DT; t += DT;
    if (y <= CFG.ballR && vy < 0) {
      if (stopAtBounce) return h;
      if (bounced < 0) bounced = t;
      y = CFG.ballR; vy *= -CFG.bounceV; vh *= CFG.bounceH;
    }
    pts.push([from.x + dir.x * h, y, from.z + dir.z * h]);
    if (pts[pts.length - 1][2] > 19) break;
  }
  return { pts, bounced };
}

// 狙った所で弾む打ち出し角を探し、球の道すじを返す
export function serve(kmh, from, target) {
  const dx = target.x - from.x, dz = target.z - from.z, d = Math.hypot(dx, dz);
  const dir = { x: dx / d, z: dz / d }, speed = kmh / 3.6;
  let lo = -0.4, hi = 0.3;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (fly(speed, m, from, dir, true) < d) lo = m; else hi = m;
  }
  const { pts, bounced } = fly(speed, lo, from, dir, false);
  let i = 1;
  while (i < pts.length - 1 && pts[i][2] < CFG.hitZ) i++;
  const f = (CFG.hitZ - pts[i - 1][2]) / (pts[i][2] - pts[i - 1][2]);
  return { pts, bounced, arrive: (i - 1 + f) * DT };
}

export function at(path, t, out) {
  const k = Math.max(0, Math.min(path.pts.length - 1.001, t / DT)), i = k | 0, f = k - i;
  const a = path.pts[i], b = path.pts[i + 1];
  return out.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
}

// 返球。d秒後に(x,z)へ落ちる山なりの道すじ
export function lob(p, x, z, d) {
  return { x0: p.x, y0: p.y, z0: p.z, vx: (x - p.x) / d, vz: (z - p.z) / d, vy: (4.905 * d * d - p.y) / d, d };
}
export function lobAt(l, t, out) {
  if (t <= l.d) return out.set(l.x0 + l.vx * t, Math.max(0.03, l.y0 + l.vy * t - 4.905 * t * t), l.z0 + l.vz * t);
  const s = t - l.d, up = Math.abs(l.vy - 9.81 * l.d) * 0.7;
  return out.set(l.x0 + l.vx * (l.d + s * 0.7), Math.max(0.03, up * s - 4.905 * s * s), l.z0 + l.vz * (l.d + s * 0.7));
}

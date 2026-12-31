// 2人の動き。決めた姿勢の間をなめらかにつなぐ
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { Actor, racketMesh } from './actor.js';

// 腰3 体の傾き(横,前) 胸のひねり 腰のひねり 右手3 左手3 ラケットの向き3 右足3 左足3（足は床からの高さ） 右ひじの向き3
const KEYN = 25;
const S = { // 打つ人。正面がプラスz、右手はマイナスx
  ready:   [0,.90,0,     0,.20,  -.15,-.1,  -.13,1.06,.44,  .10,1.05,.46,  .35,.6,.7,     -.2,0,-.12,  .2,0,.16,   -.8,-.7,-.2],
  bounce:  [0,.87,.02,   .04,.38, -.25,-.2,  -.25,.92,.36,  .2,.86,.52,    -.1,.15,1,     -.2,0,-.16,  .16,0,.18,  -.8,-.6,-.4],
  up:      [0,.88,.02,   .04,.35, -.25,-.2,  -.25,.93,.36,  .2,1.0,.52,    -.1,.15,1,     -.2,0,-.16,  .16,0,.18,  -.8,-.6,-.4],
  load:    [0,.89,-.02,  0,.18,  -.55,-.5,  -.34,.86,.14,   .2,.92,.44,    -.3,-.45,.75,  -.18,0,-.2,  .14,0,.2,   -.8,-.4,-.6],
  release: [.02,.90,.06, .06,.02, -1.05,-.8, -.62,1.12,-.22, .2,1.80,.36,   -.55,.5,-.3,   -.15,.0,-.2, .12,0,.2,   -.7,-.3,-.7],
  trophy:  [.06,.78,.14, .10,-.20, -1.15,-.8, -.44,1.62,-.20, .22,1.88,.26,  .25,.95,-.1,   -.1,.07,-.1, .14,.03,.2, -.9,-.1,-.5],
  drop:    [.03,.97,.2,  .16,-.06, -.55,-.35, -.34,1.80,-.02, .2,1.36,.34,   -.1,-.95,-.35, -.1,.12,-.08, .12,.09,.2, -.9,.35,.2],
  contact: [.02,1.10,.28, .14,.14, .1,.1,    -.12,2.28,.42,  .14,1.22,.3,   .0,1,.12,      -.12,.30,-.1, .08,.2,.2,   -.9,.2,-.1],
  follow:  [.02,.86,.55, -.04,.62, .85,.6,   .34,.86,.98,    .2,1.12,.66,   .55,-.62,-.35, -.14,.5,-.12, .08,0,.66,  -.7,-.2,.6],
  after:   [0,.88,.52,   0,.24,  .1,.05,     -.14,1.04,.94,  .1,1.03,.96,   .35,.6,.7,     -.24,0,.42,  .24,0,.58,   -.8,-.7,-.2],
};
const R = { // 返す人
  ready:   [0,.93,0,     0,.30,  0,0,       -.12,1.04,.44,  .08,1.12,.50,  .42,.45,.75,   -.27,0,0,    .27,0,.02,   -.8,-.7,-.2],
  crouch:  [0,.76,-.05,  0,.56,  0,0,       -.12,.90,.50,   .08,.98,.56,   .42,.42,.78,   -.34,.02,-.02, .34,.02,.0, -.8,-.7,-.2],
  hop:     [0,.92,0,     0,.42,  0,0,       -.12,1.02,.48,  .08,1.10,.54,  .42,.42,.78,   -.34,.12,-.02, .34,.12,.0, -.8,-.7,-.2],
  backF:   [-.04,.80,0,  .02,.26, -1.1,-.75, -.66,1.10,-.22, .08,1.12,.42,  -.45,.75,-.45, -.42,0,-.06, .26,.02,.18, -.5,-.5,-.7],
  hitF:    [.0,.84,.12,  -.03,.24, .05,.0,   -.42,1.02,.46,  .36,1.12,.18,  -.97,.12,.2,   -.36,.06,-.1, .24,0,.34,  -.6,-.8,-.3],
  endF:    [.04,.90,.18, .02,.16, .95,.6,    .26,1.46,.34,   .26,1.24,.32,  .5,.4,-.75,    -.3,.2,-.04, .22,0,.34,   -.4,-.2,.8],
  backB:   [.04,.80,0,   -.02,.26, 1.15,.75, .42,1.04,-.02,  .50,1.10,-.1,  .45,.6,-.65,   -.24,.02,.2, .42,0,-.04,  -.5,-.8,.3],
  hitB:    [.0,.84,.12,  .03,.24, .25,.15,   .34,1.0,.46,    .42,1.02,.40,  .97,.12,.2,    -.22,0,.34, .36,.06,-.1,  -.6,-.8,.1],
  endB:    [-.04,.90,.18, 0,.14, -.85,-.55,  -.30,1.48,.30,  -.22,1.42,.32, -.55,.35,-.75, -.22,0,.34, .3,.2,-.04,   -.9,-.3,-.1],
};
const A = new Float32Array(KEYN), C = new Float32Array(KEYN);
function curve(P, keys, t, out) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)], d = k2[0] - k1[0], u = Math.max(0, Math.min(1, (t - k1[0]) / d)), u2 = u * u, u3 = u2 * u;
  const a = P[k0[1]], b = P[k1[1]], c = P[k2[1]], e = P[k3[1]], s1 = d / (k2[0] - k0[0] || d), s2 = d / (k3[0] - k1[0] || d);
  for (let j = 0; j < KEYN; j++) out[j] = (2 * u3 - 3 * u2 + 1) * b[j] + (u3 - 2 * u2 + u) * (c[j] - a[j]) * s1 + (3 * u2 - 2 * u3) * c[j] + (u3 - u2) * (e[j] - b[j]) * s2;
}
function apply(ac, o, clock) {
  const p = ac.p, br = Math.sin(clock * 2.6) * .005;
  p.hip.set(o[0], o[1] + br, o[2]); p.up.set(o[3], 1, o[4]); p.yaw = o[5]; p.hipYaw = o[6];
  p.hR.set(o[7], o[8] + br, o[9]); p.hL.set(o[10], o[11] + br, o[12]); p.rd.set(o[13], o[14], o[15]).normalize(); p.fR.set(o[16], o[17], o[18]); p.fL.set(o[19], o[20], o[21]); p.pR.set(o[22], o[23], o[24]);
}
// 走る足。体の上下も足に合わせる
function stride(p, phase, k) {
  const s = Math.sin(phase), c = Math.cos(phase), a = Math.min(1, Math.abs(k));
  p.fR.x += s * .30 * k; p.fL.x -= s * .30 * k; p.fR.y += Math.max(0, c) * .17 * a; p.fL.y += Math.max(0, -c) * .17 * a; p.hip.y += (Math.abs(s) * -.03) * a; p.up.x += k * .10;
}

const B = CFG.bounceTime, T0 = CFG.tossTime, B0 = -T0 - .62 - CFG.bounces * B;
export const START = B0 - .35;
export const bounceTimes = Array.from({ length: CFG.bounces }, (_, i) => B0 + (i + .5) * B);
const KEYS = [[START, 'ready'], [B0, 'bounce']];
for (let i = 0; i < CFG.bounces; i++) KEYS.push([B0 + (i + .5) * B, 'up'], [B0 + (i + 1) * B, 'bounce']);
KEYS.push([-T0 - .34, 'load'], [-T0, 'release'], [-.42, 'trophy'], [-.12, 'drop'], [0, 'contact'], [.26, 'follow'], [.8, 'after']);

export class Server extends Actor {
  constructor(model) { super(model, racketMesh(0xd9563c, 0xe9e6df)); this.hand = new THREE.Vector3(); this.reset(); }
  reset() { this.root.position.set(CFG.serverX, 0, CFG.serverZ); this.run = 0; this.swing = 0; }
  update(t, tx, ball, clock, dt) {
    curve(S, KEYS, t, A); apply(this, A, clock);
    const p = this.p, w = Math.max(0, 1 - Math.abs(t) / .13);
    p.hR.x += tx * w; p.up.x += tx * .22 * w; this.look.copy(ball);
    if (this.run) stride(p, clock * 12, this.run);
    if (this.swing) { p.hR.x += this.swing * .5; p.hR.z += .2 * this.swing; p.yaw += this.swing * .9; }
    this.solve(dt); this.hand.copy(this.handL).add(this.root.position); this.hand.y += .035; this.hand.z += .05; if (t < -T0) this.hand.y -= .03;
  }
  ball(t, tx, out) { // 打つ前の球の位置
    const h = this.hand;
    if (t < B0 || (t >= B0 + CFG.bounces * B && t < -T0)) return out.copy(h);
    if (t < -T0) { const u = ((t - B0) % B) / B, k = u < .5 ? 1 - (u * 2) ** 1.6 : 1 - (2 - u * 2) ** 1.6; return out.set(h.x + .02, .035 + Math.max(0, k) * (h.y - .035), h.z + .04); }
    const s = t + T0, r = this.root.position, x0 = r.x + .20, y0 = 1.86, z0 = r.z + .42, x1 = CFG.serverX + tx, vy = (CFG.contactY - y0 + 4.905 * T0 * T0) / T0;
    return out.set(x0 + (x1 - x0) * s / T0, y0 + vy * s - 4.905 * s * s, z0 + (CFG.contactZ - z0) * s / T0);
  }
}

const mixTo = (o, P, k) => { for (let j = 0; j < KEYN; j++) o[j] += (P[j] - o[j]) * k; };
const sm = u => (u = Math.max(0, Math.min(1, u)), u * u * (3 - 2 * u));

export class Player extends Actor {
  constructor(model) { super(model, racketMesh(0xe8e8e4, 0x1c1f24)); this.root.rotation.y = Math.PI; this.v = new THREE.Vector3(); this.reset(true); }
  reset(hard) { if (hard) this.root.position.set(CFG.eyeX, 0, CFG.playerZ); this.crouch = this.crouch || 0; this.away = 0; }
  // s: 今の1本。hit: 球を打つ位置（はじいた側）
  update(s, clock, dt, ball) {
    const r = this.root.position, t = s.t, arr = s.path.arrive;
    const low = s.down !== null && s.up === null && !s.hit ? 1 : 0; this.crouch += (low - this.crouch) * Math.min(1, dt * 11);
    A.set(R.ready); mixTo(A, R.crouch, sm(this.crouch));
    // 小さく跳ぶ
    const hop = s.up !== null || s.hit ? (s.hopT = (s.hopT || 0) + dt) : 0; if (hop > 0 && hop < .3 && s.down !== null) mixTo(A, R.hop, Math.sin(hop / .3 * Math.PI) * .9);
    let goal = CFG.eyeX, run = 0;
    const f = s.flick;
    if (f) {
      const side = f.side, hx = s.reachX; goal = hx - side * CFG.reach; const u = sm(s.lunge / CFG.moveTime), nx = s.fromX + (goal - s.fromX) * u; run = (nx - r.x) / Math.max(dt, .001) / 5; r.x = nx;
      const set = side > 0 ? ['ready', 'backF', 'hitF', 'endF', 'ready'] : ['ready', 'backB', 'hitB', 'endB', 'ready'];
      const lead = Math.max(.2, arr - f.sim), st = f.sim, keys = [[st, set[0]], [arr - Math.min(.13, lead * .4), set[1]], [arr, set[2]], [arr + .2, set[3]], [arr + .5, set[3]], [arr + 1.0, set[4]]];
      curve(R, keys, t, C); mixTo(A, C, sm((t - st) / .12));
    } else r.x += (goal - r.x) * Math.min(1, dt * 4);
    apply(this, A, clock); const p = this.p; p.gripL = !f || f.side < 0 ? .7 : 0;
    if (!f || f.side < 0 && t < arr + .1) { p.hL.copy(p.hR).addScaledVector(p.rd, .11); p.hL.x += .03; } // 左手を添える
    if (f) { // 打つ瞬間だけ、ラケットの面を球へ合わせる
      const w = Math.max(0, 1 - Math.abs(t - arr) / .1);
      if (w && s.contact) { this.v.set(-(s.contact.x - r.x), s.contact.y, -(s.contact.z - r.z)).addScaledVector(p.rd, -.5); p.hR.lerp(this.v, sm(w)); }
    }
    if (Math.abs(run) > .05) stride(p, clock * 15, -Math.max(-1, Math.min(1, run)));
    this.look.copy(ball); this.solve(dt);
  }
}

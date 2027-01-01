// 2人の動き。決めた姿勢の間をなめらかにつなぐ
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { Actor, racketMesh } from './actor.js';

// 腰3 体の傾き(横,前) 胸のひねり 腰のひねり 右手3 左手3 ラケットの向き3 右足3 左足3（足は床からの高さ） 右ひじの向き3
const KEYN = 25;
const S = { // 打つ人。正面がプラスz、右手はマイナスx
  ready:   [0,.90,0,     0,.20,  -.25,-.2,  -.13,1.06,.44,  .10,1.05,.46,  .35,.6,.7,     -.2,0,-.16,  .16,0,.18,  -.8,-.7,-.2],
  bounce:  [0,.86,.02,   .03,.40, -.45,-.4,  -.25,.92,.34,  .17,.86,.52,   -.1,.15,1,     -.18,0,-.22, .12,0,.2,   -.8,-.6,-.4],
  up:      [0,.88,.02,   .03,.34, -.45,-.4,  -.25,.94,.34,  .17,1.0,.52,   -.1,.15,1,     -.18,0,-.22, .12,0,.2,   -.8,-.6,-.4],
  hold:    [0,.88,.01,   .03,.30, -.35,-.3,  -.10,1.08,.40,  .06,1.10,.44,  .15,1,.55,     -.18,0,-.22, .12,0,.2,   -.9,-.5,-.3],
  rock:    [0,.90,.10,   .02,.16, -.60,-.5,  -.16,.96,.44,  .10,.98,.50,   -.05,.1,1,     -.16,.07,-.24, .11,0,.2, -.8,-.5,-.5],
  load:    [0,.90,-.06,  0,.12,  -.85,-.7,  -.38,.82,.10,   .17,.98,.42,   -.25,-.75,.45, -.16,0,-.24, .11,.05,.2, -.8,-.4,-.6],
  release: [.01,.90,.06, .03,0,  -1.15,-.85, -.60,.98,-.30, .20,1.80,.38,  -.55,-.1,-.75, -.15,0,-.24, .10,0,.2,   -.7,-.2,-.7],
  rise:    [.02,.85,.12, .01,-.12, -1.3,-.95, -.62,1.38,-.38, .16,2.02,.30, -.25,.75,-.55, -.14,.01,-.22, .10,0,.2, -.9,.0,-.5],
  trophy:  [.04,.73,.20, -.07,-.26, -1.4,-1.0, -.50,1.44,-.26, .14,1.96,.26, .12,.98,-.05, -.08,.07,-.10, .10,.05,.2, -1,-.15,-.3],
  drive:   [.04,.88,.25, .04,-.22, -1.05,-.5, -.46,1.52,-.20, .22,1.72,.36,  .22,.45,-.85, -.08,.11,-.06, .10,.09,.2, -1,.15,-.1],
  drop:    [.03,1.01,.29, .15,-.08, -.5,-.05, -.40,1.72,-.08, .24,1.42,.36, -.12,-.92,-.38, -.09,.18,-.06, .09,.15,.2, -1,.5,.15],
  snap:    [.03,1.08,.31, .20,.03, -.15,.15, -.27,2.06,.14,  .18,1.28,.32,  -.5,.25,-.82,  -.11,.24,-.08, .08,.20,.2, -1,.45,.1],
  contact: [.02,1.12,.33, .20,.12, .12,.25,  -.11,2.29,.42,  .12,1.20,.32,  .02,1,.14,     -.13,.30,-.12, .07,.22,.22, -.9,.3,0],
  pron:    [.02,1.09,.38, .14,.24, .38,.35,  .03,2.10,.72,   .12,1.14,.36,  .16,.45,.88,   -.14,.40,-.16, .07,.17,.30, -.9,.4,.1],
  follow:  [.02,.87,.56, 0,.56,  .85,.6,    .36,1.06,.90,   .16,1.10,.66,  .35,-.85,.15,  -.14,.58,-.16, .07,0,.62,  -.7,0,.6],
  wrap:    [.03,.86,.66, .02,.48, .95,.65,   .44,.92,.72,    .12,1.10,.74,  .45,-.55,-.70, -.16,.36,.16, .08,0,.66,  -.7,-.2,.6],
  step:    [0,.86,.78,   0,.32,  .45,.25,   .10,1.0,1.16,   .14,1.04,1.16, .5,.1,.6,      -.24,.02,.94, .14,0,.66,  -.8,-.6,0],
  after:   [0,.87,.80,   0,.26,  .1,.05,     -.14,1.03,1.22, .1,1.02,1.24,  .35,.6,.7,     -.26,0,.76,  .26,0,.82,   -.8,-.7,-.2],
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

// 打つまでの段取り。つく回数と、握り直す間の長さで変わる
const B = CFG.bounceTime, T0 = CFG.tossTime, E0 = -T0 - .62;
export function makePlan(cues = {}, pause = 0) {
  const n = CFG.bounces + (cues.bounce ? 1 : 0), from = E0 - pause - n * B, keys = [[from - .35, 'ready'], [from, 'bounce']];
  for (let i = 0; i < n; i++) keys.push([from + (i + .5) * B, 'up'], [from + (i + 1) * B, 'bounce']);
  if (pause) keys.push([E0 - pause + .22, 'hold'], [E0 - .04, 'hold']);
  // 足、腰、胸、腕、ラケットの順に動き出し、最後の0.1秒で一気に振る
  keys.push([-T0 - .46, 'rock'], [-T0 - .22, 'load'], [-T0, 'release'], [-.72, 'rise'], [-.38, 'trophy'], [-.20, 'drive'], [-.105, 'drop'], [-.045, 'snap'], [0, 'contact'], [.05, 'pron'], [.2, 'follow'], [.34, 'wrap'], [.62, 'step'], [1, 'after']);
  return { cues, n, from, pause, keys, start: from - .35, times: Array.from({ length: n }, (_, i) => from + (i + .5) * B), c0: E0 - pause, c1: E0 };
}
const inside = (p, t) => p.pause && t > p.c0 && t < p.c1 + .05 ? (t - p.c0) / (p.c1 + .05 - p.c0) : 0;   // しぐさの間の進み 0〜1

export class Server extends Actor {
  constructor(model, color = 0xd9563c) { super(model, racketMesh(color, 0xe9e6df)); this.plan = makePlan(); this.hand = new THREE.Vector3(); this.reset(); }
  reset() { this.root.position.set(CFG.serverX, 0, CFG.serverZ); this.run = 0; this.swing = 0; this.aside = 0; }
  update(t, tx, ball, clock, dt) {
    const pl = this.plan, q = inside(pl, t), c = pl.cues; curve(S, pl.keys, t, A); apply(this, A, clock);
    const p = this.p, w = Math.max(0, 1 - Math.abs(t) / .13);
    p.hR.x += tx * w; p.up.x += tx * .22 * w; this.look.copy(ball); if (this.aside) this.look.set(CFG.faceX * 2, 1.9, CFG.faceZ - 4);
    // 癖のしぐさ：握り直し（ラケットを2回まわす）、目をやる、口を結ぶ
    this.twirl = c.grip && q ? sm((q - .1) / .8) * Math.PI * 4 : 0; if (this.twirl) { p.hR.y += Math.sin(q * 25) * .025; p.hL.copy(p.hR).addScaledVector(p.rd, .14); }
    if (c.glance && q > .12 && q < .8) this.look.set(-7, 1.0, 8);
    if (!this.still) this.feel({ press: c.mouth && t < -.2 ? 1 : 0 }, dt, clock);
    if (this.run) stride(p, clock * 12, this.run);
    if (this.swing) { p.hR.x += this.swing * .5; p.hR.z += .2 * this.swing; p.yaw += this.swing * .9; }
    this.solve(dt); this.hand.copy(this.handL).add(this.root.position); this.hand.y += .035; this.hand.z += .05; if (t < -T0) this.hand.y -= .03;
  }
  ball(t, tx, out) { // 打つ前の球の位置
    const h = this.hand, B0 = this.plan.from;
    if (t < B0 || (t >= B0 + this.plan.n * B && t < -T0)) return out.copy(h);
    if (t < -T0) { const u = ((t - B0) % B) / B, k = u < .5 ? 1 - (u * 2) ** 1.6 : 1 - (2 - u * 2) ** 1.6; return out.set(h.x + .02, .035 + Math.max(0, k) * (h.y - .035), h.z + .04); }
    const s = t + T0, r = this.root.position, x0 = r.x + .20, y0 = 1.86, z0 = r.z + .42, x1 = CFG.serverX + tx, vy = (CFG.contactY - y0 + 4.905 * T0 * T0) / T0;
    return out.set(x0 + (x1 - x0) * s / T0, y0 + vy * s - 4.905 * s * s, z0 + (CFG.contactZ - z0) * s / T0);
  }
}

// 表情の小窓に映る、胸から上の相手
export class Face extends Actor {
  constructor(model) { super(model, new THREE.Group()); this.kick = null; }
  // m: 点と疑い。kick: 直前の1本への反応 {type, t}。cue: 今の1本 {plan, t}
  update(m, clock, dt, cue) {
    const k = m.doubt / CFG.doubtFull, up = (a, b) => Math.max(0, Math.min(1, (k - a) / (b - a))), q = this.kick, w = {}; let roll = 0, away = 0, eye = 0;
    const add = (o, n) => { if (n > 0) for (const f in o) w[f] = (w[f] || 0) + o[f] * n; };
    const span = (t, a, b, c, d) => sm((t - a) / (b - a)) * (1 - sm((t - c) / (d - c)));   // a〜bで立ち上がり、c〜dで消える
    // ふだんの気持ち
    if (!m.tell) add(FEEL.sure, 1);                       // 癖を直した後は、余裕の顔
    else { add(FEEL.doubt, up(.12, .5) * (1 - up(.6, .95) * .6)); add(FEEL.alarm, up(.55, .95)); roll = .17 * up(.15, .5); add(FEEL.calm, 1 - up(.1, .4)); }
    // 直前の1本への反応。驚いてから、思いが顔に出るまで少し遅れる
    if (q && (q.t += dt) < 2.2) {
      const t = q.t, keep = 1 - span(t, -.3, 0, 1.5, 2.1); for (const f in w) w[f] *= keep;
      if (q.lost) add(FEEL.shock, span(t, -.3, -.12, .15, .55));
      if (q.type === 'relief') { add(FEEL.breathe, span(t, -.1, .15, .45, .9)); add(FEEL.smile, span(t, .2, .6, 1.5, 2.1)); roll = -.05; }
      else if (q.type === 'doubt') { add(FEEL.doubt, span(t, .15, .5, 1.6, 2.1) * 1.05); roll = .24; }
      else if (q.type === 'team') { add(FEEL.alarm, span(t, .15, .45, 1.6, 2.1)); if (t > .35 && t < 1.8) { away = 1; w.side = .8; } roll = .05; }
      else if (q.lost) add(FEEL.sore, span(t, .1, .5, 1.3, 2));
      else { add(FEEL.breathe, span(t, -.1, .15, .4, .8)); add(FEEL.smile, span(t, .15, .5, 1.1, 1.9) * .6); }
    }
    if (cue) {
      const t = cue.t, c = cue.plan.cues;
      if (t < 0) { // 打つ前のしぐさ（癖の印）
        const p = inside(cue.plan, t); if (c.mouth) { w.press = 1; w.smile = w.frown = w.open = w.breath = 0; } if (c.glance && p > .12 && p < .8) { eye = 1; w.side = -1; }
      }
      add(FEEL.effort, span(t, -.12, -.02, .12, .5));     // 打つ瞬間は、だれでも力む
    }
    // 息と、目の細かい動き
    w.breath = (w.breath || 0) + .16 * Math.max(0, Math.sin(clock * 2.1)) * (w.press ? 0 : 1);
    if (clock > (this.dart || 0)) { this.dart = clock + .5 + Math.random() * 1.9; this.dx = (Math.random() - .5) * .34; }
    if (!eye && !away) w.side = (w.side || 0) + (this.dx || 0);
    this.feel(w, dt, clock); this.roll += (roll - this.roll) * Math.min(1, dt * 5);
    A.set(S.ready); A[4] = .06; A[5] = A[6] = -.18; A[8] = .9; A[11] = .9; apply(this, A, clock); this.gaze ||= new THREE.Vector3(0, 1.6, 4);
    this.gaze.lerp(eye ? tmp.set(-4, 1.35, 5) : away ? tmp.set(CFG.faceX, CFG.faceY, CFG.faceZ) : tmp.set(Math.sin(clock * .7) * .12, 1.6 + Math.sin(clock * .43) * .06, 4), Math.min(1, dt * (eye ? 12 : 6))); this.look.copy(this.gaze); this.solve(dt);
  }
}
// 気持ちごとの、顔の各部分の動き。左右を少しずらして、作り物らしさを消す
const FEEL = {
  calm: { browDn: .12, squint: .10 },
  sure: { smile: .34, browL: .3, browR: .12, squint: .28 },
  doubt: { browDn: .5, browR: .75, squint: .6, frown: .34 },
  alarm: { browDn: 1.0, browIn: .25, squint: .45, grit: .28, frown: .35 },
  shock: { browIn: .55, browL: .7, browR: .75, wide: 1, open: .34 },
  sore: { browDn: .7, browIn: .5, squint: .5, frown: .65 },
  smile: { smile: .8, browL: .28, browR: .22, squint: .18 },
  breathe: { breath: .9, browIn: .35, open: .10 },
  effort: { browDn: 1, squint: .8, grit: .55, frown: .6 },
};
const tmp = new THREE.Vector3();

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

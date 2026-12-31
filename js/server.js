// 相手の体。手と足の位置だけを決めて、ひじとひざは計算で出す（部品が少なく軽い）
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';

// 腰3 胸3 肩のひねり1 右手3 左手3 ラケットの向き3 右足3 左足3
const P = {
  ready:   [0,.9,0,       0,1.36,.08,  -.25, -.16,1.06,.42,  .1,1.04,.44,   .25,.55,.75,  -.24,.05,-.16, .2,.05,.14],
  bounce:  [0,.88,.02,    .02,1.31,.18, -.2, -.26,.98,.36,   .16,.84,.5,    -.1,.2,.9,    -.24,.05,-.16, .2,.05,.14],
  up:      [0,.89,.02,    .02,1.33,.15, -.2, -.26,.98,.36,   .16,1.0,.5,    -.1,.2,.9,    -.24,.05,-.16, .2,.05,.14],
  load:    [0,.88,.02,    0,1.34,.1,   -.45, -.36,.88,.1,    .16,.9,.46,    -.3,-.3,.6,   -.2,.05,-.18, .18,.05,.16],
  release: [0,.88,.06,    0,1.36,.02,  -.95, -.62,1.12,-.24, .14,1.74,.36,  -.5,.6,-.4,   -.16,.05,-.16, .16,.05,.18],
  trophy:  [.02,.76,.1,   .03,1.24,-.05,-1.1,-.42,1.5,-.24,  .15,1.8,.3,    .2,.95,.05,   -.12,.05,-.06, .15,.05,.2],
  drop:    [0,.95,.16,    .02,1.42,.1, -.4,  -.34,1.72,-.1,  .2,1.35,.36,   -.15,-.9,-.3, -.12,.1,-.04, .14,.06,.2],
  contact: [0,1.08,.24,   .03,1.56,.33, .3,  -.1,2.26,.4,    .18,1.15,.4,   -.02,1,.08,   -.12,.3,-.06, .1,.2,.16],
  follow:  [.02,.88,.5,   .06,1.24,.74, 1.0, .34,.84,.92,    .3,1.05,.62,   .5,-.5,-.3,   -.16,.42,-.12, .1,.05,.62],
  after:   [0,.88,.5,     0,1.34,.58,  -.1,  -.18,1.04,.92,  .1,1.02,.94,   .25,.55,.75,  -.26,.05,.4, .26,.05,.52],
};
const B = CFG.bounceTime, T0 = CFG.tossTime;
const B0 = -T0 - 0.62 - CFG.bounces * B;   // 最初に球をつく時刻
export const START = B0 - 0.35;
const KEYS = [[START, 'ready'], [B0, 'bounce']];
for (let i = 0; i < CFG.bounces; i++) KEYS.push([B0 + (i + .5) * B, 'up'], [B0 + (i + 1) * B, 'bounce']);
KEYS.push([-T0 - .34, 'load'], [-T0, 'release'], [-.46, 'trophy'], [-.13, 'drop'], [0, 'contact'], [.24, 'follow'], [.72, 'after']);

const N = P.ready.length, pose = new Float32Array(N);
function sample(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const k0 = KEYS[Math.max(0, i - 1)], k1 = KEYS[i], k2 = KEYS[i + 1], k3 = KEYS[Math.min(KEYS.length - 1, i + 2)];
  const d = k2[0] - k1[0], u = Math.max(0, Math.min(1, (t - k1[0]) / d)), u2 = u * u, u3 = u2 * u;
  const a = P[k0[1]], b = P[k1[1]], c = P[k2[1]], e = P[k3[1]], s1 = d / (k2[0] - k0[0] || d), s2 = d / (k3[0] - k1[0] || d);
  for (let j = 0; j < N; j++) {
    const m1 = (c[j] - a[j]) * s1, m2 = (e[j] - b[j]) * s2;
    pose[j] = (2 * u3 - 3 * u2 + 1) * b[j] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[j] + (u3 - u2) * m2;
  }
}

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), a = V(), b = V(), c = V(), d = V(), hip = V(), chest = V(), q = new THREE.Quaternion();

export function racketMesh(color, grip) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.TorusGeometry(.125, .012, 6, 22), new THREE.MeshLambertMaterial({ color }));
  frame.scale.y = 1.28; frame.position.y = .52;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 1.6;
  for (let i = 4; i < 64; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.moveTo(0, i); x.lineTo(64, i); x.stroke(); }
  const net = new THREE.Mesh(new THREE.CircleGeometry(.12, 20), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
  net.scale.y = 1.28; net.position.y = .52;
  const h = new THREE.Mesh(new THREE.CylinderGeometry(.016, .018, .4, 7), new THREE.MeshLambertMaterial({ color: grip }));
  h.position.y = .17; g.add(frame, net, h);
  return g;
}

export class Server {
  constructor() {
    const g = this.root = new THREE.Group();
    g.position.set(CFG.serverX, 0, CFG.serverZ);
    const M = c => new THREE.MeshLambertMaterial({ color: c });
    const skin = M(0xb87850), shirt = M(0xfff6e6), dark = M(0x23344a), hair = M(0x2a1a18), coral = M(0xf2553d), white = M(0xffffff);
    const add = (geo, mat, p = g) => { const m = new THREE.Mesh(geo, mat); p.add(m); return m; };
    // 長さ1の筒。使う時に伸ばす
    const limb = (r1, r2, mat) => { const m = add(new THREE.CylinderGeometry(r1, r2, 1, 9), mat); m.geometry.translate(0, .5, 0); return m; };
    this.torso = limb(.175, .125, shirt); this.torso.geometry.scale(1, 1, .68);
    this.shoulders = add(new THREE.SphereGeometry(.175, 12, 8), shirt); this.shoulders.scale.set(1.2, .5, .72);
    this.hips = add(new THREE.CylinderGeometry(.135, .2, .26, 12), dark); this.hips.scale.z = .75;
    this.neck = limb(.05, .055, skin);
    this.armR = [limb(.045, .062, shirt), limb(.032, .044, skin)];
    this.armL = [limb(.045, .062, shirt), limb(.032, .044, skin)];
    this.legR = [limb(.062, .092, skin), limb(.042, .062, skin)];
    this.legL = [limb(.062, .092, skin), limb(.042, .062, skin)];
    this.handR = add(new THREE.SphereGeometry(.045, 8, 6), skin); this.handL = add(new THREE.SphereGeometry(.045, 8, 6), skin);
    const ball = r => add(new THREE.SphereGeometry(r, 8, 6), skin);
    this.armR.push(ball(.045)); this.armL.push(ball(.045)); this.legR.push(ball(.062)); this.legL.push(ball(.062)); // ひじとひざ
    const shoe = new THREE.SphereGeometry(.07, 8, 6); shoe.scale(.8, .7, 1.7);
    this.footR = add(shoe, coral); this.footL = add(shoe, coral);
    const h = this.head = new THREE.Group(); g.add(h);
    add(new THREE.SphereGeometry(.125, 16, 12), skin, h).scale.set(.92, 1.1, .96);
    const cap = add(new THREE.SphereGeometry(.136, 16, 10, 0, 6.3, 0, 1.75), hair, h); cap.rotation.x = -.5; cap.position.y = .012;
    const bun = add(new THREE.SphereGeometry(.062, 10, 8), hair, h); bun.position.set(0, .1, -.13);
    const band = add(new THREE.TorusGeometry(.124, .016, 6, 20), coral, h); band.rotation.x = Math.PI / 2 - .16; band.position.y = .05;
    for (const s of [-1, 1]) {
      const w = add(new THREE.SphereGeometry(.021, 8, 6), white, h); w.position.set(s * .044, .008, .104); w.scale.z = .5;
      const e = add(new THREE.SphereGeometry(.013, 8, 6), hair, h); e.position.set(s * .042, .006, .114);
      const br = add(new THREE.BoxGeometry(.044, .008, .01), hair, h); br.position.set(s * .045, .04, .112); br.rotation.z = -s * .12;
    }
    const nose = add(new THREE.SphereGeometry(.013, 6, 5), skin, h); nose.position.set(0, -.022, .124);
    const mouth = add(new THREE.BoxGeometry(.038, .008, .01), M(0x8e3f38), h); mouth.position.set(0, -.062, .112);
    this.racket = racketMesh(0xf2553d, 0x23344a); g.add(this.racket);
    this.hand = V(); this.look = V(); this.yaw = 0; this.reset();
  }
  reset() { this.root.position.set(CFG.serverX, 0, CFG.serverZ); this.run = 0; this.swing = 0; }

  bone(m, p, r) { c.subVectors(r, p); const l = c.length(); m.position.copy(p); m.quaternion.setFromUnitVectors(UP, c.divideScalar(l || 1)); m.scale.y = l; }
  // 2本の骨。関節はpoleの向きへ曲がる
  ik(bones, from, to, l1, l2, px, py, pz) {
    d.subVectors(to, from); let l = d.length(); const max = (l1 + l2) * .999;
    if (l > max) { to.copy(from).addScaledVector(d, max / l); l = max; }
    d.normalize();
    const k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
    b.set(px, py, pz); b.addScaledVector(d, -b.dot(d)).normalize();
    b.multiplyScalar(h).addScaledVector(d, k).add(from);
    this.bone(bones[0], from, b); this.bone(bones[1], b, to); bones[2].position.copy(b);
  }

  // t: 打つ瞬間からの秒　tx: 打つ位置の横ずれ
  update(t, tx, ballWorld, clock) {
    sample(t);
    const p = pose, breathe = Math.sin(clock * 3) * .006;
    const w = Math.max(0, 1 - Math.abs(t) / .13);          // 打つ瞬間だけ、球へ手を合わせる
    hip.set(p[0], p[1] + breathe, p[2]); chest.set(p[3] + tx * .25 * w, p[4] + breathe, p[5]);
    let run = this.run;
    if (run) { hip.y += Math.abs(Math.sin(clock * 11)) * .05 - .03; chest.x += run * .1; }
    this.bone(this.torso, a.copy(hip).setY(hip.y - .02), chest);
    const yaw = p[6] + this.swing * 1.1;
    this.torso.rotateY(yaw * .7);
    this.shoulders.position.copy(chest); this.shoulders.rotation.y = yaw;
    this.hips.position.set(hip.x, hip.y - .05, hip.z); this.hips.rotation.y = yaw * .35;
    // 頭は球を追う
    this.head.position.set(chest.x + .01, chest.y + .24, chest.z + .02);
    this.bone(this.neck, chest, this.head.position);
    this.look.copy(ballWorld).sub(this.root.position).sub(this.head.position);
    const hy = Math.max(-1.1, Math.min(1.1, Math.atan2(this.look.x, this.look.z)));
    const hx = Math.max(-1.0, Math.min(.5, -Math.atan2(this.look.y, Math.hypot(this.look.x, this.look.z))));
    this.head.rotation.set(hx * .8, this.look.z > 0 ? hy : 0, 0, 'YXZ');

    const cs = Math.cos(yaw) * .2, sn = Math.sin(yaw) * .2;
    const hr = this.handR.position.set(p[7] + tx * w, p[8], p[9]), hl = this.handL.position.set(p[10], p[11], p[12]);
    if (this.swing) { hr.x += this.swing * .5; hr.z += .25 * this.swing; hr.y += .2 * this.swing; }
    this.ik(this.armR, a.set(chest.x - cs, chest.y + .02, chest.z + sn), hr, .33, .34, -.8, -.6, -.5);
    this.ik(this.armL, a.set(chest.x + cs, chest.y + .02, chest.z - sn), hl, .33, .34, .8, -.7, -.2);
    const fr = this.footR.position.set(p[16], p[17], p[18]), fl = this.footL.position.set(p[19], p[20], p[21]);
    if (run) {
      const s = Math.sin(clock * 11), k = Math.cos(clock * 11);
      fr.x += s * .3 * run; fl.x -= s * .3 * run; fr.y += Math.max(0, k) * .2; fl.y += Math.max(0, -k) * .2;
    }
    a.set(hip.x - .09, hip.y - .08, hip.z); this.ik(this.legR, a, fr, .43, .43, -.15, .1, 1);
    a.set(hip.x + .09, hip.y - .08, hip.z); this.ik(this.legL, a, fl, .43, .43, .15, .1, 1);
    this.racket.position.copy(hr);
    a.set(p[13], p[14], p[15]).normalize(); this.racket.quaternion.setFromUnitVectors(UP, a);
    this.hand.copy(hl).add(this.root.position); this.hand.y += .05; this.hand.z += .04;
  }

  // 打つ前の球の位置
  ball(t, tx, out) {
    const h = this.hand;
    if (t < B0 || (t >= B0 + CFG.bounces * B && t < -T0)) return out.copy(h);
    if (t < -T0) { // 床でつく
      const u = ((t - B0) % B) / B, k = u < .5 ? 1 - (u * 2) ** 1.6 : 1 - (2 - u * 2) ** 1.6;
      return out.set(h.x + .03, .035 + Math.max(0, k) * (h.y - .035), h.z + .05);
    }
    const s = t + T0, x0 = CFG.serverX + .14, y0 = 1.8, z0 = CFG.serverZ + .4, x1 = CFG.serverX + tx;
    const vy = (CFG.contactY - y0 + 4.905 * T0 * T0) / T0;
    return out.set(x0 + (x1 - x0) * s / T0, y0 + vy * s - 4.905 * s * s, z0 + (CFG.contactZ - z0) * s / T0);
  }
}
export const bounceTimes = Array.from({ length: CFG.bounces }, (_, i) => B0 + (i + .5) * B);

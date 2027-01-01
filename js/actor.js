// 人体のモデルと骨格。手足の位置と体の向きだけを受け取り、関節の角度は計算で出す
import * as THREE from '../vendor/three.module.min.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export async function fetchModel(url, onBytes) {
  const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status);
  const total = +res.headers.get('content-length') || 0, rd = res.body.getReader(), chunks = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onBytes(got, total); }
  const u = new Uint8Array(got); let o = 0; for (const c of chunks) { u.set(c, o); o += c.length; }
  return parse(u.buffer);
}
function parse(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let o = 4 + n; const take = (T, k) => { const a = new T(buf.slice(o, o + k * T.BYTES_PER_ELEMENT)); o += k * T.BYTES_PER_ELEMENT; return a; };
  const p = take(Uint16Array, h.v * 3), nr = take(Int8Array, h.v * 4), c = take(Uint8Array, h.v * 4), si = take(Uint8Array, h.v * 4), sw = take(Uint8Array, h.v * 4), ix = take(Uint16Array, h.i);
  const pos = new Float32Array(p.length); for (let i = 0; i < p.length; i++) { const k = i % 3; pos[i] = h.lo[k] + p[i] / 65535 * (h.hi[k] - h.lo[k]); }
    const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(tint(c, h), 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  if (h.faces) { // 表情
    const id = take(Uint16Array, h.fn), d = take(Int16Array, h.fn * 3 * h.faces.length);
    g.morphTargetsRelative = true; g.morphAttributes.position = h.faces.map((_, f) => { const a = new Float32Array(h.v * 3); for (let i = 0; i < h.fn; i++) for (let k = 0; k < 3; k++) a[id[i] * 3 + k] = d[(f * h.fn + i) * 3 + k] / 32767 * h.fs; return new THREE.BufferAttribute(a, 3); });
    g.morphAttributes.normal = creases(pos, ix, g.morphAttributes.position);
  }
  return { g, h, c };
}
// 表情で動いた所の、面の向きの変化。しわや頬の陰影になるので、少し強めにかける
function creases(pos, ix, moves) {
  const flat = p => {
    const n = new Float32Array(p.length);
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; }
    }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    return n;
  };
  const base = flat(pos);
  return moves.map(m => { const p = pos.map((x, i) => x + m.array[i]), n = flat(p); for (let i = 0; i < n.length; i++) n[i] = m.array[i - i % 3] || m.array[i - i % 3 + 1] || m.array[i - i % 3 + 2] ? (n[i] - base[i]) * 1.4 : 0; return new THREE.BufferAttribute(n, 3); });
}
const ZONE = { 40: 'hair', 80: 'top', 120: 'low', 160: 'band', 200: 'hair', 255: 'skin' };
// 部位ごとに色を替える。影の濃淡は残す
function tint(c, h, look = {}) {
  const k = {}, lin = new Uint16Array(c.length);
  for (const z in ZONE) { const n = look[ZONE[z]], b = h.base[ZONE[z]]; k[z] = n ? [0, 1, 2].map(i => parseInt(n.slice(i * 2, i * 2 + 2), 16) / 255 / b[i]) : null; }
  for (let i = 0; i < c.length; i += 4) { const z = c[i + 3], q = k[z]; for (let j = 0; j < 3; j++) lin[i + j] = Math.round(Math.min(1, c[i + j] / 255 * (q ? q[j] : 1)) ** 2.2 * 65535); lin[i + 3] = z >= 250 ? 65535 : 0; }
  return lin;
}
// 同じ体から、色や持ち物の違う別の人を作る
export function variant({ g, h, c }, look) {
  const v = new THREE.BufferGeometry(), a = g.index.array, off = new Set((look.drop || []).map(d => ({ band: 160, tail: 200 })[d]));
  for (const k in g.attributes) v.setAttribute(k, g.attributes[k]); v.setAttribute('color', new THREE.BufferAttribute(tint(c, h, look), 4, true)); v.morphAttributes = g.morphAttributes; v.morphTargetsRelative = true;
  if (off.size) { const out = []; for (let i = 0; i < a.length; i += 3) if (!off.has(c[a[i] * 4 + 3])) out.push(a[i], a[i + 1], a[i + 2]); v.setIndex(out); } else v.setIndex(g.index);
  return { g: v, h, c };
}

// 胸から上だけの形。表情の小窓に使う
export function bust({ g, h }) {
  const b = new THREE.BufferGeometry(), up = new Set(['spine3', 'neck', 'head', 'claL', 'claR', 'uaL', 'uaR', 'tail'].map(n => h.bones.indexOf(n))), si = g.attributes.skinIndex, p = g.attributes.position, a = g.index.array, out = [];
  for (const k in g.attributes) b.setAttribute(k, g.attributes[k]); b.morphAttributes = g.morphAttributes; b.morphTargetsRelative = true;
  for (let i = 0; i < a.length; i += 3) if (up.has(si.getX(a[i])) && p.getY(a[i]) > 1.2) out.push(a[i], a[i + 1], a[i + 2]);
  b.setIndex(out); return { g: b, h };
}

export function racketMesh(color, grip) {
  const g = new THREE.Group(), std = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const fr = new THREE.TorusGeometry(.128, .0095, 8, 32); fr.scale(1, 1.28, 1.25); fr.translate(0, .5, 0);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d'); x.strokeStyle = '#fffbe8'; x.lineWidth = 1.5;
  for (let i = 4; i < 128; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
  const st = new THREE.CircleGeometry(.123, 28); st.scale(1, 1.28, 1); st.translate(0, .5, 0);
  g.add(new THREE.Mesh(fr, std(color, .35)));
  g.add(new THREE.Mesh(st, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: .7, side: THREE.DoubleSide, depthWrite: false })));
  const rod = (x1, y1, x2, y2, r) => { const l = Math.hypot(x2 - x1, y2 - y1), q = new THREE.CylinderGeometry(r, r, l, 7); q.rotateZ(-Math.atan2(x2 - x1, y2 - y1)); q.translate((x1 + x2) / 2, (y1 + y2) / 2, 0); return new THREE.Mesh(q, std(color, .35)); };
  g.add(rod(0, .14, -.062, .355, .008), rod(0, .14, .062, .355, .008));
  const h = new THREE.CylinderGeometry(.0165, .0175, .24, 8); h.translate(0, .03, 0); g.add(new THREE.Mesh(h, std(grip, .8)));
  g.children[0].castShadow = g.children[4].castShadow = true;
  return g;
}

// 2つの向き（主と従）から回転を作る
const m1 = new THREE.Matrix4(), e1 = V(), e2 = V(), e3 = V(), qa = Q(), qb = Q();
function frame(dir, side, out) { e1.copy(dir).normalize(); e3.crossVectors(e1, side).normalize(); e2.crossVectors(e3, e1); m1.makeBasis(e1, e2, e3); return out.setFromRotationMatrix(m1); }

const T = { a: V(), b: V(), c: V(), d: V(), e: V(), h: V(), s: V(), w: V(), hinge: V() }, UP = new THREE.Vector3(0, 1, 0);

const RATE = { side: 30, wide: 20, squint: 14, browIn: 13, browDn: 12, browL: 13, browR: 11, open: 13, grit: 16, press: 9, smile: 6, frown: 7, breath: 6 };

export class Actor {
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); this.root.removeFromParent(); this.racket.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); }
  constructor({ g, h }, racket) {
    this.faces = h.faces || [];
    this.root = new THREE.Group();
    this.N = h.bones; const ix = this.ix = {}; h.bones.forEach((b, i) => { ix[b] = i; });
    this.r = h.joints.map(j => new THREE.Vector3(...j));
    this.bones = this.r.map(p => { const b = new THREE.Bone(); b.position.copy(p); this.root.add(b); return b; });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.FrontSide });
    // 肌だけ少し艶を出し、光の回り込みで赤みを足す
    mat.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.86,.5,vColor.a);')
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb*vec3(.16,.05,.03)*vColor.a*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);\ndiffuseColor.a=1.;\n#include <opaque_fragment>');
    };
    this.mesh = new THREE.SkinnedMesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    const inv = this.r.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    this.root.add(this.mesh); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4());
    this.racket = racket; this.root.add(racket); this.roll = 0; this.nextBlink = 1; this.blinkT = 1;
    // 休んだ姿勢での長さと向き
    const R = this.r, d = (a, b) => R[ix[b]].clone().sub(R[ix[a]]);
    this.limb = {};
    for (const S of 'LR') {
      const grip = new THREE.Vector3(...h.grip[S]), up = d('ua' + S, 'fa' + S), lo = grip.clone().sub(R[ix['fa' + S]]), th = d('th' + S, 'ca' + S), sh = d('ca' + S, 'ft' + S);
      const hz = new THREE.Vector3(0, 0, 1), arm = (dir, pole) => { const hi = new THREE.Vector3().crossVectors(dir, pole).normalize(); return frame(dir, hi, Q()).invert(); };
      const back = new THREE.Vector3(0, 0, -1);
      const sg = S === 'L' ? 1 : -1, across = new THREE.Vector3(0, 0, 1), f0 = lo.clone().normalize(), g0 = across.addScaledVector(f0, .65).normalize(); // 握りは手のひらを斜めに通る
      this.limb[S] = { l1: up.length(), l2: lo.length(), q1: arm(up, back), q2: arm(lo, back), t1: th.length(), t2: sh.length(), k1: arm(th, hz), k2: arm(sh, hz), hand: frame(g0, f0, Q()).invert(), sg };
    }
    this.twirl = 0; this.look = V(); this.p = { hip: V(), up: V(), yaw: 0, hipYaw: 0, hR: V(), hL: V(), rd: V(), fR: V(), fL: V(), pR: new THREE.Vector3(-.7, -.6, -.6), pL: new THREE.Vector3(.7, -.6, -.6), gripL: 0 };
    this.tail = new THREE.Vector3(0, -1, 0); this.tv = V(); this.handL = V(); this.handR = V(); this.lookQ = Q(); this.ankle = R[ix.ftL].y;
  }
  set(b, pos, q) { const o = this.bones[this.ix[b]]; o.position.copy(pos); o.quaternion.copy(q); }
  // 親の回転に乗せて次の関節を置く
  chain(par, b, q) { const P = this.bones[this.ix[par]], o = this.bones[this.ix[b]]; o.position.copy(this.r[this.ix[b]]).sub(this.r[this.ix[par]]).applyQuaternion(P.quaternion).add(P.position); o.quaternion.copy(q); }
  ik(from, to, l1, l2, pole, i1, i2, b1, b2) {
    const t = T; t.d.subVectors(to, from); let l = t.d.length(); const mx = (l1 + l2) * .998;
    if (l > mx) { to.copy(from).addScaledVector(t.d, mx / l); l = mx; } l = Math.max(l, Math.abs(l1 - l2) + .01); t.d.normalize();
    const k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
    t.e.copy(pole).addScaledVector(t.d, -pole.dot(t.d)).normalize(); t.hinge.crossVectors(t.d, t.e).normalize();
    t.e.multiplyScalar(h).addScaledVector(t.d, k).add(from);
    t.a.subVectors(t.e, from); this.set(b1, from, frame(t.a, t.hinge, qa).multiply(i1));
    t.a.subVectors(to, t.e); this.set(b2, t.e, frame(t.a, t.hinge, qa).multiply(i2));
  }
  // 表情。want: 顔の部分ごとの動き。目、眉、口の順に遅れて動き、戻りはゆっくり。まばたきは自分でする
  feel(want, dt, clock) {
    const m = this.mesh.morphTargetInfluences; if (!m) return;
    const turn = Math.abs((want.side || 0) - (this.was || 0)) > .5; this.was = want.side || 0;   // 大きく目を動かす時は、まばたきが入る
    if (clock > this.nextBlink || (turn && this.blinkT > .4)) { this.blinkT = 0; this.nextBlink = clock + (Math.random() < .18 ? .28 : 1.6 + Math.random() * 3.2); } this.blinkT += dt;
    const b = this.blinkT, lid = b < .07 ? b / .07 : Math.max(0, 1 - (b - .09) / .15);   // 閉じる方が速い
    this.faces.forEach((f, i) => { if (f === 'blink') { m[i] = Math.min(1, lid); return; } const to = Math.max(-1, Math.min(1.1, want[f] || 0)), v = RATE[f] || 8; m[i] += (to - m[i]) * Math.min(1, dt * (Math.abs(to) < Math.abs(m[i]) ? v * .55 : v)); });
  }
  solve(dt) {
    const p = this.p, B = this.bones, ix = this.ix, t = T;
    // 胴：腰と胸の向きの間を、背骨に分ける
    const tilt = (up, yaw, k, out) => { t.a.copy(up).normalize(); t.a.lerp(UP, 1 - k).normalize(); qa.setFromUnitVectors(UP, t.a); return out.copy(qa).multiply(qb.setFromAxisAngle(UP, yaw)); };
    const qp = this.qp ||= Q(), qc = this.qc ||= Q(), qs = this.qs ||= Q();
    tilt(p.up, p.hipYaw, .45, qp); tilt(p.up, p.yaw, 1.15, qc);
    this.set('pelvis', p.hip, qp); this.chain('pelvis', 'spine1', qs.slerpQuaternions(qp, qc, .3)); this.chain('spine1', 'spine2', qs.slerpQuaternions(qp, qc, .65)); this.chain('spine2', 'spine3', qc);
    this.chain('spine3', 'neck', qc); this.chain('neck', 'head', qc);
    // 頭は見る物を追う
    t.a.copy(this.look).sub(this.root.position); if (this.root.rotation.y) { t.a.x *= -1; t.a.z *= -1; } t.a.sub(B[ix.head].position).normalize();
    t.b.set(0, 0, 1).applyQuaternion(qc); const yc = Math.atan2(t.b.x, t.b.z); let dy = Math.atan2(t.a.x, t.a.z) - yc; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const yh = yc + clamp(dy, -1.15, 1.15), ph = clamp(-Math.asin(clamp(t.a.y, -1, 1)), -.95, .55);
    qs.setFromAxisAngle(UP, yh).multiply(qb.setFromAxisAngle(t.b.set(1, 0, 0), ph)).multiply(qb.setFromAxisAngle(t.b.set(0, 0, 1), this.roll)); this.lookQ.slerp(qs, Math.min(1, dt * 14));
    B[ix.neck].quaternion.slerpQuaternions(qc, this.lookQ, .4); this.chain('neck', 'head', this.lookQ);
    // 束ねた髪は遅れて揺れる
    this.chain('head', 'tail', this.lookQ); t.a.set(0, -1, 0).applyQuaternion(this.lookQ).lerp(t.b.set(0, -1, 0), .5); t.c.copy(B[ix.tail].position).add(this.root.position);
    if (this.last && dt > 0) { this.tv.addScaledVector(t.d.subVectors(this.last, t.c), 5).addScaledVector(t.d.subVectors(t.a, this.tail), dt * 90).multiplyScalar(Math.exp(-dt * 7)); this.tail.addScaledVector(this.tv, dt).normalize(); if (this.tv.length() > 6) this.tv.setLength(6); }
    (this.last ||= V()).copy(t.c); qa.setFromUnitVectors(t.b.set(0, -1, 0).applyQuaternion(this.lookQ), this.tail); B[ix.tail].quaternion.copy(qa.multiply(this.lookQ));
    // 腕と手
    for (const S of ['R', 'L']) {
      const L = this.limb[S], hand = S === 'R' ? p.hR : p.hL, sg = L.sg;
      this.chain('spine3', 'cla' + S, qc); this.chain('cla' + S, 'ua' + S, qc); t.s.copy(B[ix['ua' + S]].position);
      t.a.subVectors(hand, t.s).normalize(); const lift = clamp((t.a.y + .1) * .5, 0, .5), fwd = clamp(t.a.z * .25, -.2, .3); // 腕を上げると肩も上がる
      qs.setFromAxisAngle(t.b.set(0, 0, 1).applyQuaternion(qc), sg * lift).multiply(qb.setFromAxisAngle(t.b.set(0, 1, 0).applyQuaternion(qc), -sg * fwd)).multiply(qc);
      B[ix['cla' + S]].quaternion.copy(qs); this.chain('cla' + S, 'ua' + S, qs); t.s.copy(B[ix['ua' + S]].position);
      const pole = this.pw ||= V(); pole.copy(S === 'R' ? p.pR : p.pL).applyQuaternion(qc);
      t.w.copy(hand); this.ik(t.s, t.w, L.l1, L.l2, pole, L.q1, L.q2, 'ua' + S, 'fa' + S);
      (S === 'R' ? this.handR : this.handL).copy(t.w);
      const fa = B[ix['fa' + S]]; this.chain('fa' + S, 'ha' + S, fa.quaternion);
      if (S === 'R' || p.gripL) { // ラケットの向きに手首を合わせる。曲がりすぎは止める
        t.a.subVectors(t.w, fa.position).normalize(); t.b.copy(p.rd).normalize(); if (Math.abs(t.b.dot(t.a)) > .97) t.a.y += .3;
        frame(t.b, t.a, qs).multiply(L.hand); const ang = fa.quaternion.angleTo(qs), k = Math.min(1, 1.15 / (ang || 1)) * (S === 'R' ? 1 : p.gripL);
        B[ix['ha' + S]].quaternion.slerpQuaternions(fa.quaternion, qs, k);
      }
    }
    // ラケットは、実際の手のひらの位置に付ける
    t.a.subVectors(this.handR, B[ix.haR].position); const wl = t.a.length(); t.b.subVectors(B[ix.haR].position, B[ix.faR].position).normalize();
    this.racket.position.copy(this.handR); t.a.copy(p.rd).normalize(); t.c.subVectors(this.handR, B[ix.faR].position).normalize(); t.c.addScaledVector(t.a, -t.c.dot(t.a)); if (t.c.lengthSq() < .001) t.c.set(1, 0, 0); t.c.normalize();
    t.d.copy(p.face || t.c); t.d.addScaledVector(t.a, -t.d.dot(t.a)).normalize(); t.e.crossVectors(t.a, t.d); m1.makeBasis(t.e, t.a, t.d); this.racket.quaternion.setFromRotationMatrix(m1); if (this.twirl) this.racket.quaternion.multiply(qb.setFromAxisAngle(UP, this.twirl));
    // 足
    for (const S of ['R', 'L']) {
      const L = this.limb[S], f = S === 'R' ? p.fR : p.fL; this.chain('pelvis', 'th' + S, qp); t.s.copy(B[ix['th' + S]].position); t.w.copy(f); t.w.y = Math.max(t.w.y, 0) + this.ankle;
      const pole = this.pw; pole.set(L.sg * .22, .05, 1).applyQuaternion(qb.setFromAxisAngle(UP, p.hipYaw * .8));
      this.ik(t.s, t.w, L.t1, L.t2, pole, L.k1, L.k2, 'th' + S, 'ca' + S);
      const lift = clamp(f.y * 3.2, 0, .95); qs.setFromAxisAngle(UP, p.hipYaw * .8 + L.sg * .18).multiply(qb.setFromAxisAngle(t.b.set(1, 0, 0), lift)); this.set('ft' + S, t.w, qs);
    }
  }
}

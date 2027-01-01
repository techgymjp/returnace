// 背中まで届く長い髪。頭の帯の下から垂らし、芯の鎖だけを計算して揺らす
import * as THREE from '../vendor/three.module.min.js';

const H = 1 / 120, COLS = 45, HEAD = 5, LINKS = 9, STEP = .047, ROWS = HEAD + LINKS;
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion(), qi = new THREE.Quaternion();
const rnd = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const mix = (x, y, k) => x + (y - x) * k, sm = k => (k = Math.max(0, Math.min(1, k)), k * k * (3 - 2 * k));
// 頭の丸みに沿う部分：高さ、横の半径、後ろの半径（頭の中心 z=.05 から）
const SCALP = [[1.765, .092, .122], [1.728, .106, .144], [1.69, .112, .152], [1.65, .117, .159], [1.61, .121, .165]];

export class LongHair {
  constructor(actor, color) {
    this.actor = actor; const n = ROWS * COLS, col = new Float32Array(n * 3), ix = [], root = new THREE.Color(color).multiplyScalar(.6), tip = new THREE.Color(color).lerp(new THREE.Color(0xfff0c8), .3), k = new THREE.Color();
    this.pos = new Float32Array(n * 3);
    // 毛束：列ごとに、膨らみ、長さ、明るさを変える
    this.lock = Array.from({ length: COLS }, (_, i) => { const w = i / (COLS - 1) * 11.5, f = w % 1, id = Math.floor(w); return { puff: Math.sin(f * Math.PI) ** .7, id, tone: .78 + .3 * rnd(id + 9) + .22 * (rnd(i) - .5), len: 1 - .13 * rnd(id + 31) - .05 * Math.abs(f - .5) }; });
    for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
      const o = this.lock[i], u = i / (COLS - 1) * 2 - 1, t = r / (ROWS - 1), shade = o.tone * (.56 + .44 * o.puff) * (1 - .22 * Math.abs(u) ** 3);
      k.copy(root).lerp(tip, sm(t * 1.5 + .25)).multiplyScalar(shade); k.toArray(col, (r * COLS + i) * 3);
      if (r < ROWS - 1 && i < COLS - 1) { const p = r * COLS + i; ix.push(p, p + COLS, p + 1, p + 1, p + COLS, p + COLS + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    actor.root.add(this.mesh); this.p = Array.from({ length: LINKS }, V); this.o = Array.from({ length: LINKS }, V); this.at = V(); this.ready = false; this.w = V();
  }
  // 体を動かした後に呼ぶ。鎖は世界の座標で持つので、走ると遅れて付いてくる
  update(dt) {
    const A = this.actor, B = A.bones, I = A.ix, hd = B[I.head], ch = B[I.spine3], R = A.r, root = A.root, flip = root.rotation.y ? -1 : 1;
    const world = v => { v.x = v.x * flip + root.position.x; v.y += root.position.y; v.z = v.z * flip + root.position.z; return v; }, local = v => { v.x = (v.x - root.position.x) * flip; v.y -= root.position.y; v.z = (v.z - root.position.z) * flip; return v; };
    const onHead = (x, y, z, out) => out.set(x, y, z).sub(R[I.head]).applyQuaternion(hd.quaternion).add(hd.position), inv = qi.copy(ch.quaternion).invert();
    const keep = (v, side, gap) => {
      v.sub(ch.position).applyQuaternion(inv); const y = v.y + R[I.spine3].y, back = -R[I.spine3].z - mix(.128, .095, sm((y - 1.47) / .13)) - gap; let hit = 0;
      if (v.z > back) { v.z = back; hit = 1; } if (Math.abs(v.x) > side) { v.x = Math.sign(v.x) * side; hit = 1; }
      v.applyQuaternion(ch.quaternion).add(ch.position); return hit;
    };
    const S4 = SCALP[HEAD - 1]; world(onHead(0, S4[0], .05 - S4[2], a)); const P = this.p, O = this.o;
    const at = this.at;
    if (!this.ready || at.distanceTo(a) > 1.2) { P.forEach((p, i) => { p.copy(a); p.y -= STEP * (i + 1); O[i].copy(p); }); at.copy(a); this.ready = true; }
    // コマ数が落ちても同じ動きになるよう、決まった刻みで進める
    this.rest = Math.min(.1, (this.rest || 0) + dt); const n = Math.floor(this.rest / H); this.rest -= n * H; const from = d.copy(at);
    for (let s = 1; s <= n; s++) {
      at.lerpVectors(from, a, s / n);
      for (let i = 0; i < LINKS; i++) { const p = P[i]; b.copy(p).sub(O[i]).multiplyScalar(.955); if (b.length() > .03) b.setLength(.03); O[i].copy(p); p.add(b); p.y -= 9.8 * H * H; }
      for (let k = 0; k < 4; k++) for (let i = 0; i < LINKS; i++) {
        const u = i ? P[i - 1] : at, p = P[i]; b.subVectors(p, u); const l = b.length() || 1; if (i) { b.multiplyScalar((l - STEP) / l * .5); p.sub(b); u.add(b); } else p.copy(u).addScaledVector(b, STEP / l);
        if (i) { const w = i > 1 ? P[i - 2] : at; b.subVectors(p, w); const e = b.length() || 1; if (e < STEP * 1.8) p.addScaledVector(b, (STEP * 1.8 - e) / e * .7); }   // 折りたたまれない
        if (keep(local(c.copy(p)), .09, .022)) p.copy(world(c));   // 背中より内側へ入らない
      }
    }
    for (let i = 0; i < LINKS; i++) { const u = i ? P[i - 1] : at, p = P[i]; b.subVectors(p, u); const l = b.length(); if (l > STEP * 1.06) p.copy(u).addScaledVector(b, STEP * 1.06 / l); }   // 伸びない
    // 芯の鎖に沿って面を張る
    const X = this.pos, put = (r, i, v) => { const o = (r * COLS + i) * 3; X[o] = v.x; X[o + 1] = v.y; X[o + 2] = v.z; };
    for (let r = 0; r < HEAD; r++) { const [y, w, z] = SCALP[r]; for (let i = 0; i < COLS; i++) { const o = this.lock[i], ang = (i / (COLS - 1) * 2 - 1) * 1.75, f = 1 + (.008 + .035 * r / HEAD) * o.puff; onHead(Math.sin(ang) * w * f, y, .05 - Math.cos(ang) * z * f, d); if (r > 2 && Math.abs(ang) < 1) keep(d, 1, .012 + .01 * o.puff); put(r, i, d); } }
    for (let j = 0; j < LINKS; j++) {
      const r = HEAD + j, t = (j + 1) / LINKS, p = local(c.copy(P[j])), wide = mix(.122, .137, sm(t * 2)) * (1 - .3 * sm((t - .45) / .55)), deep = mix(.155, .018, sm(t * 1.7));
      q.slerpQuaternions(hd.quaternion, ch.quaternion, sm(t * 1.6));
      for (let i = 0; i < COLS; i++) {
        const o = this.lock[i], u = i / (COLS - 1) * 2 - 1, e = Math.sin(u * Math.PI / 2), wave = Math.sin(t * 7 + o.id * 1.9) * .006 * t;
        d.set(e * wide + wave, (1 - o.len) * STEP * LINKS * t * 1.6 - (1 - u * u) * .03 * t, deep * (1 - Math.cos(u * 1.5)) - .016 * o.puff - .004).applyQuaternion(q).add(p); put(r, i, d);
      }
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  }
}

// 襟足にかかる、長めの短髪。つむじから生やし、頭に固定する（揺らさない）
import * as THREE from '../vendor/three.module.min.js';

const COLS = 161, ROWS = 18, TOP = 1.889;
const rnd = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const mix = (a, b, k) => a + (b - a) * k, sm = k => (k = Math.max(0, Math.min(1, k)), k * k * (3 - 2 * k));
// 頭の丸みに沿う形：高さ、横の半径、後ろの半径（頭の中心 z=.05 から）
const SHAPE = [[TOP, .002, .002], [1.886, .030, .034], [1.877, .055, .064], [1.858, .079, .096], [1.832, .096, .119], [1.80, .106, .136], [1.76, .111, .145], [1.72, .112, .149], [1.69, .111, .149], [1.65, .110, .145], [1.61, .102, .131], [1.57, .091, .116], [1.54, .085, .110]];
const shape = y => { let i = 0; while (i < SHAPE.length - 2 && y < SHAPE[i + 1][0]) i++; const a = SHAPE[i], b = SHAPE[i + 1], k = (a[0] - y) / (a[0] - b[0]); return [mix(a[1], b[1], k), mix(a[2], b[2], k)]; };

// 下の段は襟足まで、上の段は耳の下まで。重ねて段をつける
function layer(pos, col, ix, color, { end, side, out, locks, seed }) {
  const base = pos.length / 3, root = new THREE.Color(color).multiplyScalar(.55), tip = new THREE.Color(color).lerp(new THREE.Color(0xfff0c8), .25), k = new THREE.Color();
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
    const w = i / (COLS - 1) * locks, f = w % 1, id = Math.floor(w) + seed, puff = .72 * Math.sin(f * Math.PI) ** .7 + .28 * Math.abs(Math.sin(w * Math.PI * 3.3 + seed)), u = i / (COLS - 1) * 2 - 1, t = r / (ROWS - 1);
    const low = mix(end, side, sm((Math.abs(u) - .45) / .5)) + .030 * (rnd(id) - .5) + .022 * (1 - puff), y = TOP - (TOP - low) * t ** 1.35;   // 毛先は毛束ごとに、とがらせて長さを変える
    const [x, z] = shape(y), wave = .035 * Math.sin(t * 5 + id * 2.3) * t, ang = wave + u * mix(2.9, 1.72, sm((1.875 - y) / .11)) + .05 * (rnd(id + 7) - .5) * t + .35 * (1 - sm(t * 2.2)), g = 1 + (out + .04 * puff * (.6 + .8 * rnd(id + 21))) * sm(t * 2.5) - .05 * sm((t - .75) / .25);
    pos.push(Math.sin(ang) * x * g, y, .05 - Math.cos(ang) * z * g);
    k.copy(root).lerp(tip, sm(t * 1.2 + .25)).multiplyScalar((.78 + .32 * rnd(id + 9)) * (.55 + .45 * puff) * (.95 + .1 * rnd(i + seed))); col.push(k.r, k.g, k.b);
    if (r < ROWS - 1 && i < COLS - 1) { const p = base + r * COLS + i; ix.push(p, p + COLS, p + 1, p + 1, p + COLS, p + COLS + 1); }
  }
}
export function shortHair(actor, color) {
  const pos = [], col = [], ix = [], g = new THREE.BufferGeometry();
  layer(pos, col, ix, color, { end: 1.552, side: 1.615, out: 0, locks: 21, seed: 3 });
  layer(pos, col, ix, color, { end: 1.625, side: 1.655, out: .075, locks: 17, seed: 40 });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
  const head = actor.ix.head, r = actor.r[head]; g.translate(-r.x, -r.y, -r.z);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide })); m.castShadow = true; actor.bones[head].add(m);
}

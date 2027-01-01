import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';

const C = { wall: 0x1d2c35, line: 0xf4f1e8 };

function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// 板をまとめて1つの形にする（描く回数を減らす）
function quads(list) {
  const pos = [], idx = [];
  for (const [x, y, z, w, d] of list) {
    const n = pos.length / 3; pos.push(x - w / 2, y, z - d / 2, x + w / 2, y, z - d / 2, x + w / 2, y, z + d / 2, x - w / 2, y, z + d / 2);
    idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

const load = (url, srgb = true) => new Promise((ok, ng) => new THREE.TextureLoader().load(url, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ng));

export async function build(canvas) {
  const touch = matchMedia('(pointer: coarse)').matches;
  const [courtT, grainT, peopleT, wallT, skyT] = await Promise.all([load('assets/court.webp'), load('assets/grain.webp', false), load('assets/people.webp'), load('assets/wall.webp'), load('assets/sky.webp')]);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .92; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  let dpr = Math.min(devicePixelRatio || 1, touch ? CFG.dprTouch : CFG.dprMouse);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .3, 160);
  scene.background = new THREE.Color(0xa9c0d6);
  scene.add(new THREE.HemisphereLight(0xd8e4f2, 0xa98a76, 2.3));
  const sun = new THREE.DirectionalLight(0xffe8cb, 3.0); sun.position.set(-11, 15, 11); scene.add(sun); scene.add(sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(CFG.shadowSize, CFG.shadowSize); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
  Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 40 });
  const still = m => { m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m); return m; };
  const flat = (geo, color, y = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color })); m.position.y = y; return still(m); };

  // 地面。遠くの色むらと、近くの粒を重ねる
  const an = Math.min(8, r.capabilities.getMaxAnisotropy()); courtT.anisotropy = grainT.anisotropy = an; grainT.wrapS = grainT.wrapT = THREE.RepeatWrapping;
  const gm = new THREE.MeshLambertMaterial({ map: courtT });
  gm.onBeforeCompile = s => { s.uniforms.grain = { value: grainT }; s.fragmentShader = 'uniform sampler2D grain;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat gr=texture2D(grain,vMapUv*vec2(30.,53.)).g*.6+texture2D(grain,vMapUv*vec2(7.3,13.1)).g*.4;diffuseColor.rgb*=.62+.76*gr;'); };
  const gg = new THREE.PlaneGeometry(36, 64); gg.rotateX(-Math.PI / 2); const ground = still(new THREE.Mesh(gg, gm)); ground.receiveShadow = true;
  const L = .05, w = 10.97 / 2, s = 8.23 / 2, b = 11.885, v = 6.4;
  const lines = flat(quads([[0, 0, -b, 11.02, .1], [0, 0, b, 11.02, .1], [-w, 0, 0, L, 23.77], [w, 0, 0, L, 23.77], [-s, 0, 0, L, 23.77], [s, 0, 0, L, 23.77],
    [0, 0, -v, 8.23, L], [0, 0, v, 8.23, L], [0, 0, 0, L, 12.8], [0, 0, -b + .15, L, .2], [0, 0, b - .15, L, .2]]), C.line, .006);
  lines.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(lines.geometry.attributes.position.count * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); lines.receiveShadow = true;

  // ネット：中央が少し低い
  const sag = x => 1.07 - .156 * (1 - Math.min(1, Math.abs(x) / 6.4) ** 1.4), nt = tex(64, 64, (x, W, H) => { x.strokeStyle = 'rgba(18,22,24,.92)'; x.lineWidth = 7; x.strokeRect(0, 0, W, H); });
  nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(280, 21); nt.anisotropy = an;
  const ng = new THREE.PlaneGeometry(12.8, 1, 32, 1), tp = new THREE.BoxGeometry(12.8, .06, .025, 32, 1, 1);
  for (let i = 0, p = ng.attributes.position; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? sag(p.getX(i)) : .02);
  for (let i = 0, p = tp.attributes.position; i < p.count; i++) p.setY(i, p.getY(i) + sag(p.getX(i)) - .03);
  still(new THREE.Mesh(ng, new THREE.MeshBasicMaterial({ map: nt, transparent: true, depthWrite: false }))); flat(tp, C.line);
  const box = (x, y, z, W, H, D, color) => { const m = flat(new THREE.BoxGeometry(W, H, D), color); m.position.set(x, y, z); m.updateMatrix(); return m; };
  box(0, .46, .015, .05, .9, .01, C.line); box(-6.42, .54, 0, .09, 1.1, .09, 0x20282c); box(6.42, .54, 0, .09, 1.1, .09, 0x20282c);

  // 奥の壁は、トスの頂点より必ず高くする（球が客席に紛れないように）
  const wall = (x, y, z, ry, W, H) => { const g = new THREE.PlaneGeometry(W, H), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * W / 8); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: wallT })); m.position.set(x, y, z); m.rotation.y = ry; still(m); };
  wallT.wrapS = THREE.RepeatWrapping; wallT.anisotropy = an;
  const BY = 5.4, SY = 2.4, BZ = -19, SX = 15.5, RISE = .46, RUN = .84, N = 17, B0 = Math.round((BY - SY) / RISE);
  wall(0, BY / 2, BZ, 0, 60, BY); wall(-SX, SY / 2, 0, Math.PI / 2, 60, SY); wall(SX, SY / 2, 0, -Math.PI / 2, 60, SY);
  box(0, BY + .03, BZ + .02, 60, .09, .16, 0xaeb4b4); box(-SX, SY + .04, 0, .16, .09, 60, 0xaeb4b4); box(SX, SY + .04, 0, .16, .09, 60, 0xaeb4b4);

  // 客席：奥へ段々に高くなる。上の段ほど屋根の陰に沈む
  const P = [], UV = [], CO = [], IX = [], fp = [], fc = [], fi = [], eyeAt = new THREE.Vector3(CFG.eyeX, CFG.camY, CFG.camZ), rnd = (a, b) => a + Math.random() * (b - a);
  const shadeAt = r => { const k = Math.max(0, Math.min(1, (r - 3) / 7)); return 1 - .86 * k * k * (3 - 2 * k); };
  const quad = (a, b, c, d, col) => { const n = fp.length / 3; for (const p of [a, b, c, d]) { fp.push(...p); fc.push(...col); } fi.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const seatMan = (x, y, z, side, light) => {
    const n = P.length / 3, ry = Math.atan2(eyeAt.x - x, eyeAt.z - z), cx = Math.cos(ry), sz = -Math.sin(ry), w = .36, k = (Math.random() * 48) | 0, u0 = (k % 16) / 16, row = (k / 16 | 0) + (side ? 3 : 0), v1 = 1 - row / 6, v0 = v1 - .66 / 6, flip = side > 0 || (!side && Math.random() < .5), L = light * rnd(.95, 1.3), h = .9;
    for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + cx * w * i, y + j * h, z + sz * w * i); UV.push(u0 + ((i > 0) !== flip ? 1 : 0) / 16, j ? v1 : v0); CO.push(L, L * .99, L * .98); }
    IX.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const STEP = [.20, .215, .225], RISER = [.085, .12, .15];
  for (let r = 0; r < N; r++) {
    const d = r * RUN, y = SY + r * RISE, L = shadeAt(r), c = STEP.map(v => v * L), q = RISER.map(v => v * L), z0 = r < B0 ? BZ : BZ - (r - B0 + 1) * RUN;
    for (const s of [-1, 1]) { // 横
      const x = s * (SX + .1 + d), x2 = s * (SX + .1 + d + RUN);
      quad([x, y, z0], [x, y, 16], [x2, y, 16], [x2, y, z0], c); quad([x2, y, z0], [x2, y, 16], [x2, y + RISE, 16], [x2, y + RISE, z0], q);
      for (let z = z0 + .6, i = 0; z < 9; z += .56, i++) { if (i % 17 === 16 || Math.random() < .12) continue; seatMan(x + s * .5, y + .34, z + rnd(-.05, .05), s, L); }
    }
    if (r >= B0) { // 正面
      const L = shadeAt(r - B0 + 1.5), c = STEP.map(v => v * L), q = RISER.map(v => v * L);
      const z = BZ - .1 - (r - B0) * RUN, X = SX + .1 + d + RUN; quad([-X, y, z], [X, y, z], [X, y, z - RUN], [-X, y, z - RUN], c); quad([-X, y, z - RUN], [X, y, z - RUN], [X, y + RISE, z - RUN], [-X, y + RISE, z - RUN], q);
      for (let x = -X + .8, i = 0; x < X - .6; x += .56, i++) { if (i % 17 === 9 || Math.random() < .12) continue; seatMan(x + rnd(-.05, .05), y + .34, z - .5, 0, L); }
    }
  }
  const top = SY + N * RISE, far = BZ - (N - B0) * RUN - .2, out = SX + .1 + N * RUN, dark = [.012, .016, .02];
  quad([-out, top, far], [out, top, far], [out, top + 5, far], [-out, top + 5, far], dark); for (const s of [-1, 1]) quad([s * out, top, far], [s * out, top, 16], [s * out, top + 5, 16], [s * out, top + 5, far], dark);
  // 屋根：下の面は暗く、ふちだけ明るい
  const ry = top + 2.3, rz = BZ - 2.2, rx = SX + 3.4, lip = [.30, .33, .35], under = [.02, .026, .032];
  quad([-60, ry, rz], [60, ry, rz], [60, ry + .6, far - 2], [-60, ry + .6, far - 2], under); quad([-rx, ry, rz + .01], [rx, ry, rz + .01], [rx, ry + .75, rz], [-rx, ry + .75, rz], lip);
  for (const s of [-1, 1]) { quad([s * rx, ry, rz], [s * rx, ry, 30], [s * 60, ry + .6, 30], [s * 60, ry + .6, rz], under); quad([s * (rx - .01), ry, rz], [s * (rx - .01), ry, 30], [s * rx, ry + .75, 30], [s * rx, ry + .75, rz], lip); }
  for (let x = -16; x <= 16; x += 4) quad([x - .35, ry - .16, rz + .05], [x + .35, ry - .16, rz + .05], [x + .35, ry - .02, rz + .05], [x - .35, ry - .02, rz + .05], [1.6, 1.55, 1.4]); // 照明
  const geo = (p, c, i, u) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(i); return g; };
  still(new THREE.Mesh(geo(fp, fc, fi), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  peopleT.anisotropy = 4; still(new THREE.Mesh(geo(P, CO, IX, UV), new THREE.MeshBasicMaterial({ map: peopleT, vertexColors: true, alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide })));
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(240, 90), new THREE.MeshBasicMaterial({ toneMapped: false, map: skyT })); sky.position.set(0, 42, -80); still(sky);
  // 審判の椅子
  for (const [x, z] of [[-7.5, -.35], [-7.5, .35], [-8.3, -.35], [-8.3, .35]]) box(x, .95, z, .05, 1.9, .05, 0xd8dad8);
  box(-7.9, 1.9, 0, .9, .06, .8, 0x2a5358); box(-8.32, 2.3, 0, .06, .8, .8, 0x2a5358);

  // 球、尾、接地の暗がり
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.042, 16, 12), new THREE.MeshLambertMaterial({ color: 0xdcf52a, emissive: 0x6d7a10 })); ball.castShadow = true; scene.add(ball);
  const tg = new THREE.ConeGeometry(.036, 1, 8, 1, true); tg.translate(0, .5, 0);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xeeffa0, transparent: true, opacity: .2, depthWrite: false })); trail.visible = false; scene.add(trail);
  const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
  const sm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(8,12,14,.55)'); g.addColorStop(1, 'rgba(8,12,14,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) });
  const spot = (a, c) => { const m = new THREE.Mesh(sg, sm); m.scale.set(a, 1, c); m.position.y = .012; scene.add(m); return m; };
  const ballShadow = spot(.2, .2), bodyShadow = spot(1.05, .8), myShadow = spot(1.1, .8);
  // 影は、画面で大きく見えている方の選手に細かく使う
  function shade(x, z) { sun.target.position.set(x, .8, z); sun.position.set(x - 9, 13.8, z + 13); }

  function resize() {
    const W = canvas.clientWidth || innerWidth, H = canvas.clientHeight || innerHeight;
    r.setPixelRatio(dpr); r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // もたつく端末では、画面の細かさを下げる。それでも足りなければ影をやめる
  let sum = 0, n = 0;
  function pace(dt) {
    if (dt > .1) return; sum += dt;
    if (++n === 45) { if (sum / n > CFG.slowFrame) { if (dpr > 1) { dpr = Math.max(1, dpr - .25); resize(); } else if (sun.castShadow) sun.castShadow = false; } sum = n = 0; }
  }
  // 表情の小窓。小さな絵に描いてから、画面の端へ丸く貼る
  const faceT = new THREE.WebGLRenderTarget(224, 224, { samples: 4, type: THREE.HalfFloatType }), fs = new THREE.Scene(), fcam = new THREE.PerspectiveCamera(13.4, 1, .2, 9), hud = new THREE.Scene(), hcam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  fs.background = new THREE.Color(0x2b4652); fs.add(new THREE.HemisphereLight(0xe6edf5, 0xa98a76, 2.6)); const key = new THREE.DirectionalLight(0xffe8cb, 2.7); key.position.set(-2, 2.6, 3.4); fs.add(key); fcam.position.set(.10, 1.60, 1.42); fcam.lookAt(0, 1.598, 0);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(.5, 48), new THREE.MeshBasicMaterial({ map: faceT.texture, depthTest: false, depthWrite: false })); hud.add(disc);
  function drawFace() { r.setRenderTarget(faceT); r.render(fs, fcam); r.setRenderTarget(null); }
  function render(at) {
    r.render(scene, cam); if (!at) return;
    hcam.right = canvas.clientWidth; hcam.top = canvas.clientHeight; hcam.updateProjectionMatrix(); disc.position.set(at.x, canvas.clientHeight - at.y, 0); disc.scale.setScalar(at.d); r.autoClear = false; r.render(hud, hcam); r.autoClear = true;
  }
  // 画面を分けて描く。rect は左上からの位置と大きさ
  function half(rect, at) {
    const y = canvas.clientHeight - rect.y - rect.h; r.setScissorTest(true); r.setViewport(rect.x, y, rect.w, rect.h); r.setScissor(rect.x, y, rect.w, rect.h);
    cam.aspect = rect.w / rect.h; cam.updateProjectionMatrix(); r.render(scene, cam);
    hcam.right = rect.w; hcam.top = rect.h; hcam.updateProjectionMatrix(); disc.position.set(at.x, rect.h - at.y, 0); disc.scale.setScalar(at.d); r.autoClear = false; r.render(hud, hcam); r.autoClear = true;
  }
  const whole = () => { r.setScissorTest(false); r.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight); cam.aspect = canvas.clientWidth / canvas.clientHeight; cam.updateProjectionMatrix(); };
  return { r, half, whole, faceScene: fs, fcam, drawFace, scene, cam, ball, trail, ballShadow, bodyShadow, myShadow, shade, pace, render };
}

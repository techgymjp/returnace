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
  const [courtT, grainT, crowdT] = await Promise.all([load('assets/court.webp'), load('assets/grain.webp', false), load('assets/crowd.webp')]);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .92; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  let dpr = Math.min(devicePixelRatio || 1, touch ? CFG.dprTouch : CFG.dprMouse);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .3, 120);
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
  const wt = tex(1024, 128, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2c4450'); g.addColorStop(1, '#1d2f38'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < 12; i++) x.fillRect(i * W / 12, 0, 2, H); x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 12; i++) x.fillRect(i * W / 12 + 2, 0, 1.5, H); });
  wt.wrapS = THREE.RepeatWrapping; wt.repeat.x = 1.5;
  const wall = (x, y, z, ry, W, H) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: wt })); m.position.set(x, y, z); m.rotation.y = ry; still(m); };
  wall(0, 2.7, -19, 0, 40, 5.4); box(0, 5.43, -18.98, 40, .1, .16, 0xc9ccca);
  wall(-15, 1.2, 0, Math.PI / 2, 60, 2.4); wall(15, 1.2, 0, -Math.PI / 2, 60, 2.4); box(-15, 2.44, 0, .16, .1, 60, 0xc9ccca); box(15, 2.44, 0, .16, .1, 60, 0xc9ccca);
  crowdT.wrapS = THREE.RepeatWrapping; crowdT.anisotropy = an;
  const stand = (x, y, z, ry, n) => { const g = new THREE.PlaneGeometry(17.92 * n, 6.33), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * n + .13); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: crowdT, toneMapped: false })); m.position.set(x, y, z); m.rotation.y = ry; still(m); };
  stand(0, 8.6, -21, 0, 2.6); stand(-17.5, 5.5, 0, Math.PI / 2, 3.4); stand(17.5, 5.5, 0, -Math.PI / 2, 3.4);
  const roof = (x, y, z, W, H, D) => still(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshBasicMaterial({ color: 0x7d8b94 })))).position.set(x, y, z);
  roof(0, 12.1, -19.6, 50, .45, 4); roof(-17, 9.0, 0, 4, .35, 64); roof(17, 9.0, 0, 4, .35, 64); scene.children.forEach(o => { if (!o.matrixAutoUpdate) o.updateMatrix(); });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(220, 60), new THREE.MeshBasicMaterial({ toneMapped: false, map: tex(256, 128, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5f8fc0'); g.addColorStop(.7, '#a9c6de'); g.addColorStop(1, '#dbe3e4'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 90; i++) { const a = Math.random() * W, c = 45 + Math.random() * 55, q = 8 + Math.random() * 20, d = x.createRadialGradient(a, c, 0, a, c, q); d.addColorStop(0, 'rgba(255,255,255,.12)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(a - q, c - q * .4, q * 2, q * .8); } }) }));
  sky.position.set(0, 30, -60); still(sky);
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
  return { r, scene, cam, ball, trail, ballShadow, bodyShadow, myShadow, shade, pace, render: () => r.render(scene, cam) };
}

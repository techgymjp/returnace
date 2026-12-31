import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';

const C = { court: 0x1f7276, out: 0xe0935c, wall: 0x1c3347, line: 0xfff8ea, sky1: '#f7c98b', sky2: '#ef8f73' };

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

export function build(canvas) {
  const touch = matchMedia('(pointer: coarse)').matches;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  let dpr = Math.min(devicePixelRatio || 1, touch ? CFG.dprTouch : CFG.dprMouse);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .2, 90);
  scene.background = new THREE.Color(C.sky2);
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x8a6a70, 2.1));
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.2); sun.position.set(-6, 9, 8); scene.add(sun);
  const flat = (geo, color, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); if (y !== undefined) m.position.y = y; m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m); return m; };

  flat(quads([[0, 0, 0, 44, 56]]), C.out, -.03);
  flat(quads([[0, 0, 0, 10.97, 23.77]]), C.court, -.012);
  const L = .07, w = 10.97 / 2, s = 8.23 / 2, b = 11.885, v = 6.4;
  flat(quads([[0, 0, -b, 11.04, .1], [0, 0, b, 11.04, .1], [-w, 0, 0, L, 23.77], [w, 0, 0, L, 23.77], [-s, 0, 0, L, 23.77], [s, 0, 0, L, 23.77],
    [0, 0, -v, 8.23, L], [0, 0, v, 8.23, L], [0, 0, 0, L, 12.8], [0, 0, -b + .15, L, .3], [0, 0, b - .15, L, .3]]), C.line, .004);

  // ネット
  const nt = tex(64, 64, (x, W, H) => { x.strokeStyle = '#0e1d28'; x.lineWidth = 5; x.strokeRect(0, 0, W, H); });
  nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(150, 11); nt.generateMipmaps = true;
  const net = new THREE.Mesh(new THREE.PlaneGeometry(12.8, .92), new THREE.MeshBasicMaterial({ map: nt, transparent: true, depthWrite: false })); net.position.y = .46; scene.add(net);
  const box = (x, y, z, W, H, D, color) => { const m = flat(new THREE.BoxGeometry(W, H, D), color); m.position.set(x, y, z); m.updateMatrix(); return m; };
  box(0, .95, 0, 12.8, .07, .03, C.line); box(-6.4, .52, 0, .09, 1.06, .09, C.wall); box(6.4, .52, 0, .09, 1.06, .09, C.wall);

  // 壁、客席、空
  // 奥の壁は、トスの頂点より必ず高くする（球が客席に紛れないように）
  box(0, 2.65, -19, 44, 5.3, .3, C.wall); box(0, 5.34, -18.9, 44, .1, .34, 0xf2553d);
  box(-15, 1.1, -2, .3, 2.2, 34, C.wall); box(15, 1.1, -2, .3, 2.2, 34, C.wall);
  const crowdTex = tex(512, 128, (x, W, H) => {
    x.fillStyle = '#4a3446'; x.fillRect(0, 0, W, H);
    const cl = ['#f3e3cf', '#e9735a', '#f2b866', '#5b8f92', '#c9d7d6', '#8d4f5e', '#f7f1e6', '#365a72'], sk = ['#c98f68', '#8a5a40', '#e0b08c', '#6b4433'];
    for (let j = 0; j < 7; j++) {
      x.fillStyle = 'rgba(30,18,34,.35)'; x.fillRect(0, j * 18.3 + 15, W, 4);
      for (let i = 0; i < 40; i++) {
        if (Math.random() < .08) continue;
        const px = i * 12.8 + (j % 2) * 6 + Math.random() * 2, py = j * 18.3 + 2;
        x.fillStyle = cl[Math.random() * 8 | 0]; x.beginPath(); x.ellipse(px + 5, py + 13, 5.2, 6, 0, 0, 7); x.fill();
        x.fillStyle = sk[Math.random() * 4 | 0]; x.beginPath(); x.arc(px + 5, py + 5, 3.4, 0, 7); x.fill();
      }
    }
  });
  crowdTex.wrapS = THREE.RepeatWrapping; crowdTex.repeat.set(2.4, 1);
  const cm = new THREE.MeshBasicMaterial({ map: crowdTex });
  const stand = (x, z, ry, W) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, 7), cm); m.position.set(x, z < -20 ? 7.6 : 6.1, z); m.rotation.set(-.6, ry, 0, 'YXZ'); scene.add(m); };
  stand(0, -21, 0, 50); stand(-18, -2, Math.PI / 2, 46); stand(18, -2, -Math.PI / 2, 46);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(130, 34), new THREE.MeshBasicMaterial({ map: tex(4, 128, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4f7f94'); g.addColorStop(.45, C.sky1); g.addColorStop(1, C.sky2); x.fillStyle = g; x.fillRect(0, 0, W, H); }) }));
  sky.position.set(0, 19, -40); scene.add(sky);

  // 球、尾、影
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 10), new THREE.MeshBasicMaterial({ color: 0xe9ff3d })); scene.add(ball);
  const tg = new THREE.ConeGeometry(.045, 1, 8, 1, true); tg.translate(0, .5, 0);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xf6ffb0, transparent: true, opacity: .28, depthWrite: false })); trail.visible = false; scene.add(trail);
  const sg = new THREE.CircleGeometry(1, 16); sg.rotateX(-Math.PI / 2);
  const sm = new THREE.MeshBasicMaterial({ color: 0x0b1a26, transparent: true, opacity: .33, depthWrite: false });
  const ballShadow = new THREE.Mesh(sg, sm), bodyShadow = new THREE.Mesh(sg, sm); bodyShadow.scale.set(.42, 1, .3); ballShadow.scale.setScalar(.06); scene.add(ballShadow, bodyShadow);

  function resize() {
    const W = canvas.clientWidth || innerWidth, H = canvas.clientHeight || innerHeight;
    r.setPixelRatio(dpr); r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // もたつく端末では、画面の細かさを下げる
  let sum = 0, n = 0;
  function pace(dt) {
    if (dt > .1) return; sum += dt;
    if (++n === 45) { if (sum / n > CFG.slowFrame && dpr > 1) { dpr = Math.max(1, dpr - .25); resize(); } sum = n = 0; }
  }
  return { r, scene, cam, ball, trail, ballShadow, bodyShadow, pace, render: () => r.render(scene, cam) };
}

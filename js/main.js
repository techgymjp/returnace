import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { serve, at, lob, lobAt } from './physics.js';
import { speedOf, drawSide, stance, judge, spottedAt } from './rules.js';
import { build } from './scene.js';
import { Server, Player, START, bounceTimes } from './moves.js';
import { fetchModel } from './actor.js';
import { loadAudio, wake, sleep, play, hush, setMuted } from './audio.js';
import { LANGS, RTL, T, pickLang } from './i18n.js';

const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem('returnace.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('returnace.' + k, v); } catch { /* 保存できない端末でも遊べる */ } } };

/* ---------- 言葉 ---------- */
let lang, tr;
const fill = (s, n) => s.replace('{n}', n);
function setLang(l) {
  lang = l; tr = T[l];
  document.documentElement.lang = l; document.documentElement.dir = RTL.includes(l) ? 'rtl' : 'ltr';
  document.title = tr.title;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = tr[e.dataset.t]; });
  document.querySelectorAll('[data-a]').forEach(e => e.setAttribute('aria-label', tr[e.dataset.a]));
  $('steps').replaceChildren(...tr.how.map(s => Object.assign(document.createElement('li'), { textContent: fill(s, CFG.serves) })));
  $('lang').value = l;
}
LANGS.forEach(([c, n]) => $('lang').add(new Option(n, c)));
setLang(pickLang([new URLSearchParams(location.search).get('lang'), store.get('lang'), ...(navigator.languages || [navigator.language])]));
$('lang').onchange = e => { setLang(e.target.value); store.set('lang', lang); };

/* ---------- 舞台 ---------- */
const stage = $('stage');
const parts = {}, progress = k => (got, total) => { parts[k] = total ? got / total : 0; $('start').textContent = `${tr.load} ${Math.round((parts.a + parts.b) * 48)}%`; };
parts.a = parts.b = 0;
const [view, mA, mB] = await Promise.all([build($('c')), fetchModel('assets/server.bin', progress('a')), fetchModel('assets/player.bin', progress('b'))]).catch(e => { // 通信が切れたら、押して読み直せるようにする
  const b = $('start'); b.textContent = '↻'; b.disabled = false; b.onclick = () => location.reload(); throw e;
});
const { cam, ball, trail, ballShadow, bodyShadow, myShadow } = view;
const srv = new Server(mA), me = new Player(mB); view.scene.add(srv.root, me.root);
const touch = matchMedia('(pointer: coarse)').matches;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), aim = new THREE.Vector3();

let screen = 'title', clock = 0, g = null, s = null, paused = false;

function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const k of ['title', 'how', 'play', 'result']) $(k).hidden = k !== name;
}

/* ---------- 1回の遊び ---------- */
function newGame() {
  g = { n: 0, sides: [], reads: [], aces: [], lost: 0, hinted: false };
  $('aces').textContent = '0'; $('hint').className = ''; show('play'); nextServe();
}
function nextServe() {
  if (g.n >= CFG.serves) return finish();
  const side = drawSide(g.sides), kmh = speedOf(g.n);
  g.sides.push(side);
  beginServe(side, kmh);
  if (!g.hinted && g.lost >= CFG.hintAfter) {
    g.hinted = true; $('hint').textContent = tr.hint; $('hint').className = 'on';
    s.t -= 0.8;
  }
}
function beginServe(side, kmh) {
  const target = side < 0 ? CFG.wide : CFG.middle;
  const tx = side < 0 && Math.random() < CFG.tellRate ? -CFG.tossShift : 0;
  const path = serve(kmh, { x: CFG.serverX + tx, y: CFG.contactY, z: CFG.contactZ }, target);
  s = { side, kmh, tx, path, t: START - Math.random() * 0.35, hitWall: performance.now() + 9e5, scale: 1, down: null, up: null, flick: null, result: null, rt: 0, bounced: 0, hit: false, floor: false, lunge: 0, fromX: CFG.eyeX, reachX: 0, contact: null };
  srv.reset(); me.reset(); trail.visible = false; ball.visible = true;
  $('no').textContent = `${g.n + 1}/${CFG.serves}`; $('kmh').textContent = ''; $('say').className = ''; $('hint').className = '';
  hush(.5, .5);
}

const landX = side => side < 0 ? -5.2 : -0.75;
function resolve() {
  const st = stance(s.down, s.up), f = s.flick, res = judge(s.side, f, st, s.path.arrive);
  s.result = res; s.scale = 1; s.st = st;
  const read = !!f && !f.second && f.side === s.side && f.wall <= CFG.readTime;
  g.reads.push(read);
  if (res === 'ace' || res === 'returned' || res === 'float') {
    at(s.path, s.path.arrive, v1);
    const dir = f.side, wide = Math.min(1, f.flat);
    let x, z, d;
    if (res === 'ace') { x = dir < 0 ? -(2.3 + 1.5 * wide) : 2.9 + 0.95 * wide; z = -(9 + 2 * f.power); d = .9 - .12 * f.power; }
    else if (res === 'returned') { x = dir * (1 + 1.6 * wide); z = -8.6; d = 1.05; }
    else { x = .5 + dir * .9; z = -7.6; d = 1.7; }
    s.back = lob(v1, x, z, d);
    s.meet = res === 'ace' ? 0 : d + .28;
    if (s.meet) { lobAt(s.back, s.meet, v2); s.runX = v2.x + .55; s.runZ = Math.min(-8, v2.z - .5); }
    play(res === 'float' ? 'soft' : 'ret', res === 'ace' ? 1 : .8);
    if (res === 'ace') {
      g.aces.push({ x0: v1.x, x, z, kmh: s.kmh }); $('aces').textContent = g.aces.length;
      play('cheer', 1, .3); hush(.9, .3);          // 歓声は0.3秒遅れて来る
    } else hush(.4, .4);
  } else {
    if (f) play('whiff', .8);
    g.lost++; hush(.55, .3); play('cheer', .16, .15);
  }
  const say = { ace: 'ace', returned: 'ret', float: 'flo', miss: 'mis', passed: 'pas' }[res], sub = { early: 'early', late: 'late', nohold: 'noh' }[st];
  $('say1').textContent = tr[say]; $('say2').textContent = sub && res !== 'ace' ? tr[sub] : '';
  $('say').className = 'on ' + res;
}

/* ---------- 指 ---------- */
const ptr = { id: null, ax: 0, ay: 0, x: 0, y: 0, time: 0, peak: 0, live: false };
const rel = ms => (ms - s.hitWall) / 1000;
const playing = () => screen === 'play' && s && !s.result && !paused;

function press(ms) { if (playing() && !s.hit) { s.down = rel(ms); s.up = null; } }
function release(ms) { if (playing() && s.down !== null && s.up === null) { s.up = rel(ms); ease(); } }
// 離す時が合えば、球が少しだけゆっくり見える
function ease() { if (stance(s.down, s.up) === 'good') s.scale = CFG.slowmo; }
function flick(side, flat, power, ms) {
  if (!playing() || rel(ms) < CFG.flickOpen) return false;
  if (s.flick && (s.flick.second || s.flick.side === side)) return false;
  release(ms);
  // コマ落ちした端末では、画面で見えていた時間の方で判定する
  s.flick = { side, flat, power, wall: Math.max(0, Math.min(rel(ms), s.t / CFG.slowmo + .017)), sim: Math.max(0, s.t), second: !!s.flick };
  s.fromX = me.root.position.x; s.lunge = 0; s.reachX = landX(side); s.contact = side === s.side ? at(s.path, s.path.arrive, new THREE.Vector3()) : new THREE.Vector3(landX(side), 1.0, CFG.hitZ); play('step', .5);
  return true;
}
stage.addEventListener('pointerdown', e => {
  wake();
  if (ptr.id !== null || e.button > 0) return;
  ptr.id = e.pointerId; ptr.ax = ptr.x = e.clientX; ptr.ay = ptr.y = e.clientY; ptr.time = e.timeStamp; ptr.peak = 0; ptr.live = false; ptr.used = false;
  try { stage.setPointerCapture(e.pointerId); } catch { /* 合成した入力では失敗してよい */ }
  press(e.timeStamp);
});
stage.addEventListener('pointermove', e => {
  if (e.pointerId !== ptr.id || !playing()) return;
  const ms = e.timeStamp, dt = Math.max(1, ms - ptr.time);
  if (rel(ms) < CFG.flickOpen) { ptr.ax = e.clientX; ptr.ay = e.clientY; ptr.peak = 0; }
  else ptr.peak = Math.max(ptr.peak, Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) / Math.max(4, dt));
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.time = ms;
  const dx = ptr.x - ptr.ax, dy = ptr.y - ptr.ay, d = Math.hypot(dx, dy);
  const power = Math.min(1, ptr.peak / CFG.flickFast), flat = Math.abs(dx) / (d || 1);
  if (!ptr.used) { if (d >= CFG.flickPx && Math.abs(dx) >= CFG.flickDx && flick(Math.sign(dx), flat, power, ms)) { ptr.used = true; ptr.live = true; ptr.at = ms; } }
  else if (ptr.live && s.flick && ms - ptr.at < CFG.flickFinish * 1000) { s.flick.power = Math.max(s.flick.power, power); s.flick.flat = flat; }
});
const lift = e => { if (e.pointerId === ptr.id) { ptr.id = null; release(e.timeStamp); } };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
addEventListener('keydown', e => {
  if (screen !== 'play' || e.repeat) { if (screen === 'play' && e.code === 'Space') e.preventDefault(); return; }
  if (e.code === 'Space') { e.preventDefault(); wake(); press(e.timeStamp); }
  if (e.code === 'ArrowLeft') flick(-1, .8, CFG.powerKey, e.timeStamp);
  if (e.code === 'ArrowRight') flick(1, .8, CFG.powerKey, e.timeStamp);
});
addEventListener('keyup', e => { if (e.code === 'Space') release(e.timeStamp); });

/* ---------- 毎コマ ---------- */
const mix = (a, b, k) => a + (b - a) * k, smooth = u => (u = Math.max(0, Math.min(1, u)), u * u * (3 - 2 * u));
let fov = 30;
const eye = new THREE.Vector3(CFG.eyeX + CFG.camSide, CFG.camY, CFG.camZ);

function drawBall(prevX, prevY, prevZ, fast) {
  ballShadow.position.set(ball.position.x, .012, ball.position.z);
  trail.visible = fast;
  if (fast) {
    v1.set(prevX, prevY, prevZ).sub(ball.position); const l = v1.length();
    if (l > .001) { trail.position.copy(ball.position); trail.quaternion.setFromUnitVectors(UP, v1.divideScalar(l)); trail.scale.set(1, 1.8, 1); }
  }
}

function tickTitle(dt) {
  const b0 = bounceTimes[0] - CFG.bounceTime / 2, span = CFG.bounces * CFG.bounceTime, t = b0 + (clock % span);
  me.root.visible = myShadow.visible = false;
  srv.update(t, 0, v2.copy(ball.position).lerp(cam.position, .55), clock, dt); srv.ball(t, 0, ball.position); drawBall(0, 0, 0, false);
  const tall = innerHeight > innerWidth;
  cam.position.set(CFG.serverX - 1.3, 1.25, CFG.serverZ + (tall ? 4.9 : 4.6)); aim.set(CFG.serverX, tall ? .80 : .95, CFG.serverZ); cam.lookAt(aim);
  if (cam.fov !== 35) { cam.fov = 35; cam.updateProjectionMatrix(); }
  bodyShadow.position.set(srv.root.position.x, .012, srv.root.position.z + .05); view.shade(srv.root.position.x, srv.root.position.z);
}

function tickPlay(dt, now) {
  const before = s.t;
  s.t += dt * s.scale;
  if (s.t < 0) s.hitWall = now - s.t * 1000;
  const t = s.t, px = ball.position.x, py = ball.position.y, pz = ball.position.z;

  // 音のきっかけ
  while (s.bounced < bounceTimes.length && t >= bounceTimes[s.bounced]) { play('bounce', .5); s.bounced++; }
  if (before < -CFG.tossTime && t >= -CFG.tossTime) hush(.03, .12);
  if (!s.hit && t >= 0) {
    s.hit = true; $('hint').className = ''; s.hitWall = now - t * 1000; play('hit'); $('kmh').textContent = `${s.kmh} km/h`;
    if (s.up !== null) ease();
  }
  if (!s.floor && t >= s.path.bounced) { s.floor = true; play('bounce', .8, 0, 1.2); }
  if (!s.result && t >= s.path.arrive) resolve();

  // 球
  let fast = false;
  if (t < 0) srv.ball(t, s.tx, ball.position);
  else if (!s.back) { at(s.path, t, ball.position); fast = t < s.path.arrive + .3; }
  else {
    const u = t - s.path.arrive;
    if (s.meet && u >= s.meet) {
      if (!s.again) { // 相手が追いつき、打ち返す
        s.again = lob(ball.position, s.result === 'float' ? 1.8 : -.4 - s.side * 1.4, 10.5, s.result === 'float' ? .62 : .95); play('hit', .7);
        s.back.t = u;
      }
      lobAt(s.again, u - s.back.t, ball.position); srv.swing = Math.max(0, 1 - (u - s.back.t) / .35);
    } else {
      lobAt(s.back, u, ball.position);
      if (s.meet) srv.swing = smooth((u - s.meet + .16) / .16);
    }
    if (ball.position.z < -18.7) ball.position.z = -18.7;
    fast = s.result === 'ace' && u < s.back.d + .25;
  }
  ball.scale.setScalar(t > 0 && ball.position.z > 6 ? 1 - .28 * Math.min(1, (ball.position.z - 6) / 6) : 1);
  drawBall(px, py, pz, fast);

  // 相手。エースの時は一歩も動けない
  if (s.meet && !s.again) {
    const r = srv.root.position, dx = s.runX - r.x, dz = s.runZ - r.z, left = Math.max(.05, s.meet - (t - s.path.arrive)), k = Math.min(1, dt / left);
    r.x += dx * k; r.z += dz * k; srv.run = Math.max(-1, Math.min(1, dx * 1.2));
  } else srv.run *= .85;
  srv.update(t, s.tx, ball.position, clock, dt);
  bodyShadow.position.set(srv.root.position.x, .012, srv.root.position.z + .15);
  if (s.flick) s.lunge += dt * s.scale;
  me.root.visible = myShadow.visible = true; me.update(s, clock, dt * s.scale, ball.position); myShadow.position.set(me.root.position.x, .012, me.root.position.z - .12);

  // カメラ。長押しの間は肩越しに相手へ寄り、打たれたら引いて2人とも映す
  const holding = s.down !== null && s.up === null && !s.hit;
  let want, rate = 7;
  if (t < 0) want = holding ? CFG.fovHold : CFG.fovWait; else if (!s.result) { want = mix(CFG.fovHold, CFG.fovHit, smooth(t / s.path.arrive * 1.15)); rate = 14; } else { want = s.back ? 38 : 42; rate = 4; }
  fov += (want - fov) * Math.min(1, dt * rate);
  const cx = CFG.eyeX + CFG.camSide + (me.root.position.x - CFG.eyeX) * .8; eye.x += (cx - eye.x) * Math.min(1, dt * 10); cam.position.copy(eye);
  aim.set(CFG.serverX, mix(.95, .35, smooth((27 - fov) / 10)), CFG.serverZ);
  if (t > 0 && !s.result) aim.lerp(v2.set(eye.x + (s.flick ? 0 : .3), 1.0, 9), smooth(t / s.path.arrive) * .9);
  if (s.result) aim.y = 1.2;
  if (s.back && !s.again) aim.lerp(ball.position, .3);
  look.lerp(aim, t < 0 || s.result ? Math.min(1, dt * 6) : 1);
  cam.lookAt(look);
  if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  if (t < .02 && t > -CFG.tossTime - .5) view.shade(srv.root.position.x, srv.root.position.z); else view.shade(me.root.position.x, me.root.position.z);

  if (s.result && (s.rt += dt) >= CFG.resultTime) { g.n++; nextServe(); }
}
const look = new THREE.Vector3(CFG.serverX, 1.75, CFG.serverZ);

let last = 0, odd = false;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  if (screen === 'title' && touch && raw < .03) return;   // 題名の画面は軽く
  last = now;
  if (paused || screen === 'result' || screen === 'how') return;
  const dt = Math.min(.1, Math.max(0, raw)); clock += dt;
  if (screen === 'title') tickTitle(dt); else { tickPlay(dt, now); view.pace(raw); }
  if (screen === 'title' || screen === 'play') view.render();
}

/* ---------- 結果とシェア ---------- */
let sum;
function finish() {
  const served = g.reads.length, spot = spottedAt(g.reads), top = g.aces.reduce((m, a) => Math.max(m, a.kmh), 0);
  sum = { served, spot, aces: g.aces.length };
  $('rN').textContent = g.aces.length; $('rT').textContent = `/${served}`;
  $('rS').textContent = spot ? fill(tr.spot, spot) : tr.nospot;
  $('rF').hidden = !top; $('rK').textContent = `${top} km/h`;
  // エースの軌道。上が相手側
  const X = x => (60 + x * 9).toFixed(1), Y = z => (118 + z * 9).toFixed(1);
  $('paths').innerHTML = g.aces.map(a => `<path d="M${X(a.x0)} ${Y(12.4)}L${X(a.x)} ${Y(a.z)}"/><circle cx="${X(a.x)}" cy="${Y(a.z)}" r="2.6"/>`).join('');
  $('panel').hidden = true; $('copy').textContent = tr.copy;
  hush(.25, .6); show('result');
}
const shareText = () => `${tr.title}\n${tr.ace} ${sum.aces}/${sum.served}\n${sum.spot ? fill(tr.spot, sum.spot) + '\n' : ''}${tr.cta}\n${CFG.hashtag}`;
$('share').onclick = async () => {
  const text = shareText();
  if (touch && navigator.share) {
    try { await navigator.share({ text, url: CFG.url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const t = encodeURIComponent(text), u = encodeURIComponent(CFG.url), all = encodeURIComponent(`${text}\n${CFG.url}`);
  $('sX').href = `https://twitter.com/intent/tweet?text=${t}&url=${u}`;
  $('sL').href = `https://line.me/R/share?text=${all}`;
  $('sW').href = `https://wa.me/?text=${all}`;
  $('panel').hidden = !$('panel').hidden;
};
$('copy').onclick = async () => {
  const text = `${shareText()}\n${CFG.url}`;
  try { await navigator.clipboard.writeText(text); } catch {
    const a = Object.assign(document.createElement('textarea'), { value: text }); document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  }
  $('copy').textContent = tr.copied;
};

/* ---------- ボタン ---------- */
let mute = store.get('mute') === '1';
const drawMute = () => { setMuted(mute); $('mute').setAttribute('aria-pressed', String(!mute)); $('mute').classList.toggle('off', mute); };
$('mute').onclick = () => { mute = !mute; store.set('mute', mute ? '1' : '0'); drawMute(); };
$('start').onclick = $('again').onclick = () => { wake(); newGame(); };
$('howto').onclick = () => { show('how'); $('back').focus(); };
$('back').onclick = () => show('title');
$('home').onclick = () => { srv.reset(); hush(0); show('title'); };
$('quit').onclick = () => { if (g.reads.length) finish(); else $('home').onclick(); };

// 画面を離れたら止め、戻ったら同じ1本を最初から
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { paused = true; sleep(); return; }
  paused = false; wake(); last = performance.now(); ptr.id = null;
  if (screen === 'play' && !s.result) beginServe(s.side, s.kmh);
});

/* ---------- 準備。終わるまで始められない ---------- */
try { loadAudio(); } catch (e) { console.warn('音を用意できない端末です', e); }
drawMute();
trail.visible = true; tickTitle(0); me.root.visible = true; view.r.compile(view.scene, cam); view.render(); trail.visible = false;
$('start').disabled = false; $('start').dataset.t = 'start'; $('start').textContent = tr.start;
show('title'); requestAnimationFrame(frame);

// 自動の確認用
if (new URLSearchParams(location.search).has('debug')) window.__ra = { get s() { return s; }, get g() { return g; }, get fov() { return cam.fov; }, view, srv, me, finish: () => finish(), CFG };

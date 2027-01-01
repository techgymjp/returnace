import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { serve, at, lob, lobAt } from './physics.js';
import { speedOf, drawSide, stance, judge, spottedAt, newMatch, score, nextGame, pointName, verdict, herNeed, cuesFor, lookAt, readLimit, seeded, dayKey, dailyOpponent } from './rules.js';
import { build } from './scene.js';
import { OPPONENTS } from './opponents.js';
import { Ads } from './ads.js';
import { LongHair } from './hair.js';
import { APP_VERSION } from './build-info.js';
import { Server, Player, Face, makePlan } from './moves.js';
import { fetchModel, bust, variant } from './actor.js';
import { loadAudio, wake, sleep, play, hush, music, dip, setMuted } from './audio.js';
import { LANGS, RTL, T, pickLang } from './i18n.js';

const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem('returnace.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('returnace.' + k, v); } catch { /* 保存できない端末でも遊べる */ } } };

/* ---------- 言葉 ---------- */
let lang, tr;
const fill = (s, n) => s.replace('{n}', n);
function setLang(l) {
  lang = l; const br = s => s.replace(/\|/g, '\u200b').replace(/」(?=[ぁ-ん])/g, '」\u2060').replace(/([、。：])(?!$)/g, '$1\u200b'); tr = Object.fromEntries(Object.entries(T[l]).map(([k, v]) => [k, l !== 'ja' ? v : Array.isArray(v) ? v.map(br) : br(v)]));
  document.documentElement.lang = l; document.documentElement.dir = RTL.includes(l) ? 'rtl' : 'ltr';
  document.title = tr.title;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = tr[e.dataset.t]; });
  document.querySelectorAll('[data-a]').forEach(e => e.setAttribute('aria-label', tr[e.dataset.a]));
  $('steps').replaceChildren(...tr.how.map(s => Object.assign(document.createElement('li'), { textContent: fill(s, CFG.games) })));
  $('lang').value = l; $('policy').href = `https://techgym.jp/privacy-policy${l === 'ja' ? '' : '-en'}/`;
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
const mine = variant(mB, { hair: CFG.myScalp }); mine.g.morphAttributes = {}; mine.h = { ...mine.h, faces: [] };   // 自分は後ろ姿だけなので、表情は持たせない
const me = new Player(mine), models = { server: mA, player: mB }; view.scene.add(me.root); const hair = new LongHair(me, '#' + CFG.myHair);
// 相手を入れ替える。2つ目は「思い出す」で並べる時だけ作る
let srv, face, srv2 = null, face2 = null, cast = null;
function enter(opp) {
  if (cast === opp) return; [srv, face, srv2, face2].forEach(a => a && a.dispose()); srv2 = face2 = null; cast = opp;
  const v = variant(models[opp.model], opp.look); srv = new Server(v, opp.racket); face = new Face(bust(v)); view.scene.add(srv.root); view.faceScene.add(face.root);
}
enter(OPPONENTS[0]);
const touch = matchMedia('(pointer: coarse)').matches;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), aim = new THREE.Vector3();

let held = false, salt = 0;   // held: ポーズややり直しの案内で止めている
let screen = 'title', clock = 0, g = null, s = null, paused = false;

function show(name) {
  screen = name; document.body.dataset.screen = name; if (name !== 'play') music(...CFG.bgmMenu);
  for (const k of ['title', 'how', 'pick', 'play', 'result']) $(k).hidden = k !== name;
  $('legal').hidden = !Ads.native || name !== 'title'; banner();
}

/* ---------- 1回の遊び ---------- */
let rank = Math.min(OPPONENTS.length, Number(store.get('rank')) || 0), chosen = OPPONENTS[0];   // rank: 倒した人数
const lossKey = o => o.daily ? 'loss.daily.' + o.daily : 'loss.' + o.name, lossOf = o => Number(store.get(lossKey(o))) || 0;
function newGame(opp = chosen) {
  chosen = opp; enter(opp); srv.roll = 0;
  g = { n: 0, sides: [], reads: [], aces: [], lost: 0, hinted: false, m: newMatch(opp), end: '', guide: !rank && opp === OPPONENTS[0] && !store.get('guided'), read: readLimit(opp, lossOf(opp)), past: [], recalled: -1, seen: null, fresh: rank < OPPONENTS.length, rnd: opp.seed ? seeded(opp.seed) : Math.random };
  const o = [opp, { habit: opp.spare }], uses = k => o.some(x => x.habit === k) || opp.noise.includes(k); g.pause = uses('grip') || uses('glance') ? CFG.pause : 0;
  face.kick = null; replay = null; $('replay').hidden = true; $('hud').hidden = $('face').hidden = false;
  $('b1').replaceChildren(...Array.from({ length: herNeed(opp) }, () => document.createElement('i'))); $('b2').replaceChildren(...Array.from({ length: opp.need }, () => document.createElement('i'))); $('foe').textContent = opp.name;
  $('hint').className = ''; show('play'); placeFace(); nextServe();
}
function nextServe() {
  if (g.end) { g.end = ''; if (!nextGame(g.m)) return verdict(g.m) === 'lose' && Ads.canReward && !g.redo ? offerRedo() : finish(); }
  deal();
}
// 1本を配る。salt は、打たれた後に中断した時だけ変え、同じ球を見直せないようにする
function deal(salt = 0) {
  const m = g.m, rnd = g.rnd === Math.random ? Math.random : seeded(m.opp.seed + g.n * 101 + 1 + salt * 7919), side = drawSide(g.sides, rnd), kmh = speedOf(m.opp, rnd);
  g.sides.push(side); const cues = cuesFor(m, side, rnd); if (m.tell && cues[lookAt(m.habit)]) g.seen = [g.n + 1, lookAt(m.habit)];
  beginServe(side, kmh, cues);
  // 初めての試合の3本だけ、操作を1つずつ教える
  if (g.guide && g.n < 3) { $('hint').textContent = tr.how[g.n + 1]; $('hint').className = 'on guide'; s.t -= 2; if (g.n === 2) store.set('guided', 1); return; }
  // 一言だけの助け。もう見破った人と、癖が消えた後には出さない
  if (m.opp === OPPONENTS[0] && !g.hinted && g.lost >= CFG.hintAfter && m.tell && !spottedAt(g.reads)) {
    g.hinted = true; $('hint').textContent = tr.hint; $('hint').className = 'on';
    s.t -= 0.8;
  } else if (!g.n) { $('hint').textContent = m.opp.name; $('hint').className = 'on bp'; s.t -= .6; }
  else if (m.me === CFG.points - 1) { $('hint').textContent = tr.bp; $('hint').className = 'on bp'; }
}
// 得点板。丸は取ったゲーム。先に全部埋めた方が勝ち
function board() {
  const m = g.m, a = m.her >= CFG.points, b = m.me >= CFG.points, set = (id, n) => [...$(id).children].forEach((e, i) => e.classList.toggle('on', i < n));
  $('p1').textContent = a ? '★' : pointName(m.her); $('p2').textContent = b ? '★' : pointName(m.me);
  set('b1', m.game - m.won + (a ? 1 : 0)); set('b2', m.won + (b ? 1 : 0));
}
function beginServe(side, kmh, cues) {
  const target = side < 0 ? CFG.wide : CFG.middle, plan = makePlan(cues, g.pause);
  const tx = cues.toss ? -CFG.tossShift : 0;
  const path = serve(kmh, { x: CFG.serverX + tx, y: CFG.contactY, z: CFG.contactZ }, target);
  s = { side, kmh, tx, cues, plan, path, t: plan.start - Math.random() * 0.35, hitWall: performance.now() + 9e5, scale: 1, down: null, up: null, flick: null, result: null, rt: 0, bounced: 0, hit: false, floor: false, lunge: 0, fromX: CFG.eyeX, reachX: 0, contact: null };
  srv.reset(); srv.plan = plan; me.reset(); trail.visible = false; ball.visible = true;
  board(); $('kmh').textContent = ''; $('say').className = ''; $('hint').className = '';
  hush(.3, .5); music(...(g.m.me === CFG.points - 1 ? CFG.bgmPoint : CFG.bgmPlay), .3); drawRecall();
}

/* ---------- 思い出す：直前の2本を並べて、ゆっくり見返す。答えは言わない ---------- */
let replay = null;
const canRecall = () => screen === 'play' && !replay && s && !s.result && s.t < -CFG.tossTime - .5 && s.down === null && g.past.length > 1 && g.recalled !== g.m.game;
function drawRecall() { const b = !canRecall(); if ($('recall').hidden !== b) $('recall').hidden = b; }
$('recall').onclick = () => {
  if (!canRecall()) return; g.recalled = g.m.game;
  if (!srv2) { srv2 = new Server({ g: srv.mesh.geometry, h: models[cast.model].h }, cast.racket); face2 = new Face({ g: face.mesh.geometry, h: models[cast.model].h }); view.scene.add(srv2.root); view.faceScene.add(face2.root); srv2.still = false; }
  const two = g.past.slice(-2); replay = { t: Math.min(...two.map(p => p.plan.start)), age: 0, two, mine: srv.plan };
  [srv, srv2].forEach((a, i) => { a.reset(); a.roll = 0; a.plan = two[i].plan; }); me.root.visible = myShadow.visible = trail.visible = false; $('hint').className = '';
  $('replay').replaceChildren(...two.map(p => Object.assign(document.createElement('b'), { textContent: p.n }))); $('replay').hidden = false; $('hud').hidden = $('face').hidden = true; drawRecall(); hush(.12, .2);
};
function endReplay() { srv2.root.visible = face2.root.visible = false; srv.root.visible = face.root.visible = true; replay = null; $('replay').hidden = true; $('hud').hidden = $('face').hidden = false; view.whole(); beginServe(s.side, s.kmh, s.cues); }
$('replay').onclick = () => { if (replay && replay.age > .6) endReplay(); };
function tickReplay(dt) {
  const q = replay, W = innerWidth, H = innerHeight, tall = H > W; q.age += dt; q.t += dt * (q.t < -CFG.tossTime - .1 ? .75 : .5); if (q.t > .5) return endReplay();
  const calm = { ...g.m, tell: true, doubt: 0 }, list = [[srv, face], [srv2, face2]];
  list.forEach(([a, f], i) => {
    const p = q.two[i], rect = tall ? { x: 0, y: i * H / 2, w: W, h: H / 2 } : { x: i * W / 2, y: 0, w: W / 2, h: H }, d = Math.min(rect.w, rect.h) * .36;
    list.forEach(([b, e], k) => { b.root.visible = e.root.visible = k === i; }); ball.scale.setScalar(1);
    if (q.t < 0) a.ball(q.t, p.tx, ball.position); else at(p.path, q.t, ball.position);
    a.update(q.t, p.tx, ball.position, clock, dt); ballShadow.position.set(ball.position.x, .012, ball.position.z); bodyShadow.position.set(CFG.serverX, .012, CFG.serverZ + .1);
    const kick = f.kick; f.kick = null; f.update(calm, clock, dt, { plan: p.plan, t: q.t }); f.kick = kick; view.drawFace();
    cam.fov = 27; cam.position.set(CFG.serverX - 1.2, 2.0, CFG.serverZ + 10.5); cam.lookAt(CFG.serverX + (tall ? .3 : .5), 1.72, CFG.serverZ); view.shade(CFG.serverX, CFG.serverZ);
    view.half(rect, { x: rect.w - d / 2 - 14, y: rect.h - d / 2 - 14, d });
  });
}

const landX = side => side < 0 ? -5.2 : -0.75;
function resolve() {
  const st = stance(s.down, s.up), f = s.flick, res = judge(s.side, f, st, s.path.arrive, g.read);
  s.result = res; s.scale = 1; s.st = st;
  const read = !!f && !f.second && f.side === s.side && f.wall <= g.read;
  g.reads.push(!g.m.tell ? false : res === 'miss' && g.m.doubt >= 1 ? null : read);   // 癖が消えた後は数えない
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
      g.aces.push({ x0: v1.x, x, z, kmh: s.kmh });
      play('cheer', 1, .3); hush(.9, .3); music(...CFG.bgmAce, .04);          // 歓声は0.3秒遅れて来る
    } else { hush(.4, .4); play('ooh', res === 'float' ? .6 : .35, .12); play('clap', .3, .9); }
  } else {
    if (f) play('whiff', .8);
    g.lost++; hush(.5, .3); play('clap', .4, .25);
  }
  g.past.push({ n: g.n + 1, plan: s.plan, tx: s.tx, path: s.path });
  // 点と疑い。相手は、決められれば疑い、外してくれれば安心する
  const m = g.m, before = m.doubt; g.end = score(m, res); board(); $('hint').className = '';
  if (m.tell) {
    const type = res === 'ace' ? (m.doubt >= CFG.doubtFull * .6 ? 'team' : 'doubt') : before >= 1 ? 'relief' : '';
    face.kick = { type, lost: res === 'ace', t: res === 'ace' ? -.35 : -.2 };
    s.aside = type === 'team';
  }
  if (g.end === 'break') play('cheer', .8, .9, .94);
  const say = { ace: 'ace', returned: 'ret', float: 'flo', miss: 'mis', passed: 'pas' }[res], sub = { early: 'early', late: 'late', nohold: 'noh' }[st];
  $('say1').textContent = tr[say]; $('say2').textContent = sub && res !== 'ace' ? tr[sub] : '';
  $('say').className = 'on ' + res;
}

/* ---------- 指 ---------- */
const ptr = { id: null, ax: 0, ay: 0, x: 0, y: 0, time: 0, peak: 0, live: false };
const rel = ms => (ms - s.hitWall) / 1000;
const playing = () => screen === 'play' && !replay && s && !s.result && !paused && !held;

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
const hitFov = () => Math.min(62, 2 * Math.atan(Math.tan(CFG.fovHit / 2 * Math.PI / 180) * Math.max(1, .5 / cam.aspect)) * 180 / Math.PI);   // 細長い画面ほど広く映す
const eye = new THREE.Vector3(CFG.eyeX + CFG.camSide, CFG.camY, CFG.camZ);

function drawBall(prevX, prevY, prevZ, fast) {
  ballShadow.position.set(ball.position.x, .012, ball.position.z);
  trail.visible = fast;
  if (fast) {
    v1.set(prevX, prevY, prevZ).sub(ball.position); const l = v1.length();
    if (l > .001) { trail.position.copy(ball.position); trail.quaternion.setFromUnitVectors(UP, v1.divideScalar(l)); trail.scale.set(1, 1.8, 1); }
  }
}

const ring = { x: 0, y: 0, d: 0 };
function placeFace() { const b = $('face').getBoundingClientRect(); ring.x = b.left + b.width / 2; ring.y = b.top + b.height / 2; ring.d = b.width - 2; }
addEventListener('resize', placeFace);
let faceWait = 0, faceSum = 0;
function tickFace(dt, now) { // 小窓は1コマおき。トスから返球までは間引き、力を球に回す
  faceSum += dt; if (!now && (++faceWait % 2 || (s.t > -.6 && !s.result && faceWait % 8))) return;
  face.update(g.m, clock, faceSum, s); faceSum = 0; view.drawFace();
}

const idle = makePlan();
function tickTitle(dt) {
  enter(OPPONENTS[0]); srv.plan = idle;
  const b0 = idle.from, span = CFG.bounces * CFG.bounceTime, t = b0 + (clock % span);
  me.root.visible = myShadow.visible = false;
  srv.feel({ smile: .3, browL: .2, breath: .12 * Math.max(0, Math.sin(clock * 2)) }, dt, clock); srv.update(t, 0, v2.copy(ball.position).lerp(cam.position, .55), clock, dt); srv.ball(t, 0, ball.position); drawBall(0, 0, 0, false);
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

  drawRecall(); if (s.t > -CFG.tossTime - .15 && s.t < 0 && $('hint').className) $('hint').className = '';   // トスの球に文字を重ねない
  // 音のきっかけ
  while (s.bounced < s.plan.n && t >= s.plan.times[s.bounced]) { play('bounce', .7); dip(); s.bounced++; }
  if (before < -CFG.tossTime && t >= -CFG.tossTime) { hush(.03, .12); music(...CFG.bgmToss, .1); }   // トスから打球までは、ほぼ無音
  if (!s.hit && t >= 0) {
    s.hit = true; $('hint').className = ''; s.hitWall = now - t * 1000; play('hit'); $('kmh').textContent = `${Math.round(s.kmh)} km/h`;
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
  srv.aside = s.aside && s.rt > .7 ? 1 : 0; srv.roll += ((s.result === 'ace' && g.m.tell && s.rt > .3 ? .2 : 0) - srv.roll) * Math.min(1, dt * 5);
  srv.update(t, s.tx, ball.position, clock, dt); tickFace(dt);
  bodyShadow.position.set(srv.root.position.x, .012, srv.root.position.z + .15);
  if (s.flick) s.lunge += dt * s.scale;
  me.root.visible = myShadow.visible = true; me.update(s, clock, dt * s.scale, ball.position); hair.update(dt * s.scale); myShadow.position.set(me.root.position.x, .012, me.root.position.z - .12);

  // カメラ。長押しの間は肩越しに相手へ寄り、打たれたら引いて2人とも映す
  const holding = s.down !== null && s.up === null && !s.hit;
  let want, rate = 7;
  if (t < 0) want = holding ? CFG.fovHold : CFG.fovWait; else if (!s.result) { want = mix(CFG.fovHold, hitFov(), smooth(t / s.path.arrive * 1.15)); rate = 14; } else { want = s.rt < CFG.hitLook ? hitFov() : s.back ? 38 : 42; rate = 4; }
  fov += (want - fov) * Math.min(1, dt * rate);
  const cx = CFG.eyeX + CFG.camSide + (me.root.position.x - CFG.eyeX) * .8; eye.x += (cx - eye.x) * Math.min(1, dt * 10); cam.position.copy(eye);
  aim.set(CFG.serverX, mix(.95, .35, smooth((27 - fov) / 10)), CFG.serverZ);
  if (t > 0 && !s.result) aim.lerp(v2.set(eye.x + (s.flick ? 0 : .3), 1.0, 9), smooth(t / s.path.arrive) * .9);
  // 球がラケットに当たる所を、画面の中に収める
  if (t > 0) { s.meetX ??= at(s.path, s.path.arrive, v1).x; const k = s.result ? 1 - smooth((s.rt - CFG.hitLook) / .5) : smooth(t / s.path.arrive * 1.3); eye.x += ((me.root.position.x + s.meetX) / 2 + CFG.camSide * .3 - eye.x) * k * Math.min(1, dt * 12); cam.position.copy(eye); if (s.result) { aim.y = 1.2; aim.lerp(v2.set(eye.x, 1.0, 9), k * .9); } else aim.x = mix(aim.x, eye.x, k); }
  if (s.back && !s.again) aim.lerp(ball.position, .3);
  look.lerp(aim, t < 0 || s.result ? Math.min(1, dt * 6) : 1);
  cam.lookAt(look);
  if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  if (t < .02 && t > -CFG.tossTime - .5) view.shade(srv.root.position.x, srv.root.position.z); else view.shade(me.root.position.x, me.root.position.z);

  if (s.result) {
    s.rt += dt;
    if (g.end && !s.told && s.rt > CFG.resultTime - .5) { s.told = true; $('say1').textContent = g.end === 'break' ? tr.brk : tr.held; $('say2').textContent = ''; $('say').className = 'on ' + (g.end === 'break' ? 'ace' : ''); }
    if (s.rt >= CFG.resultTime + (g.end ? CFG.gameTime : 0)) { g.n++; nextServe(); }
  }
}
const look = new THREE.Vector3(CFG.serverX, 1.75, CFG.serverZ);

let last = 0, odd = false;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  if (screen === 'title' && touch && raw < .03) return;   // 題名の画面は軽く
  last = now;
  if (paused || held || screen === 'result' || screen === 'how' || screen === 'pick') return;
  const dt = Math.min(.1, Math.max(0, raw)); clock += dt;
  if (replay) { tickReplay(dt); return; }
  if (screen === 'title') tickTitle(dt); else { tickPlay(dt, now); view.pace(raw); }
  if (screen === 'title') view.render(); else if (screen === 'play') view.render(ring);
}

/* ---------- 結果とシェア ---------- */
let sum;
function finish() {
  const served = g.reads.length, spot = spottedAt(g.reads), top = g.aces.reduce((m, a) => Math.max(m, a.kmh), 0), m = g.m, v = verdict(m), i = OPPONENTS.indexOf(m.opp), champ = v === 'win' && i === OPPONENTS.length - 1;
  if (v) store.set(lossKey(m.opp), v === 'win' ? 0 : lossOf(m.opp) + 1);
  if (v === 'win' && i >= rank) { rank = i + 1; store.set('rank', rank); }
  $('rest').hidden = $('redo').hidden = true; held = false;
  sum = { redo: !!g.redo, served, spot, aces: g.aces.length, won: m.won, need: m.opp.need, kept: v === 'win' && !!spot && !m.goneAt, v, name: m.opp.name, i, daily: m.opp.daily || '', champ };
  $('rH').textContent = { win: tr.win, lose: tr.lose }[v] || tr.stop; $('result').dataset.v = v;
  $('rO').textContent = sum.daily ? `${tr.daily}  ${sum.daily}  ${sum.name}` : `${i + 1}/${OPPONENTS.length}  ${sum.name}`;
  if (sum.redo) $('rO').textContent += `\n${tr.redone}`;
  $('rN').textContent = m.won; $('rT').textContent = `/${m.opp.need}`;
  $('rS').textContent = spot ? fill(tr.spot, spot) : tr.nospot;
  // 負けたら、次に見る所を1つだけ教える
  const line = champ ? tr.champ : v === 'lose' && g.seen ? fill(tr.look, g.seen[0]).replace('{x}', tr[g.seen[1]]) : m.goneAt ? fill(tr.gone, m.goneAt) : sum.kept ? tr.kept : '';
  $('rG').hidden = !line; $('rG').textContent = line;
  $('rA').textContent = `${g.aces.length}/${served}`;
  $('rF').hidden = !top; $('rK').textContent = `${Math.round(top)} km/h`;
  const more = v === 'win' && i >= 0 && !champ; $('again').textContent = more ? tr.next : tr.again; $('again').onclick = () => { wake(); viaAd(() => newGame(more ? OPPONENTS[i + 1] : m.opp)); };
  // エースの軌道。上が相手側
  const X = x => (60 + x * 9).toFixed(1), Y = z => (118 + z * 9).toFixed(1);
  $('paths').innerHTML = g.aces.map(a => `<path d="M${X(a.x0)} ${Y(12.4)}L${X(a.x)} ${Y(a.z)}"/><circle cx="${X(a.x)}" cy="${Y(a.z)}" r="2.6"/>`).join('');
  $('panel').hidden = true; $('copy').textContent = tr.copy;
  hush(.25, .6); show('result');
}
const shareText = () => `${tr.title}\n${sum.daily ? `${tr.daily} ${sum.daily} ${sum.name}` : `${sum.name} (${sum.i + 1}/${OPPONENTS.length})`}${sum.v === 'win' ? ' ' + tr.win : ''}\n${tr.brk} ${sum.won}/${sum.need}｜${tr.ace} ${sum.aces}\n${sum.spot ? fill(tr.spot, sum.spot) + '\n' : ''}${sum.kept ? tr.kept + '\n' : ''}${sum.redo ? tr.redone + '\n' : ''}${tr.cta}\n${CFG.hashtag}`.replace(/[\u200b\u2060]/g, '');
$('share').onclick = async () => {
  const text = shareText();
  if (Ads.native) { try { await cap('Share').share({ text, url: CFG.url }); } catch { /* 取りやめ */ } return; }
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
for (const k of ['click', 'touchend', 'keydown']) addEventListener(k, wake, { passive: true });   // 題名の画面でも、最初に触れた時から曲を鳴らす
const drawMute = () => { setMuted(mute); $('mute').setAttribute('aria-pressed', String(!mute)); $('mute').classList.toggle('off', mute); };
$('mute').onclick = () => { mute = !mute; store.set('mute', mute ? '1' : '0'); drawMute(); };
$('start').onclick = () => { wake(); if (rank) openPick(); else viaAd(() => newGame(OPPONENTS[0])); };
$('daily').onclick = () => { wake(); viaAd(() => newGame(dailyOpponent(dayKey()))); };
function openPick() {
  $('list').replaceChildren(...OPPONENTS.map((o, i) => {
    const b = document.createElement('button'), lock = i > rank; b.className = 'card' + (i < rank ? ' done' : '') + (i === rank ? ' now' : ''); b.disabled = lock;
    b.append(Object.assign(new Image(), { src: `assets/face${i + 1}.webp`, alt: '', width: 192, height: 192 }), Object.assign(document.createElement('span'), { textContent: `${i + 1}  ${lock ? '?' : o.name}` })); b.dir = 'ltr';
    b.onclick = () => { wake(); viaAd(() => newGame(o)); }; return b;
  })); show('pick');
}
$('back2').onclick = () => show('title');
$('howto').onclick = () => { show('how'); $('how').scrollTop = 0; $('back').focus({ preventScroll: true }); };
$('back').onclick = () => viaAd(() => show('title'));
$('home').onclick = () => viaAd(() => { srv.reset(); srv.roll = 0; hush(0); $('rest').hidden = true; held = false; show('title'); });
$('quit').onclick = () => rest();
$('resume').onclick = () => viaAd(unrest);
$('stop').onclick = () => { replay = null; $('replay').hidden = true; $('hud').hidden = $('face').hidden = false; if (srv2) { srv2.root.visible = face2.root.visible = false; srv.root.visible = face.root.visible = true; } view.whole();
  if (g.end) { const m = g.m, was = m.goneAt; g.end = ''; nextGame(m); if (!verdict(m)) m.goneAt = was; }   // ゲームが決まった直後にやめても、その1つを数える
  if (g.reads.length) finish(); else $('home').onclick(); };

// 画面を離れたら止め、戻ったら同じ1本を最初から
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (screen === 'play' && !held) rest(); paused = true; sleep(); return; }
  paused = false; wake(); last = performance.now(); ptr.id = null;
});

/* ---------- ポーズ、やり直し、アプリだけの部分 ---------- */
const cap = name => window.Capacitor.Plugins[name];
function banner() { document.body.classList.toggle('rest', screen === 'play' && !$('rest').hidden); Ads.setBanner(screen === 'title' || screen === 'how' || screen === 'result' || (screen === 'play' && !$('rest').hidden)); }
// 決まった場面で全画面広告をはさむ。Web 版と、広告が読めない時は、そのまま進む
let waiting = false;
function viaAd(go) {
  if (!Ads.available) return go(); if (waiting) return; waiting = true;
  Ads.showInterstitial(3000).catch(() => {}).then(() => { waiting = false; go(); });
}
function rest() {
  if (screen !== 'play' || held) return; if (replay) endReplay();
  held = true; $('rest').hidden = false; ptr.id = null; hush(0, .1); music(...CFG.bgmPlay, .2); banner();
}
// 打たれる前なら同じ1本を最初から。打たれた後なら、答えを見ているので別の球にする
function unrest() {
  held = false; $('rest').hidden = true; banner(); last = performance.now(); ptr.id = null;
  if (s.result) return; if (!s.hit) return beginServe(s.side, s.kmh, s.cues);
  g.sides.pop(); deal(++salt);
}
// 負けた時だけ、最後のゲームを0対0からやり直せる。1試合に1回。球は新しく配るので、答えは分からない
let redoTimer = 0;
function offerRedo() { held = true; $('redo').hidden = false; redoTimer = setTimeout(() => $('redoNo').onclick(), 8000); }
$('redoNo').onclick = () => { if (waiting) return; clearTimeout(redoTimer); finish(); };
$('redoYes').onclick = async () => {
  if (waiting) return; waiting = true; clearTimeout(redoTimer);
  const got = await Ads.showRewarded().catch(() => ''); waiting = false; $('redo').hidden = true; held = false; last = performance.now();
  if (got !== 'rewarded') return finish();
  const m = g.m; g.redo = 1; m.game--; m.me = m.her = m.streak = 0; deal();
};
if (Ads.native) {
  document.body.classList.add('app'); document.body.classList.toggle('ads', Ads.available);
  $('ver').textContent = APP_VERSION === 'dev' ? '' : APP_VERSION;
  Ads.initDone.then(() => { $('adset').hidden = !Ads.privacyOptionsRequired; }); $('adset').onclick = () => Ads.showPrivacyOptions();
  cap('App').addListener('backButton', () => {
    if (waiting || Ads.showing) return;
    if (!$('redo').hidden) $('redoNo').onclick(); else if (held) $('resume').onclick(); else if (screen === 'play') rest();
    else if (screen === 'how') $('back').onclick(); else if (screen === 'pick') show('title'); else cap('App').exitApp();
  });
}

/* ---------- 準備。終わるまで始められない ---------- */
try { await loadAudio(); } catch (e) { console.warn('音を用意できない端末です', e); }
drawMute();
trail.visible = true; tickTitle(0); me.root.visible = true; face.update(newMatch(), 0, .1); view.drawFace(); view.r.compile(view.scene, cam); view.render(); trail.visible = false;
$('start').disabled = $('daily').disabled = false; $('start').dataset.t = 'start'; $('start').textContent = tr.start;
show('title'); requestAnimationFrame(frame);

// 自動の確認用
if (new URLSearchParams(location.search).has('debug')) window.__ra = { get s() { return s; }, get g() { return g; }, get fov() { return cam.fov; }, view, get srv() { return srv; }, me, get face() { return face; }, tickFace, newGame, OPPONENTS, finish: () => finish(), CFG }; // @web-only

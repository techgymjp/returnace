// 音は起動時にすべて用意し終える。打球や足音は波形を作り、観客の声は録音を読む
const R = 24000, bufs = {};
let ctx, master, crowd, low, top, duck, muted = false;

function make(name, sec, fn) {
  const b = ctx.createBuffer(1, Math.ceil(sec * R), R), d = b.getChannelData(0);
  fn(d); bufs[name] = b;
}
const noise = () => Math.random() * 2 - 1;

export async function loadAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain(); master.connect(ctx.destination);
  make('hit', 0.22, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = (noise() * Math.exp(-t * 90) + Math.sin(6.283 * 620 * t) * Math.exp(-t * 55) * 0.7 + Math.sin(6.283 * 190 * t) * Math.exp(-t * 30) * 0.6) * 0.8; } });
  make('ret', 0.3, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = (noise() * Math.exp(-t * 60) * 0.9 + Math.sin(6.283 * 420 * t) * Math.exp(-t * 32) + Math.sin(6.283 * 130 * t) * Math.exp(-t * 18) * 0.8) * 0.75; } });
  make('soft', 0.16, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = Math.sin(6.283 * 260 * t) * Math.exp(-t * 45) * 0.6 + noise() * Math.exp(-t * 120) * 0.3; } });
  make('bounce', 0.14, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = Math.sin(6.283 * (170 - 300 * t) * t) * Math.exp(-t * 38) * 0.7 + Math.sin(6.283 * 560 * t) * Math.exp(-t * 62) * 0.4 + noise() * Math.exp(-t * 150) * 0.2; } });
  make('step', 0.12, d => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / R; a += (noise() - a) * 0.35; d[i] = a * Math.sin(Math.PI * Math.min(1, t / 0.12)) * 0.7; } });
  make('whiff', 0.22, d => { let a = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length; a += (noise() - a) * (0.08 + 0.35 * u); d[i] = a * Math.sin(Math.PI * u) * 0.9; } });
  crowd = ctx.createGain(); crowd.gain.value = 0; crowd.connect(master);
  // BGM。low は静かな層、top は旋律と打楽器
  [low, top] = [0, 0].map(() => { const g = ctx.createGain(); g.gain.value = 0; return g; }); duck = ctx.createGain(); low.connect(duck); top.connect(duck); duck.connect(master);
  // 観客の音や曲が読めなくても、遊びは止めない
  await Promise.all(['cheer', 'clap', 'ooh', 'murmur', 'bgm_low', 'bgm_top'].map(async n => {
    try { const r = await fetch(`assets/${n}.mp3`); if (!r.ok) throw r.status; const a = await r.arrayBuffer(); bufs[n] = await new Promise((ok, ng) => { const p = ctx.decodeAudioData(a, ok, ng); if (p && p.catch) p.catch(ng); }); } catch (e) { console.warn('音を読めません', n, e); }
  }));
}

let looping = false;
// 端末の決まりで、最初のひと押しの中でだけ鳴らし始められる
export function wake() {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (looping) return; looping = true;
  const at = ctx.currentTime + .05;   // 曲の2つの層は、同じ瞬間に始めて拍をそろえる
  for (const [n, sec, to] of [['murmur', 8, crowd], ['bgm_low', 128 / 9, low], ['bgm_top', 256 / 9, top]]) {
    if (!bufs[n]) continue;
    const s = ctx.createBufferSource(); s.buffer = bufs[n]; s.loop = true; s.loopStart = .5; s.loopEnd = .5 + sec; s.connect(to); s.start(at, .5);
  }
}
export function sleep() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
export function play(name, gain = 1, delay = 0, rate = 1) {
  if (!ctx || ctx.state !== 'running' || !bufs[name]) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = bufs[name]; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g); g.connect(master); s.start(ctx.currentTime + delay);
}
export function hush(level, sec = 0.25) { if (ctx) crowd.gain.setTargetAtTime(level, ctx.currentTime, sec); }
export function music(a, b, sec = .5) { if (ctx) { low.gain.setTargetAtTime(a, ctx.currentTime, sec); top.gain.setTargetAtTime(b, ctx.currentTime, sec); } }
// 球をつく音の間だけ、曲を引っ込める。つく回数は癖の手がかりなので、必ず聞こえるようにする
export function dip() { if (!ctx) return; const t = ctx.currentTime; duck.gain.setTargetAtTime(.2, t, .012); duck.gain.setTargetAtTime(1, t + .13, .07); }
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 1; return muted; }

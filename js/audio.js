// 音は起動時にすべて波形として作り終える。遊んでいる間の読み込みはない
const R = 24000, bufs = {};
let ctx, master, crowd, muted = false;

function make(name, sec, fn) {
  const b = ctx.createBuffer(1, Math.ceil(sec * R), R), d = b.getChannelData(0);
  fn(d); bufs[name] = b;
}
const noise = () => Math.random() * 2 - 1;

function bandCrowd(d, lo, hi) { // 低域と高域を削った雑音で、人のざわめきを作る
  let a = 0, b = 0, w = 0;
  for (let i = 0; i < d.length; i++) {
    const n = noise(); a += (n - a) * hi; b += (a - b) * lo;
    if (i % 1600 === 0) w = 0.75 + Math.random() * 0.5;
    d[i] = (a - b) * w;
  }
}

export function loadAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain(); master.connect(ctx.destination);
  make('hit', 0.22, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = (noise() * Math.exp(-t * 90) + Math.sin(6.283 * 620 * t) * Math.exp(-t * 55) * 0.7 + Math.sin(6.283 * 190 * t) * Math.exp(-t * 30) * 0.6) * 0.8; } });
  make('ret', 0.3, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = (noise() * Math.exp(-t * 60) * 0.9 + Math.sin(6.283 * 420 * t) * Math.exp(-t * 32) + Math.sin(6.283 * 130 * t) * Math.exp(-t * 18) * 0.8) * 0.75; } });
  make('soft', 0.16, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = Math.sin(6.283 * 260 * t) * Math.exp(-t * 45) * 0.6 + noise() * Math.exp(-t * 120) * 0.3; } });
  make('bounce', 0.14, d => { for (let i = 0; i < d.length; i++) { const t = i / R; d[i] = Math.sin(6.283 * (170 - 300 * t) * t) * Math.exp(-t * 38) * 0.8 + noise() * Math.exp(-t * 150) * 0.2; } });
  make('step', 0.12, d => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / R; a += (noise() - a) * 0.35; d[i] = a * Math.sin(Math.PI * Math.min(1, t / 0.12)) * 0.7; } });
  make('whiff', 0.22, d => { let a = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length; a += (noise() - a) * (0.08 + 0.35 * u); d[i] = a * Math.sin(Math.PI * u) * 0.9; } });
  make('cheer', 2.2, d => { bandCrowd(d, 0.09, 0.5); for (let i = 0; i < d.length; i++) { const t = i / R; d[i] *= Math.min(1, t / 0.12) * Math.exp(-t * 1.3) * 2.6; if (Math.random() < 0.004) for (let k = 0; k < 90 && i + k < d.length; k++) d[i + k] += noise() * Math.exp(-k / 18) * 0.5 * Math.exp(-t * 0.9); } });
  make('crowd', 3, d => { bandCrowd(d, 0.05, 0.22); const f = 4800; for (let i = 0; i < f; i++) { const u = i / f; d[d.length - f + i] = d[d.length - f + i] * (1 - u) + d[i] * u * 0.98; } });
  crowd = ctx.createGain(); crowd.gain.value = 0; crowd.connect(master);
}

let looping = false;
// 端末の決まりで、最初のひと押しの中でだけ鳴らし始められる
export function wake() {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (!looping) {
    looping = true;
    const s = ctx.createBufferSource(); s.buffer = bufs.crowd; s.loop = true; s.connect(crowd); s.start();
  }
}
export function sleep() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
export function play(name, gain = 1, delay = 0, rate = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = bufs[name]; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g); g.connect(master); s.start(ctx.currentTime + delay);
}
export function hush(level, sec = 0.25) { if (ctx) crowd.gain.setTargetAtTime(level, ctx.currentTime, sec); }
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 1; return muted; }

import { CFG } from './config.js';

export const speedOf = n => Math.min(CFG.speedMax, CFG.speedStart + CFG.speedStep * Math.floor(n / CFG.speedEvery));

// コースのくじ。-1が外（画面の左）、1が真ん中（画面の右）
export function drawSide(past, rnd = Math.random) {
  const last = past.slice(-CFG.maxSameSide);
  if (last.length === CFG.maxSameSide && last.every(s => s === last[0])) return -last[0];
  return rnd() < 0.5 ? -1 : 1;
}

// 離し方。押した時刻と離した時刻は、打つ瞬間からの秒
export function stance(down, up) {
  if (down === null || down > -CFG.holdMin) return 'nohold';
  if (up !== null && up < CFG.releaseEarly) return 'early';
  if (up === null || up > CFG.releaseLate) return 'late';
  return 'good';
}

// flick: {side, wall(打たれてからの実時間), sim(ゲーム内の時間), power, second(はじき直し)}
export function judge(side, flick, st, arrive) {
  if (!flick) return 'passed';
  if (flick.side !== side) return 'miss';
  const delay = { nohold: CFG.delayNoHold, early: CFG.delayEarly, late: CFG.delayLate, good: 0 }[st];
  const spare = arrive - (Math.max(0, flick.sim) + delay + CFG.moveTime);
  if (spare < -CFG.floatGrace) return 'passed';
  if (spare < 0 || flick.second || flick.wall > CFG.okTime || flick.power < CFG.powerMin) return 'float';
  return flick.wall <= CFG.readTime && flick.power >= CFG.powerAce ? 'ace' : 'returned';
}

// 何本目で見破ったか。早く正しく読めた球が続いた、最初の1本
export function spottedAt(reads) {
  for (let i = 0; i + CFG.spotRun <= reads.length; i++)
    if (reads.slice(i, i + CFG.spotRun).every(Boolean)) return i + 1;
  return 0;
}

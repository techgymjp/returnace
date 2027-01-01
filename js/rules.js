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
// null は、疑われている時に逆へ振った球。わざと外したと見て飛ばす代わりに、もう1本続くことを求める
export function spottedAt(reads) {
  for (let i = 0; i < reads.length; i++) {
    let hit = 0, skip = 0;
    for (let k = i; k < reads.length && (reads[k] || (hit && reads[k] === null)); k++) { if (reads[k]) hit++; else skip = 1; if (hit >= CFG.spotRun + skip) return i + 1; }
  }
  return 0;
}

// 疑い。続けて決めるほど早くたまり、わざと外すと下がる
export function doubtAfter(doubt, streak, res) {
  const d = res === 'ace' ? CFG.doubtAce + CFG.doubtStreak * (streak - 1)
    : { miss: CFG.doubtMiss, float: CFG.doubtFloat, returned: CFG.doubtReturned, passed: CFG.doubtPassed }[res];
  return Math.max(0, Math.min(CFG.doubtFull, doubt + d));
}
export const newMatch = () => ({ me: 0, her: 0, game: 0, won: 0, doubt: 0, streak: 0, tell: true, goneAt: 0 });
// 1本の結果を点に入れる。ゲームが終わったら 'break' か 'held' を返す
export function score(m, res) {
  if (res === 'ace') { m.me++; m.streak++; } else { m.her++; m.streak = 0; }
  if (m.tell) m.doubt = doubtAfter(m.doubt, m.streak, res);
  return m.me >= CFG.points ? 'break' : m.her >= CFG.points ? 'held' : '';
}
// 次のゲームへ。疑われきっていたら、癖を直してくる
export function nextGame(m) {
  if (m.me >= CFG.points) m.won++;
  m.game++; m.me = m.her = 0;
  if (m.game < CFG.games && m.tell && m.doubt >= CFG.doubtFull) { m.tell = false; m.goneAt = m.game + 1; }
  return m.game < CFG.games;
}
export const pointName = n => ['0', '15', '30', '40'][Math.min(3, n)];

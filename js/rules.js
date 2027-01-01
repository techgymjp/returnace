import { CFG } from './config.js';
import { OPPONENTS, DAILY } from './opponents.js';

// 1本ごとの球速。毎回ちがう速さになり、後の相手ほど速い球が多い
export const speedOf = (opp, rnd = Math.random) => CFG.speedMin + (CFG.speedMax - CFG.speedMin) * rnd() ** (1 / opp.fast);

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
export function judge(side, flick, st, arrive, read = CFG.readTime) {
  if (!flick) return 'passed';
  if (flick.side !== side) return 'miss';
  const delay = { nohold: CFG.delayNoHold, early: CFG.delayEarly, late: CFG.delayLate, good: 0 }[st];
  const spare = arrive - (Math.max(0, flick.sim) + delay + CFG.moveTime);
  if (spare < -CFG.floatGrace) return 'passed';
  if (spare < 0 || flick.second || flick.wall > CFG.okTime || flick.power < CFG.powerMin) return 'float';
  return flick.wall <= read && flick.power >= CFG.powerAce ? 'ace' : 'returned';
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
export const newMatch = (opp = OPPONENTS[0]) => ({ opp, habit: opp.habit, me: 0, her: 0, game: 0, won: 0, doubt: 0, streak: 0, tell: true, goneAt: 0 });
// 1本の結果を点に入れる。ゲームが終わったら 'break' か 'held' を返す
export function score(m, res) {
  if (res === 'ace') { m.me++; m.streak++; } else { m.her++; m.streak = 0; }
  if (m.tell) m.doubt = doubtAfter(m.doubt, m.streak, res);
  return m.me >= CFG.points ? 'break' : m.her >= CFG.points ? 'held' : '';
}
// 勝敗。自分は need ゲーム、相手は残りを取れば勝ち
export const herNeed = opp => CFG.games - opp.need + 1;
export const verdict = m => m.won >= m.opp.need ? 'win' : m.game - m.won >= herNeed(m.opp) ? 'lose' : '';
// 次のゲームへ。疑われきっていたら癖を直してくる。別の癖が出る相手もいる
export function nextGame(m) {
  if (m.me >= CFG.points) m.won++;
  m.game++; m.me = m.her = 0;
  if (verdict(m)) return false;
  if (m.tell && m.doubt >= CFG.doubtFull) {
    m.goneAt = m.game + 1; const next = m.opp.spare;
    if (next && m.habit !== next) { m.habit = next; m.doubt = 0; } else m.tell = false;
  }
  return true;
}
export const pointName = n => ['0', '15', '30', '40'][Math.min(3, n)];

// この1本で見せるしぐさ。habit は読める癖、noise はコースと関係のないしぐさ
export function cuesFor(m, side, rnd = Math.random) {
  const c = { toss: 0, bounce: 0, grip: 0, mouth: 0, glance: 0 }, o = m.opp, a = rnd(), b = rnd();
  if (m.tell) {
    if (m.habit === 'double') { // 3回つけば外。ただし口も結べば真ん中
      if (side < 0) c.bounce = 1; else if (a < .5) c.bounce = c.mouth = 1;
    } else {
      let on = side === (m.habit === 'bounce' ? 1 : -1) && a < o.rate;
      if (o.fake && m.habit === o.habit && m.me === CFG.points - 1) on = side !== -1;   // 大事な点でだけ裏切る
      c[m.habit] = on ? 1 : 0;
    }
  }
  o.noise.forEach((k, i) => { if (m.habit !== k && (m.habit !== 'double' || (k !== 'bounce' && k !== 'mouth')) && (i ? rnd() : b) < .35) c[k] = 1; });
  return c;
}
// 同じ相手に負け続けた時の、締切のゆるめ方
export const readLimit = (opp, losses = 0) => opp.read + CFG.help * Math.min(CFG.helpMax, losses);
// 負けた時に教える、次に見る所
export const lookAt = habit => habit === 'double' ? 'mouth' : habit;

// 種を決めた乱数。今日のサーバーで、世界中が同じ相手と球になる
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
export function dailyOpponent(key) {
  const seed = Number(key.replaceAll('-', '')) * 7919, r = seeded(seed), pick = a => a[Math.floor(r() * a.length)], kinds = ['toss', 'bounce', 'grip', 'mouth', 'glance'];
  const habit = pick(kinds), rest = kinds.filter(k => k !== habit), model = pick(['server', 'player']);
  return { name: pick(DAILY.names), model, read: .30, need: 3, fast: 1, rate: .9, habit, spare: '', noise: [pick(rest)], seed, daily: key,
    look: { skin: pick(DAILY.skin), hair: pick(DAILY.hair), top: pick(DAILY.top), low: pick(DAILY.low), band: pick(DAILY.band), drop: [[], ['band'], ['tail']][Math.floor(r() * 3)] }, racket: pick(DAILY.racket) };
}

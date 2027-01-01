import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../js/config.js';
import { serve } from '../js/physics.js';
import { cuesFor, dailyOpponent, drawSide, herNeed, seeded, verdict, judge, newMatch, readLimit, nextGame, score, speedOf, spottedAt, stance } from '../js/rules.js';
import { OPPONENTS } from '../js/opponents.js';
import { LANGS, T } from '../js/i18n.js';

const from = { x: CFG.serverX, y: CFG.contactY, z: CFG.contactZ };

test('球の飛ぶ時間が目安に合い、ネットを越える', () => {
  for (const [kmh, want] of [[160, 0.80], [200, 0.64], [220, 0.58]])
    for (const c of [CFG.wide, CFG.middle]) {
      const p = serve(kmh, from, c);
      assert.ok(Math.abs(p.arrive - want) < 0.03, `${kmh}: ${p.arrive}`);
    }
  for (let k = 190; k <= 264; k += 4.2) for (const c of [CFG.wide, CFG.middle]) {
    const p = serve(k, from, c), net = p.pts.find(q => q[2] >= 0), hit = p.pts.find(q => q[2] >= CFG.hitZ);
    assert.ok(net[1] > 1.0, `${k} net ${net[1]}`);
    assert.ok(hit[1] > 0.5 && hit[1] < 1.7, `${k} hit ${hit[1]}`);
  }
});
test('球速は1本ごとに200〜263.4キロで変わり、後の相手ほど速い球が多い', () => {
  const avg = OPPONENTS.map((o, i) => { const r = seeded(i + 1), v = Array.from({ length: 4000 }, () => speedOf(o, r)); assert.ok(Math.min(...v) >= 200 && Math.min(...v) < 215 && Math.max(...v) <= 263.4 && Math.max(...v) > 260, o.name); return v.reduce((a, b) => a + b) / v.length; });
  for (let i = 1; i < avg.length; i++) assert.ok(avg[i] > avg[i - 1]);
});
test('同じ側は4回続かない', () => {
  const s = []; for (let i = 0; i < 5000; i++) s.push(drawSide(s));
  for (let i = 3; i < s.length; i++) assert.ok(new Set(s.slice(i - 3, i + 1)).size > 1);
});
test('読んだ時だけエースになる', () => {
  const f = (wall, o = {}) => ({ side: -1, wall, sim: wall * CFG.slowmo, power: 0.8, ...o });
  assert.equal(judge(-1, f(0.25), 'good', 0.64), 'ace');
  assert.equal(judge(-1, f(0.45), 'good', 1.1), 'returned');
  assert.equal(judge(-1, f(0.51), 'good', 0.64), 'float');
  assert.equal(judge(-1, f(0.8), 'good', 0.64), 'passed');
  assert.equal(judge(1, f(0.25), 'good', 0.64), 'miss');
  assert.equal(judge(-1, null, 'good', 0.64), 'passed');
  assert.equal(judge(-1, f(0.35), 'nohold', 0.64), 'passed');
});
test('負け続けると締切がゆるむが、見てから反応しただけではエースにならない', () => {
  for (const o of OPPONENTS) { assert.ok(readLimit(o, 2) > readLimit(o)); assert.ok(readLimit(o, 99) < .41); assert.equal(readLimit(o, 3), readLimit(o, 99)); }
});
test('離し方', () => {
  assert.equal(stance(null, null), 'nohold');
  assert.equal(stance(-0.9, -0.5), 'early');
  assert.equal(stance(-0.9, 0.05), 'good');
  assert.equal(stance(-0.9, null), 'late');
});
test('見破った本数', () => {
  assert.equal(spottedAt([0, 1, 0, 1, 1, 1]), 4);
  assert.equal(spottedAt([1, 1, 0]), 0);
  assert.equal(spottedAt([0, 1, 1, null, 1, 1]), 2);   // わざと外した球は飛ばす
  assert.equal(spottedAt([1, 1, null, 1]), 0);
});
// 試合を通す。癖が読める間はほぼ当たり、癖が消えたら勘（半分）。癖が替わったら6本かけて見つけ直す
function play(opp, how, seed) {
  const rnd = seeded(seed), m = newMatch(opp); let n = 0, from = how.know ? 0 : 6, last = m.habit;
  do { let end = ''; while (!end) {
    if (m.habit !== last) { last = m.habit; from = n + 6; }
    const read = m.tell && n >= from && !how.guess, fake = how.hide && read && m.her < 3 && m.doubt >= CFG.doubtFull * .45;
    end = score(m, !fake && rnd() < (read ? (1 - (1 - opp.rate) / 2) * .95 : .5) ? 'ace' : 'miss'); n++;
  } } while (nextGame(m));
  return m;
}
const wins = (opp, how) => { let n = 0; for (let i = 1; i <= 500; i++) n += verdict(play(opp, how, i * 7919)) === 'win'; return n / 500; };
test('決め続けると、次のゲームから癖が消える', () => {
  const m = newMatch(); let end = ''; for (let i = 0; i < 4; i++) { assert.ok(m.tell); end = score(m, 'ace'); }
  assert.equal(end, 'break'); assert.equal(m.tell, true); nextGame(m); assert.equal(m.tell, false); assert.equal(m.goneAt, 2); assert.equal(m.won, 1);
});
test('別の癖を持つ相手は、直した後にそちらが出る', () => {
  const m = newMatch(OPPONENTS[2]); for (let i = 0; i < 4; i++) score(m, 'ace'); nextGame(m);
  assert.equal(m.tell, true); assert.equal(m.habit, OPPONENTS[2].spare); assert.equal(m.doubt, 0);
});
test('勝つのは、先に丸を埋めた方', () => {
  const m = newMatch(OPPONENTS[3]); assert.equal(herNeed(m.opp), 2);
  for (let g = 0; g < 2; g++) { assert.equal(verdict(m), ''); for (let i = 0; i < 4; i++) score(m, 'passed'); nextGame(m); }
  assert.equal(verdict(m), 'lose');
});
test('どの相手も、読んで隠す人が勘の人より大きく勝ち、後の相手は勘では勝ちにくい', () => {
  OPPONENTS.forEach((o, i) => {
    const guess = wins(o, { guess: true }), open = wins(o, { know: true }), hide = wins(o, { know: true, hide: true });
    assert.ok(hide > .85 && hide >= open && hide > guess, `${o.name} ${guess} ${open} ${hide}`); if (i > 2) assert.ok(guess < .4 && hide - open > .2, `${o.name} ${guess} ${open} ${hide}`);
  });
});
test('癖はコースを伝え、ほかのしぐさは伝えない', () => {
  const rnd = seeded(3), freq = (m, k, side) => { let n = 0; for (let i = 0; i < 4000; i++) n += cuesFor(m, side, rnd)[k]; return n / 4000; };
  for (const o of OPPONENTS) {
    const m = newMatch(o); if (o.habit !== 'double') assert.ok(Math.abs(freq(m, o.habit, -1) - freq(m, o.habit, 1)) > .85, o.name);
    for (const k of o.noise) assert.ok(Math.abs(freq(m, k, -1) - freq(m, k, 1)) < .06, o.name + k);
    m.tell = false; assert.ok(Math.abs(freq(m, 'toss', -1) - freq(m, 'toss', 1)) < .06);
  }
  const d = newMatch(OPPONENTS[4]); for (let i = 0; i < 300; i++) { const a = cuesFor(d, -1, rnd), b = cuesFor(d, 1, rnd); assert.ok(a.bounce && !a.mouth); assert.equal(b.bounce, b.mouth); }
  const z = newMatch(OPPONENTS[5]); z.me = 3; assert.ok(cuesFor(z, 1, rnd).glance && !cuesFor(z, -1, rnd).glance);
});
test('今日のサーバーは、同じ日なら誰でも同じ', () => {
  assert.deepEqual(dailyOpponent('2027-01-01'), dailyOpponent('2027-01-01')); assert.notDeepEqual(dailyOpponent('2027-01-01'), dailyOpponent('2027-01-02'));
  const kinds = new Set(); for (let d = 1; d <= 28; d++) { const o = dailyOpponent(`2027-02-${String(d).padStart(2, '0')}`); kinds.add(o.habit); assert.ok(!o.noise.includes(o.habit)); } assert.equal(kinds.size, 5);
});
test('20言語がすべてそろっている', () => {
  assert.equal(LANGS.length, 20);
  const keys = Object.keys(T.ja).sort();
  for (const [c] of LANGS) {
    assert.deepEqual(Object.keys(T[c]).sort(), keys, c);
    for (const k of keys) assert.ok(k === 'how' ? T[c].how.length === 7 && T[c].how.every(Boolean) : T[c][k], `${c}.${k}`);
    assert.ok(T[c].spot.includes('{n}') && T[c].how[4].includes('{n}') && T[c].gone.includes('{n}') && T[c].look.includes('{n}') && T[c].look.includes('{x}'), c);
  }
});

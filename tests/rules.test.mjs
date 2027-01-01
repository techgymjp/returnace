import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../js/config.js';
import { serve } from '../js/physics.js';
import { drawSide, judge, newMatch, nextGame, score, speedOf, spottedAt, stance } from '../js/rules.js';
import { LANGS, T } from '../js/i18n.js';

const from = { x: CFG.serverX, y: CFG.contactY, z: CFG.contactZ };

test('球の飛ぶ時間が目安に合い、ネットを越える', () => {
  for (const [kmh, want] of [[160, 0.80], [200, 0.64], [220, 0.58]])
    for (const c of [CFG.wide, CFG.middle]) {
      const p = serve(kmh, from, c);
      assert.ok(Math.abs(p.arrive - want) < 0.03, `${kmh}: ${p.arrive}`);
    }
  for (let k = 120; k <= 200; k += 10) for (const c of [CFG.wide, CFG.middle]) {
    const p = serve(k, from, c), net = p.pts.find(q => q[2] >= 0), hit = p.pts.find(q => q[2] >= CFG.hitZ);
    assert.ok(net[1] > 1.0, `${k} net ${net[1]}`);
    assert.ok(hit[1] > 0.5 && hit[1] < 1.7, `${k} hit ${hit[1]}`);
  }
});
test('速さは3本ごとに10キロ上がり、200で止まる', () => {
  assert.deepEqual([0, 2, 3, 23, 24, 26, 40].map(speedOf), [120, 120, 130, 190, 200, 200, 200]);
});
test('同じ側は4回続かない', () => {
  const s = []; for (let i = 0; i < 5000; i++) s.push(drawSide(s));
  for (let i = 3; i < s.length; i++) assert.ok(new Set(s.slice(i - 3, i + 1)).size > 1);
});
test('読んだ時だけエースになる', () => {
  const f = (wall, o = {}) => ({ side: -1, wall, sim: wall * CFG.slowmo, power: 0.8, ...o });
  assert.equal(judge(-1, f(0.25), 'good', 0.64), 'ace');
  assert.equal(judge(-1, f(0.45), 'good', 1.1), 'returned');
  assert.equal(judge(-1, f(0.48), 'good', 0.64), 'float');
  assert.equal(judge(-1, f(0.8), 'good', 0.64), 'passed');
  assert.equal(judge(1, f(0.25), 'good', 0.64), 'miss');
  assert.equal(judge(-1, null, 'good', 0.64), 'passed');
  assert.equal(judge(-1, f(0.3), 'nohold', 0.64), 'passed');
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
// 遊び方ごとに5ゲームを通す。癖がある間は読めて、消えた後は勘（当たりは半分）
function play(hide, seed) {
  let x = seed; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const m = newMatch();
  do { let end = ''; while (!end) end = score(m, hide(m, rnd) ? 'miss' : m.tell || rnd() < .5 ? 'ace' : 'miss'); } while (nextGame(m));
  return m;
}
const watch = m => m.tell && m.her < 3 && m.doubt >= CFG.doubtFull * .45; // 顔が曇ったら外す
const mean = f => { let n = 0; for (let i = 1; i <= 400; i++) n += play(f, i * 7919).won; return n / 400; };
test('決め続けると、次のゲームから癖が消える', () => {
  const m = newMatch(); let end = ''; for (let i = 0; i < 4; i++) { assert.ok(m.tell); end = score(m, 'ace'); }
  assert.equal(end, 'break'); assert.equal(m.tell, true); nextGame(m); assert.equal(m.tell, false); assert.equal(m.goneAt, 2); assert.equal(m.won, 1);
});
test('わざと外すと疑いが下がり、癖が残る', () => {
  const m = play(watch, 1);
  assert.equal(m.tell, true); assert.equal(m.won, CFG.games);
});
test('隠した人の方が、隠さない人より多くブレークする', () => {
  const open = mean(() => false), hide = mean(watch);
  assert.ok(hide - open > 1, `${hide} / ${open}`);
});
test('20言語がすべてそろっている', () => {
  assert.equal(LANGS.length, 20);
  const keys = Object.keys(T.ja).sort();
  for (const [c] of LANGS) {
    assert.deepEqual(Object.keys(T[c]).sort(), keys, c);
    for (const k of keys) assert.ok(k === 'how' ? T[c].how.length === 6 && T[c].how.every(Boolean) : T[c][k], `${c}.${k}`);
    assert.ok(T[c].spot.includes('{n}') && T[c].how[4].includes('{n}') && T[c].gone.includes('{n}'), c);
  }
});

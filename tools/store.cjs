// Google Play 用の画像を作る：先に npm start、次に node tools/store.cjs ja（または en）
const { chromium } = require('playwright'), path = require('path'), lang = process.argv[2] || 'ja', out = n => path.join(__dirname, `../docs/store/${n}.png`);
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true })).newPage();
  await p.addInitScript(() => { localStorage.setItem('returnace.rank', '3'); localStorage.setItem('returnace.guided', '1'); });
  await p.goto(`http://localhost:8080/?debug&lang=${lang}`); await p.waitForSelector('#start:not([disabled])');
  const until = (f, a) => p.waitForFunction(f, a, { polling: 'raf', timeout: 60000 }), shot = async n => { await p.screenshot({ path: out(`${lang}-${n}`) }); };
  const game = (i, me, her) => p.evaluate(([i, me, her]) => { const A = __ra; A.newGame(A.OPPONENTS[i]); const m = A.g.m; m.game = 2; m.won = 1; m.me = me; m.her = her; }, [i, me, her]);
  const key = (t, c) => p.evaluate(([t, c]) => dispatchEvent(new KeyboardEvent(t, { code: c })), [t, c]);
  // 1本返す。画面の中で時刻を見て操作し、撮る間だけ止める
  const freeze = (k, t) => p.evaluate(([k, t]) => new Promise(done => { const R = window.raf0 ||= window.requestAnimationFrame.bind(window); const look = () => { if (__ra.s[k] > t) { window.requestAnimationFrame = f => { window.held = f; return 0; }; setTimeout(done, 300); } else R(look); }; look(); }), [k, t]);
  const go = () => p.evaluate(() => { window.requestAnimationFrame = raf0; raf0(held); });
  await game(0, 2, 1);
  await p.evaluate(() => { const A = __ra, k = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c })); let n = 0; A.s.t = -1.1;
    const play = () => { const s = A.s; if (n === 0 && s.t > -.9) { k('keydown', 'Space'); n = 1; } else if (n === 1 && s.t >= -.02) { k('keyup', 'Space'); n = 2; } else if (n === 2 && s.t > .02) { k('keydown', s.side < 0 ? 'ArrowLeft' : 'ArrowRight'); n = 3; } if (n < 3) setTimeout(play, 4); }; play(); });
  await freeze('t', -.4); await shot(1); await go(); await freeze('rt', .35); console.log(lang, await p.evaluate(() => __ra.s.result)); await shot(2); await go();
  // 疑いの顔
  await game(3, 2, 1); await p.evaluate(() => { const A = __ra; A.g.m.doubt = 4.5; A.s.t = A.s.plan.start; }); await p.waitForTimeout(1200); await shot(3);
  // 相手を選ぶ
  await p.click('#quit'); await p.click('#stop'); await p.click('#start'); await p.waitForTimeout(500); await shot(4);
  // 2本を見返す
  await p.evaluate(() => { __ra.CFG.resultTime = .2; __ra.newGame(__ra.OPPONENTS[1]); });
  for (let n = 0; n < 2; n++) { await p.evaluate(() => { __ra.s.t = -.2; }); await until(k => __ra.g.n > k, n); }
  await until(() => !document.getElementById('recall').hidden); await p.click('#recall'); await p.waitForTimeout(4200); await shot(5);
  await b.close();
})();

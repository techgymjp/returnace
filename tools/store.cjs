// Google Play 用の画像（スクリーンショット6枚とフィーチャーグラフィック）を、言語ごとに作る
// 先に npm start、次に node tools/store.cjs ja en …（何も書かなければ全言語）。見出しの文は tools/store-text.json。FEATURE=1 を付けるとフィーチャーグラフィックだけ
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), TEXT = require('./store-text.json'), langs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TEXT);
const SHOTS = ['read', 'ace', 'hide', 'rivals', 'compare', 'daily'], FONT = `system-ui,'Noto Sans','Noto Sans CJK JP','Noto Sans Thai','Noto Sans Arabic','Noto Sans Devanagari','Noto Sans Bengali','Noto Sans Tamil',sans-serif`;
async function one(b, lang) {
  const { code, name, cap } = TEXT[lang], dir = path.join(__dirname, '../docs/store/play', code), rtl = lang === 'ar' || lang === 'ur'; fs.mkdirSync(dir + '/screenshots', { recursive: true });
  const c = await b.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(), art = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  p.setDefaultTimeout(150000); art.setDefaultTimeout(150000);
  p.on('pageerror', e => console.log(lang, 'ERR', e.message));
  await p.addInitScript(() => { localStorage.setItem('returnace.rank', '3'); localStorage.setItem('returnace.guided', '1'); });
  await p.goto(`http://localhost:8080/?debug&lang=${lang}`); await p.waitForSelector('#start:not([disabled])');
  // 実際の画面を、見出しの下に置く
  const shot = async n => {
    const img = (await p.screenshot({ type: 'jpeg', quality: 95 })).toString('base64');
    await art.setContent(`<body style="margin:0;width:1080px;height:1920px;overflow:hidden;background:linear-gradient(#1f7276,#16323f);font-family:${FONT};color:#fff8ea"><div id="h" dir="${rtl ? 'rtl' : 'ltr'}" style="position:absolute;left:50px;right:50px;top:36px;height:270px;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:900;line-height:1.28;white-space:pre"><span>${cap[n - 1]}</span></div><img src="data:image/jpeg;base64,${img}" style="position:absolute;left:96px;top:330px;width:888px;border-radius:36px 36px 0 0;box-shadow:0 0 0 8px #e9ff3d"></body>`);
    await art.evaluate(() => { const s = document.querySelector('span'), h = document.getElementById('h'); let f = 92; do { h.style.fontSize = f + 'px'; f -= 3; } while ((s.offsetWidth > 960 || s.offsetHeight > 264) && f > 40); return document.fonts.ready; });
    await art.waitForFunction(() => document.images[0].complete); await art.screenshot({ path: `${dir}/screenshots/${n}-${SHOTS[n - 1]}.jpg`, type: 'jpeg', quality: 90 });
  };
  await p.waitForTimeout(900); await shot(6);
  const game = (i, me, her) => p.evaluate(([i, me, her]) => { const A = __ra; A.newGame(A.OPPONENTS[i]); const m = A.g.m; m.game = 2; m.won = 1; m.me = me; m.her = her; }, [i, me, her]);
  const until = (f, a) => p.waitForFunction(f, a, { polling: 'raf', timeout: 60000 });
  // 時刻を手で進める。どの端末で撮っても同じ場面になる
  await p.evaluate(() => new Promise(r => { window.raf0 = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => { window.held = f; r(); return 0; }; }));
  await p.evaluate(() => { window.T = performance.now() + 1000; window.step = n => { for (let i = 0; i < n; i++) { T += 1000 / 60; held(T); } }; });
  await game(0, 2, 1);
  const act = f => p.evaluate(f);
  await act(() => { const k = window.key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c })), s = () => __ra.s; s().t = -1.3; while (s().t < -.9) step(1); k('keydown', 'Space'); while (s().t < -.38) step(1); }); await shot(1);
  await act(() => { const s = () => __ra.s; while (s().t < -.01) step(1); s().hitWall = T - s().t * 1000; key('keyup', 'Space'); while (s().t < .03) step(1); key('keydown', s().side < 0 ? 'ArrowLeft' : 'ArrowRight'); while (!(s().rt > .04)) step(1); }); const res = await act(() => __ra.s.result); await p.waitForTimeout(700); await shot(2);
  await game(3, 2, 1); await act(() => { const A = __ra; A.g.m.doubt = 4.5; A.s.t = A.s.plan.start; step(75); }); await p.waitForTimeout(300); await shot(3);
  await p.click('#quit'); await p.click('#stop'); await p.click('#start'); await p.waitForTimeout(600); await shot(4);
  await act(() => { const A = __ra; A.CFG.resultTime = .2; A.newGame(A.OPPONENTS[1]); for (let n = 0; n < 2; n++) { A.s.t = -.2; let i = 0; while (A.g.n === n && i++ < 900) step(1); } step(20); }); await p.click('#recall'); await act(() => step(175)); await p.waitForTimeout(200); await shot(5);
  console.log(lang, res); await c.close(); await art.context().close();
}
// フィーチャーグラフィック
async function feature(b, lang) {
  const { code, name, cap } = TEXT[lang], dir = path.join(__dirname, '../docs/store/play', code), rtl = lang === 'ar' || lang === 'ur'; fs.mkdirSync(dir, { recursive: true });
  const q = await (await b.newContext({ viewport: { width: 1024, height: 500 } })).newPage(); q.setDefaultTimeout(150000); await q.goto(`http://localhost:8080/?debug&lang=${lang}`); await q.waitForSelector('#start:not([disabled])'); await q.click('#start');
  await q.evaluate(() => { const A = __ra; A.s.t = -.9; }); await q.waitForFunction(() => __ra.s.t > -.42, null, { polling: 'raf' }); await q.evaluate(() => { window.requestAnimationFrame = () => 0; }); await q.waitForTimeout(150);
  await q.evaluate(([name, tag, rtl]) => {
    const { view, srv, me } = __ra, { cam, scene, r } = view; me.root.visible = view.myShadow.visible = false; view.trail.visible = false;
    srv.reset(); view.ball.position.set(.42, 2.95, -11.5); for (let i = 0; i < 20; i++) srv.update(-.42, 0, view.ball.position, 0, .05); view.ball.scale.setScalar(1.3);
    cam.fov = 30; cam.position.set(1.4, 1.2, -4.7); cam.lookAt(2.2, 1.6, -11.9); cam.updateProjectionMatrix(); view.shade(.5, -11.9); view.bodyShadow.position.set(.5, .012, -11.8); r.render(scene, cam); document.getElementById('play').hidden = true;
    document.body.insertAdjacentHTML('beforeend', `<div id="w" dir="${rtl ? 'rtl' : 'ltr'}" style="position:fixed;right:60px;top:0;height:500px;width:540px;display:flex;flex-direction:column;justify-content:center;gap:16px;text-align:center;font-weight:900;color:#fff8ea"><div style="line-height:1.25;white-space:nowrap"><span>${name}</span></div><div style="font-size:34px;line-height:1.35;color:#e9ff3d;white-space:pre-line">${tag}</div></div>`);
    const s = document.querySelector('#w span'); let f = 78; do { s.parentElement.style.fontSize = f + 'px'; f -= 2; } while (s.offsetWidth > 535 && f > 30);
  }, [name, cap[lang === 'ja' || lang === 'en' ? 0 : 1], rtl]);
  await q.waitForTimeout(100); await q.screenshot({ path: dir + '/feature-graphic.png' }); await q.context().close();
}
(async () => { const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }); for (const l of langs) for (const f of process.env.FEATURE ? [feature] : [one, feature]) await f(b, l).catch(e => console.log(l, '失敗', e.message.split('\n')[0])); await b.close(); })();

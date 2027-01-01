// 相手を選ぶ画面の顔写真を作る：先に npm start、次に node tools/faces.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 240, height: 240 }, deviceScaleFactor: 1 });
  await p.goto('http://localhost:8080/?debug&lang=ja'); await p.waitForSelector('#start:not([disabled])'); await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
  for (let i = 0; i < 6; i++) {
    const u = await p.evaluate(i => {
      const A = __ra; A.newGame(A.OPPONENTS[i]); const { r, faceScene, fcam } = A.view; for (let k = 0; k < 30; k++) A.face.update({ ...A.g.m, doubt: 0 }, 1, .05);
      r.setPixelRatio(1); r.setSize(192, 192, false); r.render(faceScene, fcam); return r.domElement.toDataURL('image/webp', .86);
    }, i);
    fs.writeFileSync(path.join(__dirname, `../assets/face${i + 1}.webp`), Buffer.from(u.split(',')[1], 'base64'));
  }
  await b.close();
})();

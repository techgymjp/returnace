// シェア用の画像と、ホーム画面用のアイコンを作る：先に npm start、次に node tools/ogp.cjs
const { chromium } = require('playwright'), path = require('path'), root = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto('http://localhost:8080/?debug&lang=ja'); await p.waitForSelector('#start:not([disabled])'); await p.click('#start');
  await p.waitForFunction(() => __ra.s.t > -1.2 && __ra.s.t < -1);
  await p.keyboard.down('Space');
  await p.waitForFunction(() => __ra.s.t > -.42, null, { polling: 'raf' });
  await p.evaluate(() => { window.requestAnimationFrame = () => 0; }); // その場で止める
  await p.waitForTimeout(200);
  await p.evaluate(() => { // 近くから写し直し、文字を載せる
    const { cam, scene, r } = __ra.view; cam.fov = 31; cam.position.set(2.1, 1.5, -4.4); cam.lookAt(2.1, 1.85, -11.9); cam.updateProjectionMatrix(); r.render(scene, cam);
    document.getElementById('play').hidden = true;
    document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;right:44px;top:180px;width:640px;text-align:center;font-weight:900;color:#fff8ea"><div style="font-size:84px;line-height:1.1">リターンエース</div><div style="font-size:36px;margin-top:14px;color:#e9ff3d">打つ前の癖を、見破れ。</div><div style="font-size:32px;margin-top:10px">Read the Serve</div></div>`);
  });
  await p.waitForTimeout(100);
  await p.screenshot({ path: path.join(root, 'ogp.png') });
  await p.setViewportSize({ width: 180, height: 180 });
  await p.setContent('<style>body{margin:0;background:#1f7276}img{display:block;width:180px}</style><img src="http://localhost:8080/icon.svg">'); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(root, 'icon-180.png') });
  await b.close();
})();

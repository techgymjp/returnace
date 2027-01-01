// アプリのアイコンと起動画面を、icon.svg の絵から作る：node tools/icons.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), res = path.join(root, 'android/app/src/main/res');
const ball = '<circle cx="32" cy="32" r="20" fill="#e9ff3d"/><g fill="none" stroke="#fff8ea" stroke-width="3.4"><path d="M18 18c8 8 8 20 0 28M46 18c-8 8-8 20 0 28"/></g>';
const art = (box, bg, r = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="xMidYMid meet" style="display:block;width:100vw;height:100vh;background:${bg};border-radius:${r}">${ball}</svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const shot = async (file, w, h, html, clear) => { fs.mkdirSync(path.dirname(file), { recursive: true }); await p.setViewportSize({ width: w, height: h }); await p.setContent(`<style>body{margin:0;background:transparent}</style>${html}`); await p.screenshot({ path: file, omitBackground: !!clear }); };
  for (const [d, k] of [['ldpi', .75], ['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    const m = path.join(res, 'mipmap-' + d), s = 48 * k, a = 108 * k;
    await shot(`${m}/ic_launcher.png`, s, s, art('6 6 52 52', '#1f7276', '22%'), 1); await shot(`${m}/ic_launcher_round.png`, s, s, art('4 4 56 56', '#1f7276', '50%'), 1);
    await shot(`${m}/ic_launcher_background.png`, a, a, art('-10 -10 84 84', '#1f7276')); await shot(`${m}/ic_launcher_foreground.png`, a, a, '', 1);   // 絵は背景に1枚で入れ、前景は透明
    for (const [o, w, h] of [['port', 320, 480], ['land', 480, 320]]) for (const n of ['', '-night']) { const q = Math.min(k, 3); await shot(`${res}/drawable-${o}${n}-${d}/splash.png`, w * q, h * q, art('-64 -64 192 192', '#1c3347')); }
  }
  for (const f of ['drawable', 'drawable-night']) await shot(`${res}/${f}/splash.png`, 320, 480, art('-64 -64 192 192', '#1c3347'));
  await shot(`${root}/docs/store/play/icon-512.png`, 512, 512, art('4 4 56 56', '#1f7276'));
  await b.close();
})();

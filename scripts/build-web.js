// アプリに同梱するファイルを www/ にまとめる。Web 版（GitHub Pages）は、これまでどおりリポジトリの中身をそのまま公開する
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..'), out = path.join(root, 'www'), at = (...p) => path.join(out, ...p);
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'style.css', 'icon.svg', 'js', 'assets', 'vendor']) fs.cpSync(path.join(root, item), at(item), { recursive: true });
fs.rmSync(at('assets', 'README.md'));
// Google Play 用のビルドでは本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(at('js', 'ads-config.js'), `// ビルド時に生成\nexport const AD_MODE = '${mode}';\n`);
// 題名の画面に出すバージョン（CI では VERSION_NAME / VERSION_CODE を使う）
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || pkg.version} (build ${process.env.VERSION_CODE})` : 'dev';
fs.writeFileSync(at('js', 'build-info.js'), `// ビルド時に生成\nexport const APP_VERSION = '${version}';\n`);
// Web 版だけの行（確認用の window.__ra、シェア用の画像など）を、目印 @web-only で取り除く
for (const f of ['index.html', 'js/main.js']) {
  const lines = fs.readFileSync(at(f), 'utf8').split('\n'), kept = lines.filter(l => !l.includes('@web-only'));
  if (kept.length === lines.length) throw new Error(`@web-only がありません: ${f}`);
  fs.writeFileSync(at(f), kept.join('\n'));
}
if (mode === 'production' && /production: \{[^}]*''/.test(fs.readFileSync(at('js', 'ads.js'), 'utf8'))) console.log('::warning::本番の広告ユニット ID が空です。空の種類の広告は出ません（js/ads.js）');
console.log(`www/ を作りました（広告: ${mode}、バージョン: ${version}）`);

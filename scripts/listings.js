// docs/store/listings/<言語>.txt（1行目：アプリ名、2行目：簡単な説明、4行目から：詳しい説明）から listings.json を作り、文字数を確かめる
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(import.meta.dirname, '../docs/store/listings'), out = {}, bad = [], len = s => [...s].length;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
  const [title, short, , ...rest] = fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n'), full = rest.join('\n').trim(), k = f.slice(0, -4); out[k] = { title, short, full };
  const n = [title.length, short.length, len(full), full.length]; console.log(k.padEnd(6), n.join(' '));
  if (n[0] > 30 || n[1] > 80 || n[2] < 3300 || n[3] > 4000) bad.push(k);
  if (/\p{Extended_Pictographic}/u.test(title + short + full)) bad.push(k + ' 絵文字');
}
fs.writeFileSync(path.join(dir, 'listings.json'), JSON.stringify(out, null, 2) + '\n');
if (bad.length) { console.error('文字数が合いません:', bad.join('、')); process.exit(1); }

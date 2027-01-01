# Google Play に出す素材

20言語ぶん。登録と申請は `techgymjp/play-publisher` の Actions が行い、ここのファイルを読む。

| もの | 置き場所 | 作り方 |
|---|---|---|
| アプリ名、簡単な説明、詳しい説明 | `listings/<言語>.txt`（直すのはこちら） → `listings/listings.json` | `node scripts/listings.js`（文字数も確かめる） |
| スクリーンショット6枚、フィーチャーグラフィック | `play/<言語>/` | `npm start` のあと `node tools/store.cjs ja en …` |
| 画像の見出し | `../../tools/store-text.json` | |
| アイコン | `play/icon-512.png` | `node tools/icons.cjs` |
| リリースノート | `release-notes.json` | |

## Play Console の回答の目安

- プライバシーポリシー：https://techgym.jp/privacy-policy/ （英語 https://techgym.jp/privacy-policy-en/ ）
- アプリのアクセス権：制限なし　／　広告：含む　／　広告 ID：使用する（広告またはマーケティング、アナリティクス）
- ターゲットユーザー：13 歳以上　／　暴力、賭け事、課金：なし
- データセーフティ：アプリ自体は個人情報を集めない。AdMob が広告 ID とアプリの操作を、広告とアナリティクスのために収集、共有する。通信は暗号化

# リターンエース

相手のサーブの癖を見破って打ち返す、返す側だけのテニスゲーム。6人に勝ち上がる。癖は相手ごとに違い、毎日1人、世界中が同じ「今日のサーバー」も出る。

遊ぶ：https://techgymjp.github.io/returnace/

## ファイル

| 場所 | 中身 |
|---|---|
| `js/config.js` | **調整する数値はすべてここ**（離す時の合う幅、はじく受付の長さ、速さ、癖の大きさ、疑いのたまり方） |
| `js/opponents.js` | 相手6人と、今日のサーバーの材料（速さ、癖、にせのしぐさ、見た目、勝つのに要るブレークの数） |
| `js/rules.js` | コースのくじ、離し方と返球の判定、点数、疑い、癖の出し方 |
| `js/physics.js` | 球の道すじ（空気の抵抗と1回の弾み） |
| `js/hair.js` | 自分の髪。色は `js/config.js` の `myHair` |
| `js/actor.js` `js/moves.js` | 人体の骨格と表情、2人の動き |
| `js/scene.js` | コート、客席、光と影 |
| `assets/` `tools/*.py` | 3Dモデル、画像、観客の音と、その作り方（出どころは `assets/README.md`） |
| `js/audio.js` | 音。起動時にすべて用意し終える |
| `tools/music.py` | BGM（オリジナル曲）を作る。大きさは `js/config.js` の `bgm` |
| `js/i18n.js` | 20言語の文言 |
| `tools/ogp.cjs` `tools/faces.cjs` | シェア用の画像と、相手の顔写真を作り直す |

組み立ては不要。`main` に入れると GitHub Pages に出る。

```bash
npm start   # http://localhost:8080
```

```bash
npm test
```

## 点と疑い

- 4点先取のゲームを最大5つ。自分の点になるのはリターンエースだけ。得点板の丸を先に埋めた方が勝ち
- エースで疑いが増え、続けるほど早くたまる。逆へ振る、浮かせる、返すだけ、見送ると下がる
- いっぱいになると、次のゲームから癖が消えるか、別の癖に替わる。数字は画面に出さず、端の顔だけで伝える
- 「2本を見返す」は1ゲームに1回。直前の2本を並べて流すだけで、答えは言わない
- 「今日のサーバー」は世界時の日付から決まる。日本では朝9時に替わる

- 球速は1本ごとに200〜263.4キロの間で変わる。後の相手ほど速い球が多い
- ポーズから戻ると、打たれる前なら同じ1本を最初から、打たれた後なら別の球になる

3D表示は three.js（MIT、`vendor/`）。

## Android アプリ

Capacitor 8 で包んだアプリ（`jp.techgym.returnace`）。ゲームのファイルはすべて同梱し、通信がなくても遊べる。

- 動作確認用の APK（テスト広告）：https://github.com/techgymjp/returnace/releases/tag/android-latest
- 直接入れる：https://github.com/techgymjp/returnace/releases/latest/download/returnace.apk

![リリース画面の QR コード](docs/apk-qr.png)

`main` に入れると `.github/workflows/android.yml` が APK を作り、上のページへ載せる。署名鍵の Secrets が登録されていれば、Google Play 用の AAB（本番広告）も作る。

| 場所 | 中身 |
|---|---|
| `scripts/build-web.js` | アプリに入れるファイルを `www/` にまとめる。行末に `@web-only` とある行は取り除く |
| `js/ads.js` | 広告。Web 版では何もしない。本番の広告ユニット ID はここに入れる |
| `android/app/src/main/res/values/strings.xml` | AdMob のアプリ ID（`admob_app_id`） |
| `tools/icons.cjs` `tools/store.cjs` | アイコンと起動画面、ストア用の画像を作り直す |
| `docs/store/` | Google Play に出す文と画像（20言語）。使い方は `listing.md` |

広告の場面

- バナー：題名、遊び方、ポーズ、結果の画面だけ
- 全画面：遊び始める時、題名へ戻る時、ポーズからの再開、結果から次へ進む時に毎回
- リワード：試合に負けた時だけ、最後のゲームを0対0からやり直せる。1試合に1回。球は新しく配り直す。使ったことは結果とシェアの文に出る

## ライセンス

著作権はテックジム株式会社にあり、許可のない複製、改変、再配布、公開、販売を禁止する。受講生が学習のために複製、改変することは許可する（公開や商用の利用は不可）。くわしくは `LICENSE`。同梱のライブラリと素材は、それぞれの条件に従う。

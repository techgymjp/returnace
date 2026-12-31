# リターンエース（仮）

相手のサーブの癖を見破って打ち返す、返す側だけのテニスゲーム。今は**段階1の試作**（相手1人、コース2つ、癖1つ）。

遊ぶ：https://techgymjp.github.io/returnace/

## ファイル

| 場所 | 中身 |
|---|---|
| `js/config.js` | **調整する数値はすべてここ**（離す時の合う幅、はじく受付の長さ、速さ、癖の大きさ） |
| `js/rules.js` | コースのくじ、離し方と返球の判定 |
| `js/physics.js` | 球の道すじ（空気の抵抗と1回の弾み） |
| `js/actor.js` `js/moves.js` | 人体の骨格と、2人の動き |
| `js/scene.js` | コート、客席、光と影 |
| `assets/` `tools/*.py` | 3Dモデルと画像、その作り方（出どころは `assets/README.md`） |
| `js/audio.js` | 音。起動時にすべて作り終える |
| `js/i18n.js` | 20言語の文言 |
| `tools/ogp.cjs` | シェア用の画像を作り直す |

組み立ては不要。`main` に入れると GitHub Pages に出る。

```bash
npm start   # http://localhost:8080
```

```bash
npm test
```

疑いの表情、ほかの癖、ほかの相手は、段階1を遊んで決めるまで作らない。3D表示は three.js（MIT、`vendor/`）。

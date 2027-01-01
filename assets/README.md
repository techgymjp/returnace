# 素材の出どころ

| ファイル | 作り方 | 元の素材 |
|---|---|---|
| `server.bin` `player.bin` | `tools/people.py` | 人体の形、体型の差分、骨格の重み、表情：MakeHuman / MPFB 2.0.18 の `data` フォルダ（CC0）。服、靴、髪、色はこのリポジトリで作成 |
| `people.webp` | `tools/crowd.py` | 同じ人体（CC0）を座らせて、1人ずつ Blender で描画 |
| `court.webp` `grain.webp` `wall.webp` `sky.webp` | `tools/court.py` | 計算で作成 |
| `face1.webp` 〜 `face6.webp` | `tools/faces.cjs` | ゲームの中の相手を撮影 |
| `bgm_low.mp3` `bgm_top.mp3` | `tools/music.py` | このゲームのためのオリジナル曲。音もすべて計算で作成し、既存の曲や録音は使っていない |
| `cheer.mp3` `clap.mp3` `ooh.mp3` `murmur.mp3` | `tools/sounds.py` | 下の録音を重ねて作成 |

観客の音に使った録音（Wikimedia Commons。公有または CC0）

| `tools/sounds.py` での名前 | 元のファイル | 条件 |
|---|---|---|
| `hurray.ogg` | File:Clapping hurray.ogg（starlite、pdsounds.org） | 公有 |
| `app1.ogg` | File:Applause i.ogg（thore、pdsounds.org） | 公有 |
| `app2.ogg` | File:Applause ii.ogg | 公有 |
| `ohh.ogg` | File:Ohhh ahhh.ogg | 公有 |
| `sander.wav` | File:277021 sandermotions applause-2.wav | CC0 |

実在の人物、選手、会場をもとにしたものはない。

// 調整する数値は、すべてここにまとめる。長さはメートル、時間は秒。
export const CFG = {
  url: 'https://techgymjp.github.io/returnace/',
  hashtag: '#techgym',

  // 1回の遊び
  games: 5, points: 4,     // 4点先取のゲームを最大5つ。自分の点になるのはリターンエースだけ
  speedMin: 200, speedMax: 263.4, // 球速の幅。1本ごとにこの中で決まる
  maxSameSide: 3,          // 同じコースが続いてよい本数
  resultTime: 2.0,         // 結果を見せてから次の1本まで
  gameTime: 1.6,           // ゲームが終わった時に足す時間

  // 疑い。いっぱいになると、次のゲームから癖が消える。数字は画面に出さない
  doubtFull: 7,
  doubtAce: 1.5, doubtStreak: 0.75,  // エースで増える量と、続けた時の上乗せ
  doubtMiss: -2, doubtFloat: -1.5, doubtReturned: -1, doubtPassed: -0.5, // 逆へ振る、浮かせる、返すだけ、見送る

  // 相手の動き（打つ瞬間を0とする）
  bounces: 2, bounceTime: 0.42,
  tossTime: 1.0,           // トスが手を離れてから打つまで
  tossShift: 0.45,         // 癖：外へ打つ時だけ、外側に上がる。打つ位置でのずれ。頂点では約0.26（頭1つ分）
  pause: 0.6,              // 握り直しや目配せを見せる間。その癖がない相手でも、ありそうな相手には入れる

  // 離す（打つ瞬間からのずれ）
  holdMin: 0.25,           // 打つ瞬間より、これ以上前から押していれば「構えた」
  releaseEarly: -0.12, releaseLate: 0.30,
  delayNoHold: 0.25, delayEarly: 0.12, delayLate: 0.12, // 動き出しの遅れ
  slowmo: 1,               // 離す時が合った時の、球の見え方。1で実際の速さのまま

  // はじく
  flickOpen: -0.08,        // 受付の始まり。終わりは球が届く時
  flickPx: 22, flickDx: 14,// はじいたと見なす距離
  flickFinish: 0.09,       // 強さを測り終えるまで
  flickFast: 1.5,          // 最強と見なす速さ（px/ミリ秒）
  moveTime: 0.17,          // はじいてから、打てる所へ着くまで
  floatGrace: 0.10,        // 間に合わなくても、当たって浮く幅
  readTime: 0.27,          // これより早ければ「読んでいた」。相手は一歩も動けない
  okTime: 0.50,            // これより遅いと浮く
  powerMin: 0.2, powerAce: 0.35, powerKey: 0.8,

  help: 0.02, helpMax: 3,  // 同じ相手に負けるたびに、読む締切をゆるめる量と回数。勝つと元に戻る
  hintAfter: 10,           // 抜かれた本数。一言だけ出す
  spotRun: 3,              // 続けて読めたら「見破った」とする本数

  // 球
  drag: 0.0196, gravity: 9.81, topspin: 0.0035,
  bounceH: 0.72, bounceV: 0.78, ballR: 0.034,

  // 位置（ネットがz=0、手前がプラス）
  serverX: 0.5, serverZ: -11.95, contactY: 2.78, contactZ: -11.55,
  hitZ: 12.4, eyeX: -2.9, playerZ: 12.95, reach: 0.92,   // reach: 体の中心から球を打つ所まで
  camZ: 18.0, camY: 2.15, camSide: -0.5,                  // 返す人の後ろのカメラ
  faceX: 6, faceY: 2.4, faceZ: 5,                        // 相手が助けを求めて見る、陣営の方向
  fovWait: 24, fovHold: 18, fovHit: 50, hitLook: .22,   // hitLook: 当たった後、その場を映し続ける秒数
  myHair: 'e2b65c', myScalp: 'a07c3c',                     // 自分の髪の色と、帯の上の短い部分の色
  wide: { x: -3.55, z: 5.5 }, middle: { x: -0.4, z: 5.8 },

  // BGMの大きさ [静かな層, 旋律と打楽器]
  bgmMenu: [.5, .5], bgmPlay: [.45, 0], bgmPoint: [.5, .24], bgmToss: [.02, 0], bgmAce: [.5, .6],   // Point: あと1点の構え

  // 軽さ
  dprTouch: 1.5, dprMouse: 2, slowFrame: 0.022, shadowSize: 1024,
};

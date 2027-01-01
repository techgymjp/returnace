// 相手。名前、顔、服はすべて架空
// need: 勝つのに要るブレークの数（5ゲーム中）　rate: 癖が出る割合　spare: 直された後に出る別の癖　noise: コースと関係のないしぐさ
// fast: 速い球の出やすさ。1で均等、大きいほど速い球が多い（幅は js/config.js の speedMin〜speedMax）
// read: エースになる「はじく早さ」の締切（秒）。負けるたびに少しゆるむ（js/config.js の help）
// 癖：toss 外へ打つ時だけトスが外へ／bounce 真ん中の時だけ3回つく／grip 外の時だけ握り直す／mouth 外の時だけ口を結ぶ／glance 外の時だけ目をやる
// 　　double 3回つけば外、ただし口も結べば真ん中　　fake: あと1点の時だけ、癖が逆になる
export const OPPONENTS = [
  { name: 'Oda', model: 'server', read: .34, need: 2, fast: .6, rate: 1, habit: 'toss', spare: '', noise: [], racket: 0xd9563c, look: {} },
  { name: 'Tavi', model: 'player', read: .32, need: 3, fast: .75, rate: 1, habit: 'bounce', spare: '', noise: [], racket: 0x22262c,
    look: { skin: 'b98058', hair: '3b2618', top: 'c4953a', low: '2b2f36', drop: ['band'] } },
  { name: 'Brisa', model: 'server', read: .30, need: 3, fast: .95, rate: .9, habit: 'grip', spare: 'toss', noise: ['bounce'], racket: 0xf0eee6,
    look: { skin: 'd8a382', hair: '6b3a1e', top: '34435c', low: 'e6e2da', drop: ['band'] } },
  { name: 'Koru', model: 'player', read: .29, need: 4, fast: 1.2, rate: .9, habit: 'mouth', spare: 'bounce', noise: ['grip'], racket: 0x3fa0a8,
    look: { skin: '855840', hair: '17110f', top: '8a3341', low: 'e3dfd5', band: '20262d' } },
  { name: 'Sela', model: 'server', read: .28, need: 4, fast: 1.5, rate: 1, habit: 'double', spare: 'toss', noise: ['grip'], racket: 0xe0b83c,
    look: { skin: 'dcae8f', hair: '1b1412', top: '8db3a3', low: '24303a', band: 'f0dfae', drop: ['tail'] } },
  { name: 'Zeph', model: 'player', read: .27, need: 4, fast: 1.9, rate: 1, habit: 'glance', spare: 'grip', noise: ['bounce', 'mouth'], fake: true, racket: 0xb8bcc0,
    look: { skin: 'c99270', hair: 'b9b2a6', top: '1b1e24', low: '1b1e24', drop: ['band'] } },
];
// 今日のサーバーの材料
export const DAILY = {
  names: ['Ilmo', 'Nesh', 'Parra', 'Quill', 'Runa', 'Savo', 'Tyne', 'Ubo', 'Wren', 'Yaro', 'Zia', 'Hale'],
  skin: ['e0b394', 'd0a07c', 'c08a64', 'a06c4a', '7c5038', '5e3c2a'], hair: ['17110f', '2b1c15', '4a2f1c', '7a4a26', '9a7a4c', 'a8a299'],
  top: ['f0eee6', '34435c', '8a3341', 'c4953a', '8db3a3', '5b4a78', 'd07a4a', '20242b'], low: ['28374f', 'e6e2da', '20242b', '5a3a40'], band: ['f7f5ef', '20262d', 'd2503c', 'e0b83c'],
  racket: [0xd9563c, 0xf0eee6, 0x3fa0a8, 0x22262c, 0xe0b83c],
};

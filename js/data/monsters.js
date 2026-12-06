// モンスターと冒険のデータ。ここに書き足すだけでモンスターやエリアが増やせる。
// 絵の部品の意味は core/monster-art.js を見てください。

// ===== あいぼう（さいしょに 1 ぴき えらぶ）=====
// stages は Lv1〜 / Lv5〜 / Lv12〜 のすがた
export const PARTNERS = [
  {
    id: 'homura', type: 'ほのお', attack: '🔥',
    base: { c: '#ff9f43', c2: '#ffe3b8', shape: 'round', ear: 'flame', tail: 'flame', mouth: 'smile' },
    stages: [
      { name: 'ホムラン' },
      { name: 'ホムラッド', shape: 'bean', mark: 'stripe' },
      { name: 'ホムラゴン', shape: 'pear', mark: 'stripe', wing: true, mouth: 'fang', c: '#ff7f2a' },
    ],
  },
  {
    id: 'mebuki', type: 'くさ', attack: '🍃',
    base: { c: '#6fd08c', c2: '#e3f9d8', shape: 'bean', ear: 'leaf', tail: 'leaf', mouth: 'smile' },
    stages: [
      { name: 'メブリン' },
      { name: 'メブリーフ', mark: 'spots' },
      { name: 'モリドラン', shape: 'wide', mark: 'spots', wing: true, mouth: 'fang', c: '#43b96b' },
    ],
  },
  {
    id: 'shizuku', type: 'みず', attack: '💧',
    base: { c: '#5ab8ff', c2: '#dff1ff', shape: 'pear', ear: 'fin', tail: 'fish', mouth: 'smile' },
    stages: [
      { name: 'シズクン' },
      { name: 'シズクラ', mark: 'spots' },
      { name: 'シズドラン', shape: 'bean', mark: 'spots', wing: true, mouth: 'fang', c: '#3d8ff0' },
    ],
  },
];

// ===== 冒険で であう モンスター =====
export const WILD = {
  punyon:   { name: 'プニョン',   c: '#9be15d', shape: 'round', ear: 'antenna', stage: 1 },
  pyokori:  { name: 'ピョコリ',   c: '#ffd166', shape: 'bean', ear: 'bunny', stage: 1 },
  zusshi:   { name: 'ズッシリン', c: '#c49a6c', shape: 'wide', ear: 'horn', mouth: 'fang', stage: 3 },

  mojimoji: { name: 'モジモジ',   c: '#f4a6d7', shape: 'pear', ear: 'leaf', eye: 'sleepy', stage: 1 },
  fukuron:  { name: 'フクロン',   c: '#b08968', shape: 'round', ear: 'cat', stage: 2, mark: 'spots' },
  morinusi: { name: 'モリノヌシ', c: '#6a994e', shape: 'wide', ear: 'leaf', tail: 'leaf', wing: true, stage: 3, mouth: 'o' },

  kazurin:  { name: 'カズリン',   c: '#90caf9', shape: 'bean', ear: 'horn', stage: 1 },
  iwapoko:  { name: 'イワポコ',   c: '#a8a29e', shape: 'wide', eye: 'one', stage: 2, mark: 'spots' },
  yamadora: { name: 'ヤマドラゴ', c: '#e07a5f', shape: 'pear', ear: 'horn', tail: 'curl', wing: true, stage: 3 },

  awapu:    { name: 'アワプー',   c: '#7fd1f7', shape: 'round', ear: 'fin', tail: 'fish', stage: 2, mouth: 'o' },
  kappan:   { name: 'カッパン',   c: '#80cbc4', shape: 'pear', ear: 'leaf', stage: 2 },
  mizuchi:  { name: 'ミズチ',     c: '#4a7fd6', shape: 'bean', ear: 'fin', tail: 'fish', wing: true, stage: 3, mark: 'stripe' },

  hibachi:  { name: 'ヒバチ',     c: '#ff8a5b', shape: 'round', ear: 'flame', stage: 1 },
  yougan:   { name: 'ヨウガンボ', c: '#d9534f', shape: 'wide', ear: 'horn', mark: 'spots', stage: 2, eye: 'one' },
  kazanou:  { name: 'カザンオー', c: '#ff5722', shape: 'pear', ear: 'flame', tail: 'flame', wing: true, crown: true, stage: 3 },

  knighton: { name: 'ナイトン',   c: '#b8c0ff', shape: 'bean', ear: 'horn', stage: 2, mark: 'stripe' },
  mahorin:  { name: 'マホリン',   c: '#c77dff', shape: 'round', ear: 'bunny', stage: 2, eye: 'sleepy' },
  gakusha:  { name: 'ガクシャキング', c: '#ffd23f', shape: 'wide', ear: 'cat', wing: true, crown: true, stage: 3, mouth: 'fang' },
};

// ===== 冒険のエリア =====
// q: 出る問題の種類（questions.js を見てください）。同じものを 2 つ書くと 出やすくなる。
// foes: 出てくる順。さいごが ボス。
export const AREAS = [
  { id: 'sougen', name: 'はじまりの そうげん', icon: '🌱', bg: ['#d9f99d', '#86efac'], q: ['math:add10', 'hiragana', 'hiragana:write'], foes: ['punyon', 'pyokori', 'zusshi'] },
  { id: 'mori', name: 'ひらがなの もり', icon: '🌳', bg: ['#bbf7d0', '#4ade80'], q: ['hiragana', 'hiragana:write', 'hiragana:write'], foes: ['mojimoji', 'fukuron', 'morinusi'] },
  { id: 'yama', name: 'かずの やま', icon: '⛰️', bg: ['#e0f2fe', '#a8a29e'], q: ['math:add10', 'math:sub10'], foes: ['kazurin', 'iwapoko', 'yamadora'] },
  { id: 'umi', name: 'かんじの みずうみ', icon: '🌊', bg: ['#cffafe', '#38bdf8'], q: ['kanji', 'kanji:write'], foes: ['awapu', 'kappan', 'mizuchi'] },
  { id: 'kazan', name: 'くりあがり かざん', icon: '🌋', bg: ['#fed7aa', '#f87171'], q: ['math:add20', 'math:sub20'], foes: ['hibachi', 'yougan', 'kazanou'] },
  { id: 'shiro', name: 'まなびの おしろ', icon: '🏰', bg: ['#e9d5ff', '#a78bfa'], q: ['math:mix', 'hiragana', 'hiragana:write', 'kanji', 'kanji:write'], foes: ['knighton', 'mahorin', 'gakusha'] },
];

export const FOE_HP = 4;
export const BOSS_HP = 6;
export const WIN_BONUS = 3;   // 勝ったときの ⭐ ボーナス

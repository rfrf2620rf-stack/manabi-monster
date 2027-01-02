// アプリが しゃべる ことばを ここに ぜんぶ まとめる。
// tools/make-voices.mjs がこの一覧から VOICEVOX の音声ファイルを作る。
// 新しいセリフを足したら、L に足して allLines() にも並べ、make-voices をもう一度うごかす。
// （音声ファイルがない言葉は、タブレットの読み上げで しゃべる）
import { PRAISE, PARTNER_LINES } from './config.js';
import { PARTNERS, WILD, AREAS } from './data/monsters.js';
import { LIST as HIRAGANA, WORDS } from './data/hiragana.js';
import { KANJI } from './data/kanji.js';
import { CLOCK_LINES } from './anime/clock-script.js';
import { COUNTRIES, REGIONS } from './data/countries.js';
import { WORLDS as TAKARA, DIRS } from './data/takara.js';
import { WORLDS as KORO, NAMES as KORO_NAMES } from './data/koro.js';
import { PLACES, REGIONS as CHIHO, officeOf } from './data/japan.js';

// ひらがな → カタカナ（1 文字だけのとき 助詞と まちがえて よまないように）
export const kata = (s) => s.replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));

// かきじゅんを かぞえる こえ（1 年生の 漢字は 12 画まで）
export const COUNT = ['いち', 'に', 'さん', 'し', 'ご', 'ろく', 'しち', 'はち', 'く', 'じゅう', 'じゅういち', 'じゅうに'];

export const L = {
  // けいさん
  mathQ: (a, op, b) => `${a} ${op === '+' ? 'たす' : 'ひく'} ${b} は？`,
  answer: (x) => `${x}！`,
  whichOne: 'どれに する？',
  // ひらがな・かんじ
  kanaTrace: (c, word) => `${c}。 ${word}の ${c}`,
  kanaQ: (c) => `${c}。 ${c} は どれかな？`,
  yomi: (y) => y,
  hanamaru: 'はなまる！',
  stepFade: 'つぎは うすい じで かいてみよう！',
  stepWrite: 'つぎは みないで かいてみよう！',
  wroteIt: 'みないで かけたね！ すごい！',
  watchOrder: 'かきじゅんを よく みてね',
  count: (n) => COUNT[n - 1],
  kanaWriteQ: (c) => `${c}。 ${c}を かいてね`,
  kanjiWriteQ: (y) => `${y}。 ${y}の かんじを かいてね`,
  // クイズの おわり
  roundPerfect: 'ぜんもん せいかい！ すごいね！',
  roundScore: (n) => `ほしが ${n}こ。よく がんばったね！`,
  // あいぼう
  welcome: (name) => `よろしくね、${name}！ いっしょに ぼうけんしよう！`,
  starterPick: (type, name) => `${type}の モンスター、${name}！`,
  levelUpName: (name) => `${name}は`,
  levelUpLv: (lv) => `レベル ${lv}に なった！`,
  evolveStart: (name) => `おや？ ${name}の ようすが…！`,
  evolveDone: (a, b) => `おめでとう！ ${a}は ${b}に しんかした！`,
  evolveHint: (lv) => `レベル ${lv}に なると しんか するかも…！`,
  finalForm: 'さいごの すがたに なったよ！ ありがとう！',
  // ぼうけん
  appear: (name, boss) => (boss ? `ボスの ${name}が あらわれた！` : `${name}が あらわれた！`),
  defeat: (name) => `${name}を やっつけた！`,
  capture: (name) => `${name}が なかまに なった！ ずかんに のったよ`,
  nextArea: (area) => `つぎは ${area}！`,
  allClear: 'ぜんぶの エリアを クリアしたよ！ すごい！',
  // ずかん
  zukanCount: (n) => `なかまは ${n}たい！`,
  zukanEmpty: 'ぼうけんで なかまを ふやそう！',
  // たからさがし
  takaraHi: 'カードを ならべて、たからものを さがしに いこう！',
  takaraLead: (lead) => lead,
  takaraGo: 'たからばこまで いけるかな？',
  takaraAll: 'ぜんぶ ひろってから、たからばこへ いこう！',
  takaraLoop: 'なんどでも くりかえすよ。どの カードが いいかな？',
  takaraDir: (d) => `${d}！`,
  takaraJump: (d) => `${d}に ジャンプ！`,
  takaraFull: 'カードが いっぱいだよ。いらない カードを けしてね',
  takaraBonk: 'ゴツン！ ゆれている カードを かえてみよう！',
  takaraLocked: 'とびらが しまっているよ。かぎを さがそう！',
  takaraSplash: 'ドボン！ ゆれている カードを かえてみよう！',
  takaraShort: 'あと すこし！ カードを たしてみよう！',
  takaraLeft: 'まだ のこっているよ。ぜんぶ ひろってこよう！',
  takaraRound: 'ぐるぐる まわっちゃった！ ほかの カードも ためしてみよう！',
  takaraHint: 'あしあとの とおりに すすんでみよう！',
  takaraFound: (name) => `${name}を みつけた！`,
  takaraBest: 'いちばん みじかい みちだよ！ てんさい！',
  takaraWorld: (name) => `${name}の たからを、ぜんぶ みつけたよ！ すごい！`,
  // ころころ そうち
  koroHi: 'さかと ばねを ならべて、ボールが ころがる そうちを つくろう！',
  koroLead: (lead) => lead,
  koroGo: 'ベルまで とどくかな？',
  koroTurn: 'おいた ぶひんを トンと すると、むきが かわるよ！',
  koroName: (name) => `${name}！`,
  koroHere: 'そこには おけないよ',
  koroFall: 'あっ、おちちゃった！ とおった みちを 見て、なおしてみよう！',
  koroStop: 'とまっちゃった！ ぶひんを うごかしてみよう！',
  koroLoop: 'ずっと はねているよ！ ばねの むきを かえてみよう！',
  koroHint: 'うすく 見える ところに おいてみよう！',
  koroWin: 'チリーン！ ベルが なったよ！',
  koroStar: 'ほしも とれた！ やったね！',
  koroFree: 'すきな ぶひんを ならべて、じぶんだけの そうちを つくろう！',
  koroFreeWin: 'チリーン！ すごい そうちが できたね！',
  koroWorld: (name) => `${name}を、ぜんぶ クリアしたよ！ すごい！`,
  // ちきゅうぎ
  globeHi: 'ちきゅうぎを くるくる まわして、くにを タッチしてね！',
  country: (name) => `${name}！`,
  globeSpin: 'どこに つくかな？',
  globeWhere: 'どこに あるかな？',
  globeThatIs: 'そこは',
  globeHint: 'ひかっている ところを よく みてね！',
  globeFlagQ: 'こっきは どれかな？',
  globeStamp: 'スタンプが たまったよ！ やったね！',
  globeRegion: (region) => `${region}を ぜんぶ みつけたよ！ すごい！`,
  // にほんちず
  japanHi: 'にほんちずだよ！ すきな ところを タッチしてね！',
  japanCap: (office, city) => `${office}が あるのは、${city}！`,
  japanSadoOf: 'にいがたけんの、とくべつな しまだよ。',
  japanSado: 'とくべつな しまの、スタンプ ゲット！',
  japanAll: '47の とどうふけんを、ぜんぶ みつけたよ！ にほんはかせだね！',
  japanPuzzleHi: 'どの パズルに する？',
  japanPuzzleGo: 'ピースを ゆびで はこんで、はめてね！',
  japanPuzzleDone: 'パズル かんせい！ すごいね！',
  // そのほか
  videoDone: 'きょうの どうがは おしまい！ また あした みようね',
  soundTest: 'おとの テストだよ。きこえるかな？',
};

// よみかたを かえたいもの（ひょうじ・キーは text、VOICEVOX には read を わたす）
const READ = {
  kanaTrace: (c, word) => `${kata(c)}。 ${word}の ${kata(c)}`,
  kanaQ: (c) => `${kata(c)}。 ${kata(c)}は どれかな？`,
  kanaWriteQ: (c) => `${kata(c)}。 ${kata(c)}を かいてね`,
  kanjiWriteQ: (y) => `${kata(y)}。 ${kata(y)}の かんじを かいてね`,
  single: (t) => kata(t),
};

// 音声ファイルを作る ことばの一覧：[{ text, read?, kana? }]
//   read … VOICEVOX に わたす 文（よみかたを なおしたいとき）
//   kana … VOICEVOX の かな表記で 直接 わたす（read でも なおらないとき）
export function allLines() {
  const out = [];
  const add = (text, read) => out.push(read && read !== text ? { text, read } : { text });

  // けいさん（math.js の LEVELS と 同じ はんい）
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 10 - a; b++) add(L.mathQ(a, '+', b));              // add10
  for (let a = 2; a <= 10; a++) for (let b = 1; b <= a - 1; b++) add(L.mathQ(a, '-', b));              // sub10
  for (let a = 2; a <= 9; a++) for (let b = Math.max(2, 11 - a); b <= 9; b++) add(L.mathQ(a, '+', b)); // add20
  for (let a = 11; a <= 18; a++) for (let b = a - 9; b <= 9; b++) add(L.mathQ(a, '-', b));            // sub20
  for (let x = 0; x <= 20; x++) add(L.answer(x));
  add(L.whichOne);

  // ひらがな
  for (const c of HIRAGANA) {
    add(L.kanaTrace(c, WORDS[c][0]), READ.kanaTrace(c, WORDS[c][0]));
    add(L.kanaQ(c), READ.kanaQ(c));
    add(L.answer(c), READ.single(L.answer(c)));
    add(L.kanaWriteQ(c), READ.kanaWriteQ(c));
  }
  // かんじ
  for (const d of KANJI) {
    // よみは カタカナで わたす（「はち」「はいる」の は が「わ」に ならないように）
    add(L.yomi(d.y), READ.single(d.y));
    add(L.answer(d.y), READ.single(L.answer(d.y)));
    add(L.kanjiWriteQ(d.y), READ.kanjiWriteQ(d.y));
  }
  add(L.hanamaru);
  add(L.stepFade);
  add(L.stepWrite);
  add(L.wroteIt);
  add(L.watchOrder);
  // アニメ動画
  for (const l of CLOCK_LINES) add(l.text, l.read);
  for (const c of COUNT) add(c, kata(c));   // 「はち」が「わち」に ならないように カタカナで

  for (const p of PRAISE) add(p);
  add(L.roundPerfect);
  for (let n = 0; n <= 10; n++) add(L.roundScore(n));

  // あいぼう
  for (const line of PARTNERS) {
    const names = line.stages.map((s) => s.name);
    add(L.welcome(names[0]));
    add(L.starterPick(line.type, names[0]));
    names.forEach((n, i) => {
      add(n);
      add(L.levelUpName(n));
      if (i < names.length - 1) {
        add(L.evolveStart(n));
        add(L.evolveDone(n, names[i + 1]));
      }
    });
  }
  for (let lv = 2; lv <= 50; lv++) add(L.levelUpLv(lv));
  for (const t of PARTNER_LINES) add(t);
  for (const lv of [5, 12]) add(L.evolveHint(lv));
  add(L.finalForm);

  // ぼうけん
  for (const a of AREAS) {
    add(L.nextArea(a.name));
    a.foes.forEach((id, k) => {
      const name = WILD[id].name;
      add(name);
      add(L.appear(name, k === a.foes.length - 1));
      add(L.defeat(name));
      add(L.capture(name));
    });
  }
  add(L.allClear);

  // ちきゅうぎ（くにの なまえ・プチじょうほうは data/countries.js）
  // たからさがし
  add(L.takaraHi, 'カードを並べて、たからものを探しに行こう！');
  add(L.takaraGo, 'タカラバコまで、行けるかな？');
  add(L.takaraAll, '全部拾ってから、宝箱へ行こう！');
  add(L.takaraLoop, '何度でも繰り返すよ。どのカードがいいかな？');
  add(L.takaraFull, 'カードがいっぱいだよ。いらないカードを消してね。');
  add(L.takaraBonk, 'ごつん！揺れているカードを、変えてみよう！');
  add(L.takaraLocked, '扉が閉まっているよ。鍵を探そう！');
  add(L.takaraSplash, 'どぼん！揺れているカードを、変えてみよう！');
  add(L.takaraShort, 'あと少し！カードを足してみよう！');
  add(L.takaraLeft, 'まだ残っているよ。全部拾ってこよう！');
  add(L.takaraRound, 'ぐるぐる回っちゃった！ほかのカードも、試してみよう！');
  add(L.takaraHint, '足跡の通りに、進んでみよう！');
  add(L.takaraBest, '一番短い道だよ！天才！');
  for (const [, , d, r] of Object.values(DIRS)) { add(L.takaraDir(d), `${r}！`); add(L.takaraJump(d), `${r}にジャンプ！`); }
  for (const w of TAKARA) {
    add(L.takaraLead(w.lead), w.leadRead);
    add(L.takaraWorld(w.name), `${w.read}の宝を、全部見つけたよ！すごい！`);
    for (const s of w.stages) add(L.takaraFound(s.name), `${s.read}を、見つけた！`);
  }

  // ころころ そうち
  add(L.koroHi, '坂と、バネを並べて、ボールが転がる装置を作ろう！');
  add(L.koroGo, 'ベルまで届くかな？');
  add(L.koroTurn, '置いた部品をトンとすると、向きが変わるよ！');
  add(L.koroHere, 'そこには置けないよ。');
  add(L.koroFall, 'あっ、落ちちゃった！通った道を見て、直してみよう！');
  add(L.koroStop, '止まっちゃった！部品を動かしてみよう！');
  add(L.koroLoop, 'ずっと跳ねているよ！バネの向きを変えてみよう！');
  add(L.koroHint, '薄く、見えるところに、置いてみよう！');
  add(L.koroWin, 'チリーン！ベルが鳴ったよ！');
  add(L.koroStar, '星も取れた！やったね！');
  add(L.koroFree, '好きな部品を並べて、自分だけの装置を作ろう！');
  add(L.koroFreeWin, 'チリーン！すごい装置ができたね！');
  for (const [name, read] of Object.values(KORO_NAMES)) add(L.koroName(name), `${read}！`);
  for (const w of KORO) { add(L.koroLead(w.lead), w.leadRead); add(L.koroWorld(w.name), `${w.read}を、全部クリアしたよ！すごい！`); }

  add(L.globeHi, '地球儀をくるくる回して、国をタッチしてね！');
  for (const c of COUNTRIES) {
    add(L.country(c.name), L.country(c.read));
    if (c.hello) add(L.country(c.hello));
    for (const f of c.facts) add(f.text, f.read);
  }
  for (const r of REGIONS) add(L.globeRegion(r.name));
  add(L.globeSpin, 'どこに着くかな？');
  add(L.globeWhere, 'どこにあるかな？');
  add(L.globeThatIs);
  add(L.globeHint, '光っている所を、よく見てね！');
  add(L.globeFlagQ, '国旗はどれかな？');
  add(L.globeStamp);

  // にほんちず（けんの なまえ・プチじょうほうは data/japan.js）
  add(L.japanHi, 'ニホン地図だよ！好きな所をタッチしてね！');
  for (const c of PLACES) {
    add(L.country(c.name), L.country(c.read));
    if (c.cap) { const [kana, kanji] = officeOf(c.code); add(L.japanCap(kana, c.cap), L.japanCap(kanji, c.capKanji)); }
    for (const f of c.facts) add(f.text, f.read);
  }
  for (const r of CHIHO) add(L.globeRegion(r.name), `${r.read}を、全部見つけたよ！すごい！`);
  add(L.japanSadoOf, '新潟県の、特別な島だよ。');
  add(L.japanSado, '特別な島の、スタンプゲット！');
  add(L.japanAll, '47の都道府県を、全部見つけたよ！ニホン博士だね！');
  add(L.japanPuzzleHi);
  add(L.japanPuzzleGo, 'ピースを指で運んで、はめてね！');
  add(L.japanPuzzleDone, 'パズル完成！すごいね！');

  // ずかん・そのほか
  for (let n = 1; n <= Object.keys(WILD).length; n++) add(L.zukanCount(n));
  add(L.zukanEmpty);
  add(L.videoDone);
  add(L.soundTest);

  // よみの なおし：「つぎは」は「ツギハ」と よまれるので「次は」で わたす
  for (const l of out) {
    const r = (l.read || l.text).replace(/つぎは/g, '次は');
    if (r !== l.text) l.read = r;
  }
  // 「へ」だけは 助詞の「エ」と よまれるので、VOICEVOX の かな表記（' は アクセント）で わたす
  const HE = {
    [L.kanaTrace('へ', WORDS['へ'][0])]: "ヘ'、ヘ'ビノ、ヘ'",
    [L.kanaQ('へ')]: "ヘ'、ヘ'ワ、ド'レカナ？",
    [L.answer('へ')]: "ヘ'",
    [L.kanaWriteQ('へ')]: "ヘ'、ヘ'オ、カイテネ'",
  };
  for (const l of out) if (HE[l.text]) l.kana = HE[l.text];

  // かさなりを けす
  const seen = new Set();
  return out.filter((l) => (seen.has(l.text) ? false : seen.add(l.text)));
}

// 冒険のバトルで出る問題の種類。data/monsters.js の AREAS の q: に、ここの名前を書く。
// 新しい学習（とけい・カタカナなど）を作ったら、1 問つくる関数をここに足すとバトルにも出せる。
import { mathQuestion } from './modules/math.js';
import { listenQuestion, writeQuestion } from './modules/hiragana.js';
import { yomiQuestion, kanjiWriteQuestion } from './modules/kanji.js';
import { pick } from './core/util.js';

const SOURCES = {
  'math:add10': (ctx) => mathQuestion(ctx, 'add10'),
  'math:sub10': (ctx) => mathQuestion(ctx, 'sub10'),
  'math:add20': (ctx) => mathQuestion(ctx, 'add20'),
  'math:sub20': (ctx) => mathQuestion(ctx, 'sub20'),
  'math:mix': (ctx) => mathQuestion(ctx, 'mix'),
  hiragana: listenQuestion,
  kanji: yomiQuestion,
  'hiragana:write': writeQuestion,      // みないで かいて こうげき
  'kanji:write': kanjiWriteQuestion,
};

export function questionFrom(ctx, kinds) {
  const make = SOURCES[pick(kinds)] || SOURCES['math:add10'];
  return make(ctx);
}

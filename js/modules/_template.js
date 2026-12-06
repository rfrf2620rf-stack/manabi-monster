// 新しい学習モジュールのひな形。
// 1) このファイルをコピーして名前を変える（例：katakana.js）
// 2) modules/index.js に import して modules の配列に足す
//
// mount(body, ctx, params) の中身：
//   body   … この画面に使える場所（上のバーの下ぜんぶ）
//   ctx    … 道具箱
//            ctx.speak('よみあげ')          読み上げ
//            ctx.sound.correct() / oops()   効果音
//            ctx.addStars(1, 要素)          ⭐ をあげる（要素から飛んでいく）
//            ctx.celebrate()                紙ふぶき
//            ctx.progress('id')             このモジュール専用の保存場所 → 書いたら ctx.save()
//            ctx.go('id/sub/1')             画面を移る（params に ['sub','1'] が入る）
//            ctx.back()                     もどる
//            ctx.h(tag, attrs, ...子)       要素を作る
//   params … URL の続き（#/template/a/b → ['a','b']）
// 画面をはなれるときに片付けが必要なら、関数を return する。
import { choiceQuiz } from '../core/quiz.js';
import { rand } from '../core/util.js';

export default {
  id: 'template',
  title: 'ひながた',
  icon: '🧪',
  color: '#3ccf8e',
  badge: (ctx) => `${ctx.progress('template').plays ?? 0}かい`,

  mount(body, ctx, params) {
    const p = ctx.progress('template');
    return choiceQuiz(body, ctx, {
      make: () => {
        const n = rand(1, 5);
        return {
          prompt: '🍎'.repeat(n),
          say: 'りんごは いくつ？',
          choices: [n, n + 1, n + 2].sort(() => Math.random() - 0.5).map((v) => ({ label: v, correct: v === n })),
        };
      },
      onFinish: () => { p.plays = (p.plays ?? 0) + 1; ctx.save(); },
      onExit: () => ctx.back(),
    });
  },
};

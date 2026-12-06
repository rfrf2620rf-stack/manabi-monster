// かんじ：1 年生の漢字 80 字を書く（なぞる→うすい字→みないで）＋よみクイズ
import { L } from '../lines.js';
import { PRAISE } from '../config.js';
import { KANJI, STROKES } from '../data/kanji.js';
import { writeScreen, levelOf, nextStepFor, starsOf } from '../core/write-screen.js';
import { choiceQuiz } from '../core/quiz.js';
import { pick, shuffle } from '../core/util.js';

const doneOf = (ctx) => (ctx.progress('kanji').done ??= {});

const CHARS = KANJI.map((d) => d.k);

function exampleWith(h, ex, k, hide) {
  return ex.split(k).flatMap((part, i) => (i === 0 ? [part] : [h('b', { class: hide ? 'hidden-char' : '' }, hide ? '？' : k), part]));
}

function menu(body, ctx) {
  const { h } = ctx;
  body.append(
    h('div', { class: 'kana-menu' },
      h('button', { class: 'big-pill', onClick: () => ctx.go('kanji/quiz') }, '📖 よみかた クイズ'),
      h('div', { class: 'kanji-grid' },
        KANJI.map((d, i) => {
          const lv = levelOf(ctx, 'kanji', d.k);
          return h('button', {
            class: 'kana-cell kanji' + (lv ? ' done' : '') + (lv >= 3 ? ' master' : ''),
            'data-stars': starsOf(lv),
            onClick: () => ctx.go(`kanji/t/${i}/${nextStepFor(ctx, 'kanji', d.k)}`),
          }, d.k);
        }))));
}

function trace(body, ctx, idx, step) {
  const d = KANJI[idx];
  if (!d) return ctx.go('kanji', { replace: true });
  const say = () => ctx.speak(L.yomi(d.y));
  return writeScreen(body, ctx, {
    id: 'kanji', chars: CHARS, idx, step, say, strokes: STROKES,
    info: (hide) => ctx.h('div', { class: 'trace-card' },
      ctx.h('button', { class: 'trace-emoji', onClick: say }, d.e),
      ctx.h('div', { class: 'trace-yomi' }, d.y),
      ctx.h('div', { class: 'trace-ex' }, exampleWith(ctx.h, d.ex, d.k, hide))),
    successSay: () => [L.hanamaru, L.yomi(d.y)],
  });
}

// みないで かく 1 問（バトル用）。なぞったことが ある字から 出す（なければ 一〜十）。
export function kanjiWriteQuestion(ctx) {
  const learned = KANJI.filter((d) => levelOf(ctx, 'kanji', d.k) >= 1);
  const t = pick(learned.length >= 3 ? learned : KANJI.slice(0, 10));
  return {
    kind: 'write',
    char: t.k,
    strokes: STROKES[t.k],
    prompt: ctx.h('div', { class: 'write-q' },
      ctx.h('span', { class: 'write-q-emoji' }, t.e),
      ctx.h('span', { class: 'trace-yomi' }, t.y),
      ctx.h('span', { class: 'trace-ex' }, exampleWith(ctx.h, t.ex, t.k, true))),
    say: L.kanjiWriteQ(t.y),
    correctSay: [L.answer(t.y), pick(PRAISE)],
  };
}

// よみかた 1 問（しゅぎょうと バトルで共通）。なぞった字が 4 つ以上あれば、その中から出す。
export function yomiQuestion(ctx) {
  const done = doneOf(ctx);
  const learned = KANJI.filter((d) => done[d.k]);
  const pool = learned.length >= 4 ? learned : KANJI.slice(0, 20);
  const t = pick(pool);
  // よみが かぶらない 2 つを えらぶ（日と火は どちらも「ひ」など）
  const others = [];
  for (const d of shuffle(KANJI)) {
    if (d.y !== t.y && !others.some((o) => o.y === d.y)) others.push(d);
    if (others.length === 2) break;
  }
  return {
    prompt: ctx.h('div', { class: 'kanji-q' }, t.k),
    choices: shuffle([t, ...others]).map((d) => ({ label: d.y, correct: d === t })),
    choiceClass: 'yomi',
    correctSay: [L.answer(t.y), pick(PRAISE)],
  };
}

export default {
  id: 'kanji',
  title: 'かんじ',
  sub: 'しゅぎょう',
  icon: '山',
  color: '#3ccf8e',
  badge: (ctx) => `${Object.keys(doneOf(ctx)).length} / ${KANJI.length}`,

  mount(body, ctx, [mode, arg, step]) {
    if (mode === 't') return trace(body, ctx, Number(arg) || 0, Number(step) || nextStepFor(ctx, 'kanji', CHARS[Number(arg) || 0]));
    if (mode === 'quiz') return choiceQuiz(body, ctx, { make: () => yomiQuestion(ctx), onExit: () => ctx.back() });
    return menu(body, ctx);
  },
};

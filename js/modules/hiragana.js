// ひらがな：書く（なぞる→うすい字→みないで）＋きいてえらぶクイズ
import { L } from '../lines.js';
import { PRAISE } from '../config.js';
import { ROWS, LIST, WORDS, STROKES } from '../data/hiragana.js';
import { writeScreen, levelOf, nextStepFor, starsOf } from '../core/write-screen.js';
import { choiceQuiz } from '../core/quiz.js';
import { pick, shuffle } from '../core/util.js';

const doneOf = (ctx) => (ctx.progress('hiragana').done ??= {});

function highlight(h, word, c, hide) {
  const i = word.indexOf(c);
  if (i < 0) return word;
  return [word.slice(0, i), h('b', { class: hide ? 'hidden-char' : '' }, hide ? '？' : c), word.slice(i + 1)];
}

function menu(body, ctx) {
  const { h } = ctx;
  body.append(
    h('div', { class: 'kana-menu' },
      h('button', { class: 'big-pill', onClick: () => ctx.go('hiragana/quiz') }, '🎧 きいて えらぶ クイズ'),
      h('div', { class: 'kana-table' },
        ROWS.map((row) => row.map((c) => {
          if (!c) return h('span', { class: 'kana-cell blank' });
          const lv = levelOf(ctx, 'hiragana', c);
          return h('button', {
            class: 'kana-cell' + (lv ? ' done' : '') + (lv >= 3 ? ' master' : ''),
            'data-stars': starsOf(lv),
            onClick: () => ctx.go(`hiragana/t/${LIST.indexOf(c)}/${nextStepFor(ctx, 'hiragana', c)}`),
          }, c);
        })))));
}

function trace(body, ctx, idx, step) {
  const c = LIST[idx];
  if (!c) return ctx.go('hiragana', { replace: true });
  const [word, emoji] = WORDS[c];
  const say = () => ctx.speak(L.kanaTrace(c, word));
  return writeScreen(body, ctx, {
    id: 'hiragana', chars: LIST, idx, step, say, strokes: STROKES,
    info: (hide) => ctx.h('div', { class: 'trace-card' },
      ctx.h('button', { class: 'trace-emoji', onClick: say }, emoji),
      ctx.h('div', { class: 'trace-word' }, highlight(ctx.h, word, c, hide))),
    successSay: () => L.hanamaru,
  });
}

// みないで かく 1 問（バトル用）。なぞったことが ある字から 出す。
export function writeQuestion(ctx) {
  const learned = LIST.filter((c) => levelOf(ctx, 'hiragana', c) >= 1);
  const t = pick(learned.length >= 3 ? learned : LIST.slice(0, 10));
  const [word, emoji] = WORDS[t];
  return {
    kind: 'write',
    char: t,
    strokes: STROKES[t],
    prompt: ctx.h('div', { class: 'write-q' }, ctx.h('span', { class: 'write-q-emoji' }, emoji), ctx.h('span', { class: 'trace-word' }, highlight(ctx.h, word, t, true))),
    say: L.kanaWriteQ(t),
    correctSay: [L.answer(t), pick(PRAISE)],
  };
}

// きいて えらぶ 1 問（しゅぎょうと バトルで共通）
export function listenQuestion(ctx) {
  const t = pick(LIST);
  const opts = shuffle([t, ...shuffle(LIST.filter((x) => x !== t)).slice(0, 3)]);
  return {
    prompt: ctx.h('div', { class: 'listen' }, '🎧 よく きいてね'),
    say: L.kanaQ(t),
    choices: opts.map((o) => ({ label: o, correct: o === t })),
    choiceClass: 'kana',
    correctSay: [L.answer(t), pick(PRAISE)],
  };
}

export default {
  id: 'hiragana',
  title: 'ひらがな',
  sub: 'しゅぎょう',
  icon: 'あ',
  color: '#ff6b9a',
  badge: (ctx) => `${Object.keys(doneOf(ctx)).length} / ${LIST.length}`,

  mount(body, ctx, [mode, arg, step]) {
    if (mode === 't') return trace(body, ctx, Number(arg) || 0, Number(step) || nextStepFor(ctx, 'hiragana', LIST[Number(arg) || 0]));
    if (mode === 'quiz') {
      return choiceQuiz(body, ctx, { make: () => listenQuestion(ctx), onExit: () => ctx.back() });
    }
    return menu(body, ctx);
  },
};

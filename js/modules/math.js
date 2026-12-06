// けいさん：たしざん・ひきざん（くりあがり・くりさがりまで）
import { choiceQuiz } from '../core/quiz.js';
import { rand, pick, shuffle } from '../core/util.js';
import { ROUND_SIZE, PRAISE } from '../config.js';
import { L } from '../lines.js';

// 問題は「こたえ」を さきに おなじ わりあいで えらんでから 2 つの数に わける。
// （さきに 1 つめの数を えらぶと、こたえが 10 などに かたよるため）
// はんいは lines.js の allLines() と おなじ（音声ファイルが そろっている はんい）。
const LEVELS = [
  {
    id: 'add10', title: 'たしざん', sub: '10まで', icon: '➕',
    make: () => { const ans = rand(2, 10); const a = rand(1, ans - 1); return { a, b: ans - a, op: '+', ans }; },
  },
  {
    id: 'sub10', title: 'ひきざん', sub: '10まで', icon: '➖',
    make: () => { const ans = rand(1, 9); const a = rand(ans + 1, 10); return { a, b: a - ans, op: '-', ans }; },
  },
  {
    id: 'add20', title: 'くりあがり', sub: 'たしざん 20まで', icon: '🚀',
    make: () => { const ans = rand(11, 18); const a = rand(ans - 9, 9); return { a, b: ans - a, op: '+', ans }; },
  },
  {
    id: 'sub20', title: 'くりさがり', sub: 'ひきざん 20まで', icon: '🛝',
    make: () => { const ans = rand(2, 9); const b = rand(11 - ans, 9); return { a: ans + b, b, op: '-', ans }; },
  },
  {
    id: 'mix', title: 'ミックス', sub: 'ぜんぶ まぜこぜ', icon: '🎲',
    make: () => pick(LEVELS.slice(0, 4)).make(),
  },
];

const ITEMS = ['🍎', '🍓', '🐟', '⭐', '🚗', '🍩', '🐥', '🎈', '🍙', '🐞'];

function choicesFor(ans) {
  const set = new Set([ans]);
  while (set.size < 3) {
    const v = ans + pick([-3, -2, -1, 1, 2, 3]);
    if (v >= 0 && v <= 20) set.add(v);
  }
  return shuffle([...set]);
}

function objects(ctx, q, item) {
  const { h } = ctx;
  const group = (n, goneFrom = Infinity) =>
    h('div', { class: 'objs-group' }, Array.from({ length: n }, (_, k) => h('span', { class: k >= goneFrom ? 'obj gone' : 'obj' }, item)));
  if (q.op === '+') return h('div', { class: 'objs' }, group(q.a), h('span', { class: 'objs-op' }, '＋'), group(q.b));
  // ひきざんは、へる ぶんを うすく ✕ で見せる
  return h('div', { class: 'objs' }, group(q.a, q.a - q.b));
}

// さいきん 出した 問題と こたえ（おなじ 問題や おなじ こたえが つづかないように）
const recent = [];
let lastAns = null;

export function makeProblem(levelId) {
  const level = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
  let q;
  for (let tries = 0; tries < 20; tries++) {
    q = level.make();
    const key = `${q.a}${q.op}${q.b}`;
    if (!recent.includes(key) && q.ans !== lastAns) break;
  }
  recent.push(`${q.a}${q.op}${q.b}`);
  if (recent.length > 6) recent.shift();
  lastAns = q.ans;
  return q;
}

// 1 問つくる（しゅぎょうと ぼうけんの バトルで共通）
export function mathQuestion(ctx, levelId, item = pick(ITEMS)) {
  const { h } = ctx;
  const q = makeProblem(levelId);
  const blank = h('span', { class: 'eq-blank' }, '？');
  return {
    prompt: h('div', { class: 'math-q' },
      h('div', { class: 'eq' }, `${q.a} ${q.op === '+' ? '＋' : '－'} ${q.b} ＝ `, blank),
      objects(ctx, q, item)),
    say: L.mathQ(q.a, q.op, q.b),
    choices: choicesFor(q.ans).map((v) => ({ label: v, correct: v === q.ans })),
    choiceClass: 'num',
    onCorrect: () => { blank.textContent = q.ans; blank.classList.add('filled'); },
    correctSay: [L.answer(q.ans), pick(PRAISE)],
  };
}

export default {
  id: 'math',
  title: 'けいさん',
  sub: 'しゅぎょう',
  icon: '🔢',
  color: '#3fa7ff',
  badge: (ctx) => {
    const p = ctx.progress('math');
    const n = LEVELS.reduce((s, l) => s + (p[l.id]?.plays ?? 0), 0);
    return n ? `${n}かい` : null;
  },

  mount(body, ctx, [levelId]) {
    const { h } = ctx;
    const p = ctx.progress('math');
    const level = LEVELS.find((l) => l.id === levelId);

    if (!level) {
      ctx.speak(L.whichOne);
      body.append(
        h('div', { class: 'level-grid' },
          LEVELS.map((l) => {
            const rec = p[l.id];
            return h('button', { class: 'level-card', onClick: () => ctx.go('math/' + l.id) },
              h('span', { class: 'level-icon' }, l.icon),
              h('span', { class: 'level-title' }, l.title),
              h('span', { class: 'level-sub' }, l.sub),
              rec ? h('span', { class: 'level-rec' }, rec.best >= ROUND_SIZE ? '👑 ' : '', `${rec.plays}かい`) : null);
          })));
      return;
    }

    const item = pick(ITEMS);
    return choiceQuiz(body, ctx, {
      make: () => mathQuestion(ctx, level.id, item),
      onFinish: (score) => {
        const rec = (p[level.id] ??= { plays: 0, best: 0 });
        rec.plays++;
        rec.best = Math.max(rec.best, score);
        ctx.save();
      },
      onExit: () => ctx.back(),
    });
  },
};

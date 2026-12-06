// えらぶクイズの共通エンジン。計算・ひらがな・漢字などで使い回す。
//
// choiceQuiz(body, ctx, {
//   make: (i) => ({
//     prompt: Node|string,          // 問題の見た目
//     say: 'よみあげる文',           // （なくてもよい）🔊 ボタンと最初の読み上げ
//     choices: [{ label, correct }],
//     choiceClass: 'kana',          // （なくてもよい）えらぶボタンの見た目
//     onCorrect: () => {},          // （なくてもよい）正解したときの追加演出
//     correctSay: 'やま',           // （なくてもよい）正解時に読む言葉（なければほめことば）
//   }),
//   onFinish: (score, size) => {},
//   onExit: () => {},
// })
import { L } from '../lines.js';
import { h } from './dom.js';
import { pick } from './util.js';
import { PRAISE, ROUND_SIZE } from '../config.js';

export function choiceQuiz(body, ctx, { size = ROUND_SIZE, make, onFinish, onExit }) {
  let i = 0;
  let score = 0;
  let alive = true;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));

  function next() {
    if (i >= size) return finish();
    const q = make(i);
    let missed = false;
    let locked = false;

    const dots = h('div', { class: 'quiz-dots' },
      Array.from({ length: size }, (_, k) => h('span', { class: k < i ? 'dot done' : k === i ? 'dot now' : 'dot' })));

    const sayBtn = q.say ? h('button', { class: 'btn-say', 'aria-label': 'もういちど きく', onClick: () => ctx.speak(q.say) }, '🔊') : null;

    const buttons = q.choices.map((c) => {
      const b = h('button', {
        class: 'choice',
        onClick: () => {
          if (locked) return;
          if (c.correct) {
            locked = true;
            b.classList.add('right');
            ctx.sound.correct();
            if (!missed) score++;
            q.onCorrect?.();
            ctx.speak(q.correctSay || pick(PRAISE));
            later(() => { i++; next(); }, 1300);
          } else {
            missed = true;
            b.classList.add('wrong');
            b.disabled = true;
            ctx.sound.oops();
          }
        },
      }, c.label);
      return b;
    });

    body.replaceChildren(
      h('div', { class: 'quiz' },
        dots,
        h('div', { class: 'quiz-prompt' }, q.prompt, sayBtn),
        h('div', { class: 'quiz-choices ' + (q.choiceClass || '') }, buttons)));
    if (q.say) later(() => ctx.speak(q.say), 300);
  }

  function finish() {
    const perfect = score === size;
    const starsRow = h('div', { class: 'result-stars' },
      Array.from({ length: size }, (_, k) => h('span', { class: k < score ? 'rs on' : 'rs' }, '★')));
    body.replaceChildren(
      h('div', { class: 'result' },
        h('div', { class: 'result-title' }, perfect ? 'ぜんもん せいかい！' : 'よく がんばったね！'),
        starsRow,
        h('div', { class: 'result-actions' },
          h('button', { class: 'btn btn-main', onClick: () => { i = 0; score = 0; next(); } }, '🔁 もういっかい'),
          h('button', { class: 'btn btn-sub', onClick: () => onExit?.() }, '◀ もどる'))));
    ctx.sound.fanfare();
    if (perfect) ctx.celebrate();
    ctx.speak(perfect ? L.roundPerfect : L.roundScore(score));
    if (score) later(() => ctx.addStars(score, starsRow), 700);
    onFinish?.(score, size);
  }

  next();
  return () => { alive = false; timers.forEach(clearTimeout); };
}

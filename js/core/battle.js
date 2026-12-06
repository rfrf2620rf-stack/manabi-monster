// バトル：問題に正解すると あいぼうが こうげき。あいては ハートが なくなると たおれる。
// まちがえても あいぼうは へらない（6 さいでも こわくないように）。
import { L } from '../lines.js';
import { h } from './dom.js';
import { monsterSVG } from './monster-art.js';
import { createTracer } from './trace.js';
import { fly, showCapture } from './reward.js';
import { pick } from './util.js';
import { PRAISE } from '../config.js';

export function battle(body, ctx, { foe, hp, boss = false, partner, bg, make, bonus = 3, onWin, onExit }) {
  let alive = true;
  let left = hp;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));

  const hearts = h('div', { class: 'hearts' }, Array.from({ length: hp }, () => h('span', { class: 'heart' }, '❤')));
  const foeEl = h('div', { class: 'mon foe' + (boss ? ' boss' : ''), html: monsterSVG(foe.spec) });
  const parEl = h('div', { class: 'mon partner', html: monsterSVG(partner.spec) });
  const msg = h('div', { class: 'battle-msg' });
  const qBox = h('div', { class: 'battle-q' });

  body.append(
    h('div', { class: 'battle' },
      h('div', { class: 'field', style: `--a1:${bg[0]};--a2:${bg[1]}` },
        h('div', { class: 'foe-side' },
          h('div', { class: 'mon-tag' }, h('b', {}, (boss ? '👑 ' : '') + foe.name), hearts),
          foeEl),
        h('div', { class: 'par-side' },
          parEl,
          h('div', { class: 'mon-tag' }, h('b', {}, partner.name), h('span', { class: 'lv' }, `Lv ${partner.lv}`))),
        msg),
      qBox));

  const say = (t, speakIt = true) => { msg.textContent = t; if (speakIt) ctx.speak(t); };
  say(L.appear(foe.name, boss));
  foeEl.classList.add('enter');
  later(ask, 2000);

  let tracer = null;
  function ask() {
    tracer?.destroy();
    tracer = null;
    const q = make();
    qBox.scrollTop = 0;
    if (q.kind === 'write') return askWrite(q);
    qBox.classList.remove('write');
    let locked = false;
    const buttons = q.choices.map((c) => {
      const b = h('button', {
        class: 'choice',
        onClick: () => {
          if (locked) return;
          if (c.correct) {
            locked = true;
            b.classList.add('right');
            q.onCorrect?.();
            attack(q);
          } else {
            b.classList.add('wrong');
            b.disabled = true;
            dodge();
          }
        },
      }, c.label);
      return b;
    });
    const sayBtn = q.say ? h('button', { class: 'btn-say', 'aria-label': 'もういちど きく', onClick: () => ctx.speak(q.say) }, '🔊') : null;
    qBox.replaceChildren(
      h('div', { class: 'quiz-prompt' }, q.prompt, sayBtn),
      h('div', { class: 'quiz-choices ' + (q.choiceClass || '') }, buttons));
    say('こたえを えらんで こうげきだ！', false);
    if (q.say) later(() => ctx.speak(q.say), 200);
  }

  // みないで かく もんだい：かけたら こうげき
  function askWrite(q) {
    qBox.classList.add('write');
    const pad = h('div', { class: 'battle-pad' });
    const sayBtn = h('button', { class: 'btn-say', 'aria-label': 'もういちど きく', onClick: () => ctx.speak(q.say) }, '🔊');
    qBox.replaceChildren(h('div', { class: 'quiz-prompt' }, q.prompt, sayBtn), pad);
    say('じを かいて こうげきだ！', false);
    later(() => ctx.speak(q.say), 200);
    tracer = createTracer(pad, {
      char: q.char,
      mode: 'write',
      strokes: q.strokes || 0,
      compact: true,
      mercyAfter: 1,   // バトルでは 1 回 しっぱいしたら 次は すこし ゆるめる
      onSuccess: () => attack(q, true),
      onFail: () => dodge(),
    });
  }

  function attack(q, quiet = false) {
    if (!quiet) ctx.sound.correct();
    ctx.speak(q.correctSay || pick(PRAISE));
    say(`${partner.name}の こうげき！`, false);
    parEl.animate(
      [{ transform: 'translate(0,0)' }, { transform: 'translate(36px,-28px) scale(1.08)' }, { transform: 'translate(0,0)' }],
      { duration: 420, easing: 'ease-out' });
    later(() => fly(partner.attack, parEl, foeEl, { count: 4, size: 56, duration: 520, spread: 60 }), 180);
    later(() => {
      foeEl.animate(
        [{ transform: 'translateX(0)', filter: 'brightness(1)' }, { transform: 'translateX(-14px)', filter: 'brightness(2.2)' },
         { transform: 'translateX(14px)', filter: 'brightness(1)' }, { transform: 'translateX(0)' }],
        { duration: 380 });
      left--;
      hearts.children[left]?.classList.add('lost');
      ctx.addStars(1, foeEl);
      if (left <= 0) later(win, 700);
      else later(ask, 1100);
    }, 760);
  }

  function dodge() {
    ctx.sound.oops();
    say(`${foe.name}は ひらりと よけた！ もういちど！`, false);
    foeEl.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-30px)' }, { transform: 'translateY(0)' }], { duration: 400, easing: 'ease-out' });
  }

  function win() {
    tracer?.destroy();
    tracer = null;
    foeEl.classList.add('faint');
    ctx.sound.fanfare();
    ctx.celebrate();
    say(L.defeat(foe.name));
    const isNew = onWin?.();
    qBox.replaceChildren(
      h('div', { class: 'result-actions' },
        h('button', { class: 'btn btn-main', onClick: () => onExit?.() }, '🗺️ ちずに もどる')));
    later(() => {
      if (isNew) showCapture(foe.spec, foe.name);
      ctx.addStars(bonus, foeEl);
    }, 1400);
  }

  return () => { alive = false; timers.forEach(clearTimeout); tracer?.destroy(); };
}

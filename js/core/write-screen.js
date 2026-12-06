// 文字を書く画面（ひらがな・かんじで共通）。3 つの だんかいで すすむ。
//   ① なぞる → ② うすい じで かく → ③ みないで かく
// 字ごとに できた だんかいを progress(id).lv[字] に 1〜3 で のこす。
import { h } from './dom.js';
import { createTracer } from './trace.js';
import { playStrokeOrder, hasStrokeOrder } from './stroke-anim.js';
import { L } from '../lines.js';

export const STEPS = [
  { mode: 'trace', label: '① なぞる' },
  { mode: 'fade', label: '② うすい じ' },
  { mode: 'write', label: '③ みないで' },
];

export const levelOf = (ctx, id, ch) => ctx.progress(id).lv?.[ch] || (ctx.progress(id).done?.[ch] ? 1 : 0);
export const nextStepFor = (ctx, id, ch) => Math.min(levelOf(ctx, id, ch) + 1, 3);

// 一覧のマスに つける ★（できた だんかいの数）
export function starsOf(lv) {
  return lv ? '★'.repeat(lv) + '☆'.repeat(3 - lv) : '';
}

/**
 * @param {object} o
 *   id      モジュールの id（'hiragana' など）
 *   chars   字の ならび（[{ ch }] の ch だけ使う）
 *   idx     いまの字の番号
 *   step    1〜3
 *   info    (hide) => Node   左がわの 絵や ことば（hide=true のときは 字を かくす）
 *   say     () => void       よみあげ
 *   successSay  (ch) => 文 | [文]
 */
export function writeScreen(body, ctx, { id, chars, idx, step, info, say, successSay, strokes = {} }) {
  const ch = chars[idx];
  const p = ctx.progress(id);
  p.done ??= {};
  p.lv ??= {};
  const mode = STEPS[step - 1].mode;
  const go = (i, s) => ctx.go(`${id}/t/${i}/${s}`, { replace: true });

  const stepBar = h('div', { class: 'step-bar' },
    STEPS.map((s, i) => h('button', {
      class: 'step-btn' + (i + 1 === step ? ' on' : '') + (levelOf(ctx, id, ch) >= i + 1 ? ' clear' : ''),
      onClick: () => go(idx, i + 1),
    }, s.label)));

  const nextBtn = h('button', {
    class: 'btn btn-sub', disabled: idx === chars.length - 1,
    onClick: () => go(idx + 1, nextStepFor(ctx, id, chars[idx + 1])),
  }, 'つぎの じ ▶');
  const goOn = h('button', { class: 'btn btn-main go-on', style: { visibility: 'hidden' } });
  const area = h('div', { class: 'trace-area' });

  body.append(
    h('div', { class: 'trace-layout' },
      h('div', { class: 'trace-info' },
        info(mode === 'write'),
        h('div', { class: 'say-row' },
          h('button', { class: 'btn-say', 'aria-label': 'きく', onClick: say }, '🔊'),
          hasStrokeOrder(ch) ? h('button', { class: 'btn-say btn-order', 'aria-label': 'かきじゅん', onClick: () => showOrder() }, '✍️') : null),
        goOn,
        h('div', { class: 'trace-nav' },
          h('button', { class: 'btn btn-sub', disabled: idx === 0, onClick: () => go(idx - 1, nextStepFor(ctx, id, chars[idx - 1])) }, '◀ まえ'),
          nextBtn)),
      h('div', { class: 'trace-right' }, stepBar, area)));

  const tracer = createTracer(area, {
    char: ch,
    mode,
    strokes: strokes[ch] || 0,
    onSuccess: (stage) => {
      const before = p.lv[ch] || (p.done[ch] ? 1 : 0);
      p.lv[ch] = Math.max(before, step);
      p.done[ch] = true;
      ctx.save();
      ctx.addStars(step > before ? step : 1, stage);
      stepBar.children[step - 1].classList.add('clear');
      if (step < 3) {
        goOn.textContent = step === 1 ? '② うすい じで かく ▶' : '③ みないで かく ▶';
        goOn.onclick = () => go(idx, step + 1);
        ctx.speak([successSay(ch), step === 1 ? L.stepFade : L.stepWrite].flat());
      } else {
        goOn.textContent = 'つぎの じ ▶';
        goOn.onclick = () => nextBtn.click();
        ctx.speak([successSay(ch), L.wroteIt].flat());
      }
      goOn.style.visibility = '';
      goOn.classList.add('glow');
    },
  });
  // かきじゅんの お手本（✍️ を おすと 何度でも。① なぞる では さいしょに 自動で 見せる）
  let alive = true;
  let anim = null;
  async function showOrder(intro = true) {
    anim?.stop();
    tracer.clear(true);
    if (intro) await ctx.speak(L.watchOrder);
    if (!alive) return;
    anim?.stop();
    anim = playStrokeOrder(tracer, ch, { onStroke: (n) => ctx.speak(L.count(n)) });
  }
  const t = setTimeout(async () => {
    await say();
    if (alive && step === 1 && hasStrokeOrder(ch)) showOrder(false);   // 字の なまえの すぐ あとに
  }, 400);
  return () => { alive = false; clearTimeout(t); anim?.stop(); tracer.destroy(); };
}

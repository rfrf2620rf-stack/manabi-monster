// かきじゅんの お手本アニメーション。書くマス（tracer）の上に 1 画ずつ 線を のばして見せる。
//
// const a = playStrokeOrder(tracer, 'あ', { onStroke: (n) => speak(L.count(n)) });
// await a.done;   // おわった（または とめた）
// a.stop();       // とちゅうで やめる（マスに さわっても とまる）
//
// 線の形は KanjiVG（js/data/strokes.js）。お手本の字（フォント）と 同じ 場所・大きさに そろえる。
import { STROKE_DATA } from '../data/strokes.js';

const NS = 'http://www.w3.org/2000/svg';
const COLOR_NOW = '#ff595e';    // いま かいている 画
const COLOR_DONE = '#4b3f72';   // かきおわった 画
const SPEED = 60;               // 1 秒に すすむ 長さ（109 マスの 座標で）
const PEN = 0.075;              // ペンの太さ（マスに たいする わりあい。trace.js と 同じ）

export const hasStrokeOrder = (ch) => !!STROKE_DATA[ch];

const el = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
const wait = (ms, alive) => new Promise((res) => {
  const t = setTimeout(res, ms);
  alive.cancel.push(() => { clearTimeout(t); res(); });
});
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function playStrokeOrder(tracer, ch, { onStroke, onEnd } = {}) {
  const data = STROKE_DATA[ch];
  const stage = tracer.stage;
  const alive = { on: true, cancel: [] };
  let svg = null;

  const stop = () => {
    if (!alive.on) return;
    alive.on = false;
    alive.cancel.forEach((f) => f());
    stage.removeEventListener('pointerdown', stop, true);
    if (svg) {
      const s = svg;
      s.classList.add('out');
      setTimeout(() => s.remove(), 500);
    }
    tracer.showGuide(true);
    stage.classList.remove('playing');
  };

  async function run() {
    if (!data) return;
    // マスの 大きさが きまるまで まつ
    const ready = () => {
      const b = tracer.glyphBox();
      return b && Math.abs(stage.getBoundingClientRect().width - b.size) < 2 ? b : null;
    };
    for (let i = 0; i < 30 && !ready(); i++) await wait(100, alive);
    const box = ready();
    if (!alive.on || !box) return;
    const size = box.size;
    // とちゅうで マスの 大きさが かわったら（画面の向き など）やめる
    const ro = new ResizeObserver(() => { if (Math.abs(stage.getBoundingClientRect().width - size) > 2) stop(); });
    ro.observe(stage);
    alive.cancel.push(() => ro.disconnect());
    svg = el('svg', { class: 'stroke-anim', viewBox: `0 0 ${size} ${size}` });
    const g = el('g');
    svg.append(g);
    const paths = data.p.map((d) => {
      const p = el('path', { d, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      g.append(p);
      return p;
    });
    stage.append(svg);
    stage.classList.add('playing');
    stage.addEventListener('pointerdown', stop, true);
    tracer.showGuide(false);

    // KanjiVG の 字の はんいを、お手本の字の はんいに あわせる（たて・よこの ひずみは すこしだけ）
    const b = g.getBBox();
    let sx = (box.w * size) / b.width;
    let sy = (box.h * size) / b.height;
    const k = Math.sqrt(sx * sy);
    sx = Math.min(Math.max(sx, k * 0.88), k * 1.12);
    sy = Math.min(Math.max(sy, k * 0.88), k * 1.12);
    const cx = (box.x + box.w / 2) * size;
    const cy = (box.y + box.h / 2) * size;
    const tx = cx - (b.x + b.width / 2) * sx;
    const ty = cy - (b.y + b.height / 2) * sy;
    g.setAttribute('transform', `matrix(${sx} 0 0 ${sy} ${tx} ${ty})`);
    const width = (PEN * size) / k;
    const at = (x, y) => [x * sx + tx, y * sy + ty];

    const tip = el('circle', { class: 'stroke-tip', r: PEN * size * 0.75 });
    const nums = el('g', { class: 'stroke-nums' });
    svg.append(nums, tip);
    const r = Math.max(11, size * 0.045);

    for (const [i, p] of paths.entries()) {
      const len = p.getTotalLength();
      p.setAttribute('stroke', COLOR_NOW);
      p.setAttribute('stroke-width', width);
      p.style.strokeDasharray = `${len} ${len + 10}`;
      p.style.strokeDashoffset = len;
    }

    for (const [i, p] of paths.entries()) {
      if (!alive.on) return;
      const len = p.getTotalLength();
      // 画の 番号（かきはじめの そばに）
      const s0 = p.getPointAtLength(0);
      const [nx, ny] = data.n[i] ? at(data.n[i][0] + 2.5, data.n[i][1] - 3) : at(s0.x - 6, s0.y - 6);
      const badge = el('g', { class: 'stroke-num' });
      badge.append(el('circle', { cx: nx, cy: ny, r }));
      const t = el('text', { x: nx, y: ny + r * 0.36, 'font-size': r * 1.1 });
      t.textContent = i + 1;
      badge.append(t);
      nums.append(badge);
      onStroke?.(i + 1);

      const dur = Math.min(2800, Math.max(800, (len / SPEED) * 1000));
      const t0 = performance.now();
      await new Promise((res) => {
        alive.cancel.push(res);
        const step = (now) => {
          if (!alive.on) return res();
          const u = Math.min(1, (now - t0) / dur);
          const at2 = len * ease(u);
          p.style.strokeDashoffset = len - at2;
          const q = p.getPointAtLength(at2);
          const [qx, qy] = at(q.x, q.y);
          tip.setAttribute('cx', qx);
          tip.setAttribute('cy', qy);
          if (u < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
      p.setAttribute('stroke', COLOR_DONE);
      await wait(450, alive);
    }
    tip.remove();
    await wait(1300, alive);
  }

  const done = run().catch(() => {}).finally(() => { const was = alive.on; stop(); if (was) onEnd?.(); });
  return { stop, done };
}

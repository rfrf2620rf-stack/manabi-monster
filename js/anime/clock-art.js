// とけいの 絵（SVG）。はりは CSS の transition で まわす。
//   const c = clockFace();  host.append(c.el);
//   c.set(3, 0, { dur: 1200 })   … 3じ に（さきへ すすむ むきに まわす）
//   c.set(3, 0, { instant: true })
//   c.highlight('short' | 'long' | null)
//   c.fives(n)                    … 外がわの 5・10・15… を n こ 出す
const NS = 'http://www.w3.org/2000/svg';
export const HOUR_COLOR = '#ff4d5e';
export const MIN_COLOR = '#1f8fff';

function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

export function clockFace() {
  const svg = el('svg', { viewBox: '-140 -140 280 280', class: 'an-clockface' });
  // 外がわの 5ふん ごとの かず
  const fiveG = el('g', { class: 'an-fives' });
  const fiveEls = [];
  for (let i = 1; i <= 12; i++) {
    const a = (i * 30 - 90) * (Math.PI / 180);
    const g = el('g', { class: 'an-five' });
    g.style.transformOrigin = `${Math.cos(a) * 124}px ${Math.sin(a) * 124}px`;
    g.append(
      el('circle', { cx: Math.cos(a) * 124, cy: Math.sin(a) * 124, r: 14 }),
      el('text', { x: Math.cos(a) * 124, y: Math.sin(a) * 124 + 5.5, 'font-size': i * 5 >= 10 ? 14 : 16 }, i * 5));
    fiveG.append(g);
    fiveEls.push(g);
  }
  svg.append(fiveG);
  svg.append(el('circle', { r: 104, class: 'an-rim' }), el('circle', { r: 96, class: 'an-dial' }));
  // めもり
  for (let i = 0; i < 60; i++) {
    const a = (i * 6 - 90) * (Math.PI / 180);
    const big = i % 5 === 0;
    const r1 = big ? 82 : 88;
    svg.append(el('line', {
      x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * 93, y2: Math.sin(a) * 93,
      class: big ? 'an-tick big' : 'an-tick',
    }));
  }
  for (let i = 1; i <= 12; i++) {
    const a = (i * 30 - 90) * (Math.PI / 180);
    svg.append(el('text', { x: Math.cos(a) * 67, y: Math.sin(a) * 67 + 9, class: 'an-num' }, i));
  }
  const hourHand = el('g', { class: 'an-hand an-hour' });
  hourHand.append(el('rect', { x: -6.5, y: -52, width: 13, height: 62, rx: 6.5, fill: HOUR_COLOR }));
  const minHand = el('g', { class: 'an-hand an-min' });
  minHand.append(el('rect', { x: -4, y: -84, width: 8, height: 96, rx: 4, fill: MIN_COLOR }));
  svg.append(hourHand, minHand, el('circle', { r: 9, class: 'an-cap' }));

  let total = null;   // 0じ から 何ぷん すすんだか（ふえる いっぽう）
  return {
    el: svg,
    set(h, m, { dur = 1200, instant = false } = {}) {
      let t = (h % 12) * 60 + m;
      if (total == null || instant) {
        total = t;
      } else {
        while (t < total) t += 720;
        if (t === total) dur = 0;
        total = t;
      }
      const tr = (instant || !dur ? '' : `transform ${dur}ms cubic-bezier(.45,.05,.35,1), `) + 'opacity .4s';
      for (const hand of [hourHand, minHand]) hand.style.transition = tr;
      hourHand.style.transform = `rotate(${total * 0.5}deg)`;
      minHand.style.transform = `rotate(${total * 6}deg)`;
      if (instant) void svg.getBoundingClientRect();   // つぎの うごきと まざらないように
      return instant ? 0 : dur;
    },
    highlight(which) {
      svg.classList.toggle('hl-short', which === 'short');
      svg.classList.toggle('hl-long', which === 'long');
    },
    fives(n) {
      fiveEls.forEach((g, i) => g.classList.toggle('on', i < n));
    },
  };
}

// 一覧の カードに 出す 小さな 絵
export function clockThumb() {
  const c = clockFace();
  c.set(3, 0, { instant: true });
  return c.el;
}

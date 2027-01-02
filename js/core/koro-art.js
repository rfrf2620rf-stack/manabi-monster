// ころころ そうち の 絵（SVG。1 ます = 100）
const O = 'stroke="#3b2f4a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
const svg = (w, body) => `<svg viewBox="0 0 ${w * 100} 100" aria-hidden="true">${body}</svg>`;
const plank = (x0, y0, x1, y1, c = '#f0a04b') => `<path d="M${x0} ${y0} L${x1} ${y1}" stroke="#3b2f4a" stroke-width="18" stroke-linecap="round"/><path d="M${x0} ${y0} L${x1} ${y1}" stroke="${c}" stroke-width="11" stroke-linecap="round"/>`;
const swirl = (a, b) => svg(1, `<circle cx="50" cy="50" r="44" fill="${a}" ${O}/><path d="M50 50 q12 -14 22 2 q4 24 -22 24 q-30 -2 -28 -30 q6 -30 36 -26" stroke="${b}" stroke-width="8" fill="none" stroke-linecap="round"/>`);

export const ART = {
  r: (d) => svg(2, `<path d="M${d ? 160 : 40} ${d ? 24 : 24} V96 M${d ? 110 : 90} 48 V96" stroke="#b9a7c9" stroke-width="7" stroke-linecap="round"/>${d ? plank(0, 100, 200, 0) : plank(0, 0, 200, 100)}`),
  b: () => svg(2, plank(0, 100, 200, 100, '#5cc27a')),
  s: (d) => svg(1, `<path d="M28 94 L72 86 L28 78 L72 70 L30 62" stroke="#6c7a94" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><g class="kr-plate"><rect x="14" y="48" width="72" height="14" rx="7" fill="#ff5f7a" ${O}/><path d="M50 4 L68 28 H57 V42 H43 V28 H32 Z" fill="#ff5f7a" stroke="#fff" stroke-width="4" stroke-linejoin="round" transform="rotate(${[35, -35, 0][d]} 50 40)"/></g><rect x="12" y="92" width="76" height="10" rx="5" fill="#3b2f4a"/>`),
  f: (d) => svg(1, `<g transform="${d ? 'translate(100 0) scale(-1 1)' : ''}"><path d="M36 62 V92" stroke="#3b2f4a" stroke-width="12"/><rect x="12" y="88" width="56" height="12" rx="6" fill="#2b8fd0" ${O}/><circle cx="40" cy="42" r="34" fill="#dff4ff" ${O}/><g class="kr-blade"><path d="M40 42 Q30 14 46 12 Q58 20 40 42 Q68 34 68 50 Q60 62 40 42 Q40 72 24 68 Q14 56 40 42" fill="#3fa7ff"/></g><circle cx="40" cy="42" r="6" fill="#3b2f4a"/><path class="kr-gust" d="M80 26 H97 M82 44 H99 M80 62 H97" stroke="#3fa7ff" stroke-width="6" stroke-linecap="round"/></g>`),
  d: () => svg(2, Array.from({ length: 6 }, (_, i) => `<rect class="kr-dm" data-i="${i}" x="${8 + i * 33.3}" y="32" width="15" height="66" rx="4" fill="${['#ff6b6b', '#ffb13d', '#ffe14d', '#57cc7a', '#4aa8ff', '#b07bff'][i]}" ${O}/>`).join('') + '<path d="M0 100 H200" stroke="#3b2f4a" stroke-width="8"/>'),
  x: () => svg(1, `<rect x="2" y="2" width="96" height="96" rx="10" fill="#b8a6d9" ${O}/><path d="M2 50 H98 M50 2 V50 M26 50 V98 M74 50 V98" stroke="#9580bd" stroke-width="4"/>`),
  D: () => svg(1, `<path d="M0 100 H100" stroke="#3b2f4a" stroke-width="8"/><g class="kr-gate"><rect x="30" y="2" width="40" height="94" rx="6" fill="#ffcf33" ${O}/><path d="M30 26 L70 6 M30 52 L70 32 M30 78 L70 58 M36 94 L70 82" stroke="#3b2f4a" stroke-width="7"/></g>`),
  W: () => swirl('#7a55d6', '#fff'),
  w: () => swirl('#ffb13d', '#fff'),
  G: () => svg(1, `<path d="M8 6 H92" stroke="#8a5226" stroke-width="10" stroke-linecap="round"/><g class="kr-bell"><path d="M50 8 V20" stroke="#3b2f4a" stroke-width="6"/><path d="M50 16 Q76 20 77 50 Q78 68 90 76 H10 Q22 68 23 50 Q24 20 50 16 Z" fill="#ffcf33" ${O}/><path d="M36 32 Q31 42 32 54" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="50" cy="85" r="10" fill="#e59a1c" ${O}/></g>`),
  S: () => svg(1, '<path d="M14 80 Q50 104 86 80" stroke="#b9a7c9" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="2 14"/><circle cx="50" cy="50" r="40" fill="none" stroke="#ff7b9c" stroke-width="6" stroke-dasharray="14 12"/>'),
  '*': () => svg(1, `<path d="M50 14 L60 38 L86 41 L67 58 L73 84 L50 70 L27 84 L33 58 L14 41 L40 38 Z" fill="#ffd23f" ${O}/>`),
  o: () => svg(1, BALL2),
};
const ball = (a, b) => `<circle cx="50" cy="69" r="23" fill="${a}" ${O}/><path d="M29 62 Q50 78 71 62" stroke="${b}" stroke-width="7" fill="none"/><circle cx="42" cy="59" r="5" fill="#fff"/>`;
const BALL2 = ball('#4aa8ff', '#fff');
// まわりながら ころがる ボール（直径 = 0.48 ます）
export const BALL = (main) => `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="${main ? '#ff5f5f' : '#4aa8ff'}" stroke="#3b2f4a" stroke-width="8"/><path d="M8 50 Q50 76 92 50" stroke="#fff" stroke-width="14" fill="none"/><circle cx="34" cy="28" r="9" fill="#fff"/></svg>`;
export const FLOOR = (n) => svg(n, plank(4, 100, n * 100 - 4, 100, '#a98bd0'));
export const BLOCK = (n) => svg(n, `<rect x="2" y="2" width="${n * 100 - 4}" height="96" rx="10" fill="#b8a6d9" ${O}/><path d="M2 50 H${n * 100 - 2} ${Array.from({ length: n }, (_, i) => `M${i * 100 + 50} 2 V50 M${i * 100 + 100} 50 V98`).join(' ')}" stroke="#9580bd" stroke-width="4"/>`);

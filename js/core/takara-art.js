// たからさがしの 絵（ぜんぶ SVG。1 ますの 大きさに 合わせて のびちぢみする）
const O = 'stroke="#3b2f4a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const svg = (body, box = '0 0 100 100') => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;

const tree = (a, b, snow = '') => svg(`<rect x="43" y="68" width="14" height="24" rx="4" fill="#9a6a3c" ${O}/><path d="M50 6 L80 44 H68 L88 74 H12 L32 44 H20 Z" fill="${a}" ${O}/><path d="M50 14 L38 34 M34 56 L26 68" stroke="${b}" stroke-width="5" stroke-linecap="round" fill="none"/>${snow}`);
const rock = (a, b, more = '') => svg(`<path d="M10 82 L18 40 L42 14 L72 20 L92 52 L88 84 Z" fill="${a}" ${O}/><path d="M42 14 L50 44 L18 40 M50 44 L88 54 M50 44 L46 82" stroke="${b}" stroke-width="3" fill="none"/>${more}`);
export const WALL = {
  mori: tree('#3d9a50', '#7fd18b'),
  kinzan: rock('#8d7763', '#6c5948', '<path d="M24 60 l9 -5 l6 8 l-9 6 z M62 30 l9 1 l2 8 l-10 1 z M66 66 l10 -3 l4 8 l-10 5 z" fill="#ffd23f" stroke="#c98a1b" stroke-width="2"/>'),
  umi: rock('#b9a88f', '#95846b', '<path d="M8 86 q10 -9 20 0 t20 0 t20 0 t24 0" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>'),
  yuki: tree('#4f8f9d', '#a9dbe4', '<path d="M50 6 L64 24 Q56 20 50 26 Q44 20 36 24 Z M32 44 Q40 52 48 46 Q58 54 68 44 L76 56 Q50 66 24 56 Z" fill="#fff"/>'),
  shiro: svg(`<path d="M8 92 V26 H24 V38 H40 V26 H60 V38 H76 V26 H92 V92 Z" fill="#8a7fc0" ${O}/><path d="M8 60 H92 M36 60 V92 M64 60 V92 M50 40 V60" stroke="#6a5fa3" stroke-width="3"/>`),
};
const wave = (a, b) => svg(`<path d="M0 34 q12 -14 25 0 t25 0 t25 0 t25 0 M0 62 q12 -14 25 0 t25 0 t25 0 t25 0" stroke="${a}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M12 84 q12 -12 25 0 t25 0 t25 0" stroke="${b}" stroke-width="5" fill="none" stroke-linecap="round"/>`);
export const HOLE = {
  umi: wave('#bdeaff', '#8fd6f7'),
  yuki: svg('<path d="M8 50 Q14 20 48 16 Q88 18 92 48 Q88 84 50 86 Q14 82 8 50 Z" fill="#2f5f9e" stroke="#fff" stroke-width="5"/><path d="M24 52 Q34 34 56 34" stroke="#6fa3e0" stroke-width="6" fill="none" stroke-linecap="round"/>'),
  shiro: svg('<rect x="4" y="4" width="92" height="92" rx="14" fill="#1a1f55"/><path d="M28 24 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z M70 54 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4 z" fill="#ffe27a"/><circle cx="66" cy="26" r="3" fill="#fff"/><circle cx="30" cy="72" r="3" fill="#fff"/>'),
};
export const GEM = {
  kinzan: svg(`<path d="M20 62 L30 34 L54 24 L78 38 L82 64 L58 80 L32 78 Z" fill="#ffcf33" ${O}/><path d="M54 24 L50 50 L20 62 M50 50 L82 64 M50 50 L58 80" stroke="#d99a10" stroke-width="3" fill="none"/><path d="M36 40 l8 -4" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`),
  umi: svg(`<path d="M50 82 L18 50 Q14 28 32 26 Q40 14 50 20 Q60 14 68 26 Q86 28 82 50 Z" fill="#ff9fc0" ${O}/><path d="M50 80 V24 M50 80 L32 30 M50 80 L68 30" stroke="#e56f9b" stroke-width="3" fill="none"/>`),
  yuki: svg(`<path d="M50 14 L80 40 L50 88 L20 40 Z" fill="#8fe3ff" ${O}/><path d="M20 40 H80 M50 14 L38 40 L50 88 L62 40 Z" stroke="#4db3dc" stroke-width="3" fill="none"/>`),
  shiro: svg(`<path d="M50 12 L61 37 L88 40 L68 58 L74 85 L50 71 L26 85 L32 58 L12 40 L39 37 Z" fill="#ffd23f" ${O}/>`),
};
export const KEY = svg(`<circle cx="34" cy="50" r="20" fill="#ffd23f" ${O}/><circle cx="34" cy="50" r="8" fill="#fff" ${O}/><path d="M54 45 H90 V66 H80 V56 H74 V64 H64 V56 H54 Z" fill="#ffd23f" ${O}/>`);
export const DOOR = svg(`<path d="M16 94 V40 Q16 8 50 8 Q84 8 84 40 V94 Z" fill="#b5713a" ${O}/><path d="M38 14 V94 M62 14 V94" stroke="#8a5226" stroke-width="3"/><rect x="38" y="50" width="24" height="22" rx="5" fill="#ffd23f" ${O}/><path d="M50 58 V65" stroke="#3b2f4a" stroke-width="5" stroke-linecap="round"/>`);
const box = `<path d="M12 50 H88 V84 Q88 90 82 90 H18 Q12 90 12 84 Z" fill="#c9793a" ${O}/><path d="M26 50 V90 M74 50 V90" stroke="#ffd23f" stroke-width="8"/>`;
export const CHEST = svg(`${box}<path d="M12 50 V40 Q12 18 34 18 H66 Q88 18 88 40 V50 Z" fill="#e0914b" ${O}/><path d="M26 22 V50 M74 22 V50" stroke="#ffd23f" stroke-width="8"/><rect x="40" y="42" width="20" height="20" rx="5" fill="#ffd23f" ${O}/><path d="M50 49 V55" stroke="#3b2f4a" stroke-width="5" stroke-linecap="round"/>`);
export const CHEST_OPEN = svg(`<path d="M12 46 L18 20 Q20 10 32 10 H68 Q80 10 82 20 L88 46 Z" fill="#8f4f22" ${O}/><ellipse cx="50" cy="48" rx="34" ry="10" fill="#fff3b0"/>${box}`);

// やじるし（あるく）と、ぴょーんの やじるし（ジャンプ）
const TURN = { r: 0, d: 90, l: 180, u: -90 };
export function arrow(card) {
  const k = card.toLowerCase();
  if (card === k) return svg(`<path d="M14 40 H50 V18 L88 50 L50 82 V60 H14 Z" fill="#fff" stroke="rgba(0,0,0,.18)" stroke-width="3" stroke-linejoin="round" transform="rotate(${TURN[k]} 50 50)"/>`);
  // たての ジャンプは、まっすぐ上（下）を さす 三角と、とびこえる あな で あらわす
  if (k === 'u' || k === 'd') return svg(`<g transform="${k === 'd' ? 'rotate(180 50 50)' : ''}"><path d="M36 90 Q92 66 52 36" stroke="#fff" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M50 6 L78 42 H22 Z" fill="#fff"/><circle cx="36" cy="62" r="9" fill="rgba(0,0,0,.28)"/></g>`);
  const t = k === 'l' ? 'translate(100 0) scale(-1 1)' : '';
  return svg(`<g transform="${t}"><path d="M14 72 Q40 2 70 44" stroke="#fff" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M50 50 L92 36 L82 78 Z" fill="#fff"/><circle cx="46" cy="78" r="9" fill="rgba(0,0,0,.28)"/></g>`);
}
// さどがしまの かたち（data/japan-map.js と 同じ 形）
export const SADO = 'M1628,1586l5,1 8-2 5,0 0,8-1,4-7,10-2,4-2,8-2,3-18,12-17,6-3,1-4-1-1-4 1-3 8-1 2-2 1-2 0-9 1-3 5-6 2-3-4-6-11,3-2-6 0-8 3-8 7-9 2-7 6-5 2-2 7-7 4-3 6-12 4-1 4-1 0,4-2,13-3,12-7,16-1,7 1,3 2,0z';

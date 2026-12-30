// たからさがしの きまり（画面と べつに しておき、tools/check-takara.mjs でも つかう）
import { DIRS, hasJump, isLoop } from '../data/takara.js';

// 地図の 文字 → しらべやすい形
export function parse(stage) {
  const rows = stage.map, W = rows[0].length, H = rows.length, gems = [];
  let start, goal;
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c === 'S') start = { x, y }; if (c === 'G') goal = { x, y }; if (c === '*') gems.push(x + ',' + y);
  }));
  return { W, H, start, goal, gems, at: (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : rows[y][x]) };
}
export const begin = (m) => ({ x: m.start.x, y: m.start.y, got: [], key: false });

// カード 1 まい（'r' … あるく、'R' … ジャンプ）を 進める。→ { s: 新しい ようす, ev }
//   ev: ok | gem | key | win | closed（まだ あかない たからばこ）| bonk | locked | splash
export function step(m, s, card) {
  const low = card.toLowerCase(), n = card === low ? 1 : 2, [dx, dy] = DIRS[low];
  const over = m.at(s.x + dx, s.y + dy), x = s.x + dx * n, y = s.y + dy * n, c = m.at(x, y);
  // かべと しまった とびらは とびこえられない
  if (n === 2 && (over === '#' || (over === 'D' && !s.key))) return { s, ev: over === 'D' ? 'locked' : 'bonk', x: s.x + dx, y: s.y + dy };
  if (c === '#') return { s, ev: 'bonk', x, y };
  if (c === 'D' && !s.key) return { s, ev: 'locked', x, y };
  const t = { ...s, x, y };
  if (c === 'o') return { s: t, ev: 'splash', x, y };
  const id = x + ',' + y;
  if (c === '*' && !s.got.includes(id)) return { s: { ...t, got: [...s.got, id] }, ev: 'gem', x, y };
  if (c === 'k' && !s.key) return { s: { ...t, key: true }, ev: 'key', x, y };
  if (c === 'G') return { s: t, ev: t.got.length === m.gems.length ? 'win' : 'closed', x, y };
  return { s: t, ev: 'ok', x, y };
}
const sig = (s) => `${s.x},${s.y},${s.key},${[...s.got].sort().join(';')}`;
const BAD = new Set(['bonk', 'locked', 'splash']);

// プログラムを さいごまで 走らせた 記録。end: win | bonk | locked | splash | short（たりない）| left（のこりあり）| round（ぐるぐる）
export function run(stage, cards) {
  const m = parse(stage), log = [], loop = isLoop(stage), seen = new Set();
  let s = begin(m);
  if (!cards.length) return { log, end: 'short' };
  for (;;) {
    if (loop) { if (seen.has(sig(s))) return { log, end: 'round' }; seen.add(sig(s)); }
    for (let i = 0; i < cards.length; i++) {
      const r = step(m, s, cards[i]);
      log.push({ i, card: cards[i], ...r }); s = r.s;
      if (r.ev === 'win' || BAD.has(r.ev)) return { log, end: r.ev };
    }
    if (!loop) return { log, end: s.x === m.goal.x && s.y === m.goal.y ? 'left' : 'short' };
  }
}
export const cardsFor = (stage) => (hasJump(stage) ? [...'rdluRDLU'] : [...'rdlu']);

// いちばん みじかい こたえ（ヒントの あしあとと、「さいたん」の しるしに つかう）
export function solve(stage) {
  const all = cardsFor(stage);
  if (isLoop(stage)) {
    let layer = [[]];
    for (let n = 1; n <= stage.slots; n++) {
      const next = [];
      for (const p of layer) for (const c of all) { const q = [...p, c]; if (run(stage, q).end === 'win') return q; next.push(q); }
      layer = next;
    }
    return null;
  }
  const m = parse(stage), q = [{ s: begin(m), p: [] }], seen = new Set([sig(q[0].s)]);
  while (q.length) {
    const { s, p } = q.shift();
    for (const c of all) {
      const r = step(m, s, c);
      if (r.ev === 'win') return [...p, c];
      if (BAD.has(r.ev) || seen.has(sig(r.s))) continue;
      seen.add(sig(r.s)); q.push({ s: r.s, p: [...p, c] });
    }
  }
  return null;
}
export const slotsOf = (stage, best) => stage.slots || Math.min(16, best.length + 3);

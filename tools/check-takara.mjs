// たからさがしの ステージが ぜんぶ とけるか、いちばん みじかい こたえは 何まいか を たしかめる
//   node tools/check-takara.mjs
import { ALL, isLoop } from '../js/data/takara.js';
import { parse, run, solve, slotsOf } from '../js/core/takara-rules.js';
const A = { r: '→', d: '↓', l: '←', u: '↑', R: '⇒', D: '⇓', L: '⇐', U: '⇑' };
let bad = 0;
for (const s of ALL) {
  const m = parse(s), w = new Set(s.map.map((r) => r.length)), p = solve(s);
  const err = w.size > 1 ? '行の長さが ちがう' : !m.start || !m.goal ? 'S か G が ない' : !p ? 'とけない' : run(s, p).end !== 'win' ? 'こたえが おかしい' : '';
  if (err) bad++;
  console.log(`${s.id.padEnd(9)} ${m.W}x${m.H} ${err ? '★' + err : `${p.length}まい${isLoop(s) ? '（くりかえし ' + run(s, p).log.length + '歩）' : ''} / 枠${slotsOf(s, p)}  ${p.map((c) => A[c]).join('')}`}  ${s.map.join(' ')}`);
}
console.log(bad ? `★ ${bad} 面 なおして` : `OK ${ALL.length} 面`);
process.exit(bad ? 1 : 0);

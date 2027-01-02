// ころころ そうち の ステージが、おてほんの 答えで クリアできて ほしも とれるか たしかめる
//   node tools/check-koro.mjs
import { ALL } from '../js/data/koro.js';
import { simulate, blocked, canPut, cellsOf, W, H } from '../js/core/koro-physics.js';
let bad = 0;
for (const s of ALL) {
  const err = [], used = blocked(s.map), n = {};
  for (const f of s.fix) cellsOf(f).forEach((c) => used.add(c.join()));
  if (s.map.length !== H || s.map.some((r) => r.length !== W)) err.push('大きさが ちがう');
  for (const p of s.ans) { if (!canPut(used, p)) err.push('おけない ところ ' + p); cellsOf(p).forEach((c) => used.add(c.join())); n[p[0]] = (n[p[0]] || 0) + 1; }
  for (const k in n) if (n[k] > (s.tray[k] || 0)) err.push('部品が たりない ' + k);
  const w = simulate(s, s.ans);
  if (w.over !== 'win') err.push('ベルが ならない'); if (!w.got) err.push('ほしが とれない');
  if (simulate(s, []).over === 'win') err.push('なにも おかなくても クリアできる');
  if (err.length) bad++;
  console.log(s.id.padEnd(9), err.length ? '★ ' + err.join('・') : `${s.ans.length}こ ${w.t.toFixed(1)}びょう`);
}
console.log(bad ? `★ ${bad} 面 なおして` : `OK ${ALL.length} 面`);
process.exit(bad ? 1 : 0);

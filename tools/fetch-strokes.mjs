// 書き順データ（KanjiVG）を取ってきて js/data/strokes.js にまとめる。
//   node tools/fetch-strokes.mjs
// KanjiVG: https://kanjivg.tagaini.net/  © Ulrich Apel, CC BY-SA 3.0
// 1 画ずつの線（SVG の path）と、画の番号を置く位置だけを取り出す（座標は 109×109）。
import { writeFile } from 'node:fs/promises';
import { LIST, STROKES as HS } from '../js/data/hiragana.js';
import { KANJI, STROKES as KS } from '../js/data/kanji.js';

const SRC = (cp) => `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${cp}.svg`;
const chars = [...LIST, ...KANJI.map((k) => k.k)];
const out = {};
const warn = [];

async function one(ch) {
  const cp = ch.codePointAt(0).toString(16).padStart(5, '0');
  const res = await fetch(SRC(cp));
  if (!res.ok) throw new Error(`${ch} ${res.status}`);
  const svg = await res.text();
  const paths = [...svg.matchAll(/<path[^>]*id="kvg:[0-9a-f]+-s(\d+)"[^>]*\sd="([^"]+)"/g)]
    .sort((a, b) => a[1] - b[1]).map((m) => m[2]);
  const nums = [...svg.matchAll(/matrix\(1 0 0 1 ([\d.]+) ([\d.]+)\)">(\d+)</g)]
    .sort((a, b) => a[3] - b[3]).map((m) => [+m[1], +m[2]]);
  if (!paths.length) throw new Error(`${ch} no paths`);
  const want = HS[ch] ?? KS[ch];
  if (want && want !== paths.length) warn.push(`${ch}: KanjiVG ${paths.length}画 / アプリ ${want}画`);
  out[ch] = { p: paths, n: nums };
}

for (let i = 0; i < chars.length; i += 6) {
  await Promise.all(chars.slice(i, i + 6).map(one));
}

const body = `// 書き順データ（自動生成：node tools/fetch-strokes.mjs）
// 出典：KanjiVG (https://kanjivg.tagaini.net/) © Ulrich Apel, CC BY-SA 3.0
// p = 1 画ずつの SVG path（109×109）、n = 画の番号を置く位置
export const CREDIT = '書き順：KanjiVG (CC BY-SA 3.0)';
export const STROKE_DATA = ${JSON.stringify(out)};
`;
await writeFile(new URL('../js/data/strokes.js', import.meta.url), body);
console.log(`${Object.keys(out).length} 字, ${body.length} bytes`);
if (warn.length) console.log('画数のちがい:\n' + warn.join('\n'));

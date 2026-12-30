// にほんちずの 地図の形（js/data/japan-map.js）を作る。ふだんは 動かさなくてよい。
//
// つかいかた（部品と もとデータは アプリの外の フォルダに入れる）：
//   1) どこかの作業フォルダで: npm i topojson-server topojson-client topojson-simplify
//   2) 同じフォルダに Natural Earth の 2 つのファイルを 置く
//        https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
//        https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson
//   3) その作業フォルダから:   node （アプリの場所）/tools/make-japan.mjs
//
// もとデータ：Natural Earth 10m（パブリックドメイン）
//   ・北方領土は もとデータでは ロシア（サハリン州）に 入っているので、北海道に うつす
//   ・佐渡島は 新潟県から 切りはなして 'sado' にする（べつに タッチできるように）
//   ・沖縄県と 奄美群島は 左上の わくに うつす
//   ・小笠原諸島など 遠くの 小さな島は 入れていない
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(join(process.cwd(), 'x.js'));
const load = (n) => import(pathToFileURL(req.resolve(n)));
const { topology } = await load('topojson-server');
const { feature, neighbors } = await load('topojson-client');
const { presimplify, simplify } = await load('topojson-simplify');
const read = (f) => JSON.parse(readFileSync(join(process.cwd(), f), 'utf8')).features;

const UNIT = 200;                 // 緯度 1 度 = 200
const TOLERANCE = 1.6;            // へらす つよさ（大きいほど 線が 少ない）
const TOP = 46, LEFT = 128.2, COS = Math.cos(37.5 * Math.PI / 180);
const main = ([x, y]) => [(x - LEFT) * COS * UNIT, (TOP - y) * UNIT];
// 沖縄の わく（左上）
const BOX = { lon: 125.0, lat: 28.7, scale: 1.2, x: 26, y: 30, w: 1000, h: 940 };
const inset = ([lon, lat]) => {
  // 宮古・八重山は はなれているので、沖縄本島の ほうへ よせる
  const [x, y] = lon < 125.6 ? [lon + 2.2, lat + 0.9] : [lon, lat];
  return [BOX.x + 20 + (x - BOX.lon) * COS * UNIT * BOX.scale, BOX.y + 20 + (BOX.lat - y) * UNIT * BOX.scale];
};

const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const box = (r) => r.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [999, 999, -999, -999]);
const areaOf = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [p, q] = r[(i + 1) % r.length]; return s + x * q - p * y; }, 0) / 2);

// ---------- 県ごとに あつめる ----------
const shapes = {};
const put = (code, poly, proj) => (shapes[code] ??= []).push(poly.map((r) => r.map(proj)));
for (const f of read('ne_10m_admin_1_states_provinces.geojson')) {
  const jp = f.properties.adm0_a3 === 'JPN';
  if (!jp && f.properties.adm0_a3 !== 'RUS') continue;
  for (const p of polysOf(f.geometry)) {
    const [x0, y0, x1, y1] = box(p[0]);
    if (!jp) { if (x0 > 145.3 && x1 < 149 && y0 > 43.3 && y1 < 45.6) put('01', p, main); continue; }
    const code = f.properties.iso_3166_2.slice(3);
    if (code === '15' && y0 > 37.7 && x1 < 138.7) put('sado', p, main);
    else if (code === '47') { if (x1 < 129) put(code, p, inset); }                // 大東諸島は わくの 外
    else if (code === '46' && y1 < 29) put(code, p, inset);                       // 奄美群島
    else if ((code === '13' && y1 < 33) || (code === '46' && y1 < 30)) continue;         // 八丈島より 南・トカラ列島
    else put(code, p, main);
  }
}

// ---------- となりと つながったまま 線を へらす ----------
const geo = Object.fromEntries(Object.entries(shapes).map(([k, c]) => [k, { type: 'MultiPolygon', coordinates: c }]));
const topo = presimplify(topology(geo));
const codes = Object.keys(geo).sort();
const size = new Map();
for (const k of codes) for (const p of topo.objects[k].arcs) for (const ring of p) {
  let b = [1e9, 1e9, -1e9, -1e9];
  for (const a of ring) { const q = box(topo.arcs[a < 0 ? ~a : a]); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
  const d = Math.max(b[2] - b[0], b[3] - b[1]);
  for (const a of ring) { const i = a < 0 ? ~a : a; size.set(i, Math.min(size.get(i) ?? 1e9, d)); }
}
topo.arcs.forEach((arc, i) => { if (size.get(i) < 130) for (const p of arc) if (p[2] !== Infinity) p[2] *= 40; });   // 小さな島は のこす
const slim = simplify(topo, TOLERANCE);

// ---------- となりどうしが ちがう色に なるように 0〜3 を わりあてる ----------
const near = neighbors(codes.map((k) => slim.objects[k]));
const shade = {};
codes.map((k, i) => [k, near[i]]).sort((a, b) => b[1].length - a[1].length).forEach(([k, ns]) => {
  const used = new Set(ns.map((j) => shade[codes[j]]));
  const free = [0, 1, 2, 3, 4].filter((c) => !used.has(c));
  shade[k] = free[Number(k) % Math.min(free.length, Math.max(1, 4 - used.size))] ?? free[0];
});

// ---------- 名前・えもじを おく 場所（いちばん 広い ところの まん中） ----------
const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c; } return c; };
const edge = (r, x, y) => { let m = 1e9; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[j], dx = r[i][0] - a, dy = r[i][1] - b; const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - a - t * dx, y - b - t * dy)); } return m; };
function middle(r) {
  const [x0, y0, x1, y1] = box(r); let best = [0, 0, -1];
  for (let i = 1; i < 60; i++) for (let j = 1; j < 60; j++) {
    const x = x0 + (x1 - x0) * i / 60, y = y0 + (y1 - y0) * j / 60;
    if (!inside(r, x, y)) continue;
    const d = edge(r, x, y); if (d > best[2]) best = [x, y, d];
  }
  return best.map(Math.round);
}

// ---------- 書き出し（SVG の path。Path2D にも そのまま わたせる） ----------
let points = 0;
function pathOf(rings) {
  let s = '';
  for (const r of rings) {
    const q = r.map((p) => p.map(Math.round)).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
    if (q[0][0] === q.at(-1)[0] && q[0][1] === q.at(-1)[1]) q.pop();
    if (q.length < 3) continue;
    points += q.length;
    s += `M${q[0]}l` + q.slice(1).map((p, i) => `${p[0] - q[i][0]},${p[1] - q[i][1]}`).join(' ') + 'z';
  }
  return s.replace(/,-/g, '-').replace(/ -/g, '-');
}
const out = {};
for (const k of codes) {
  const rings = feature(slim, slim.objects[k]).geometry.coordinates.map((p) => p[0]).sort((a, b) => areaOf(b) - areaOf(a));
  // 点に しか 見えない 島は すてる（1 つ目は かならず のこす）
  const keep = rings.filter((r, i) => !i || areaOf(r) > 24);
  out[k] = { c: middle(keep[0]), s: shade[k], d: pathOf(keep) };
}
const biwa = read('ne_10m_lakes.geojson').find((f) => /biwa/i.test(f.properties.name || '') || (() => { const b = box(polysOf(f.geometry)[0][0]); return b[0] > 135.7 && b[2] < 136.4 && b[1] > 34.8 && b[3] < 35.7; })());
const lake = pathOf(polysOf(biwa.geometry).map((p) => p[0].map(main)));

const all = Object.values(shapes).flat().map((p) => box(p[0]));
const view = [0, 0, Math.ceil(Math.max(...all.map((b) => b[2]))) + 40, Math.ceil(Math.max(...all.map((b) => b[3]))) + 40];
const js = `// tools/make-japan.mjs が 作る（手で なおさない）。地図：Natural Earth（パブリックドメイン）
// c … [まん中 x, y, ひろさ]、s … 色の 番号、d … SVG の path
export const VIEW = ${JSON.stringify(view)};
export const INSET = ${JSON.stringify([BOX.x, BOX.y, BOX.w, BOX.h])};
export const LAKE = '${lake}';
export const SHAPES = {
${codes.map((k) => `  '${k}': ${JSON.stringify(out[k])},`).join('\n')}
};
`;
writeFileSync(join(APP, 'js/data/japan-map.js'), js);
console.log(`japan-map.js: ${codes.length} こ、点 ${points}、${(js.length / 1024).toFixed(1)} KB  画面 ${view}`);
console.log('沖縄の わく：', ['46', '47'].map((k) => shapes[k].flat().map(box).filter((b) => b[0] < 1100 && b[1] < 900).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [9e9, 9e9, -9e9, -9e9]).map(Math.round)));

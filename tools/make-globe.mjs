// ちきゅうぎの 地図の形（js/data/globe-mesh.js）と 国旗（flags/*.webp）を作る。ふだんは 動かさなくてよい。
//
// つかいかた（部品は アプリの外の フォルダに入れる）：
//   1) どこかの作業フォルダで: npm i world-atlas topojson-client topojson-simplify earcut flag-icons sharp
//   2) その作業フォルダから:   node （アプリの場所）/tools/make-globe.mjs
//
// もとデータ：地図 = Natural Earth（パブリックドメイン）、国旗 = flag-icons（MIT）
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COUNTRIES, NO_FLAG } from '../js/data/countries.js';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(join(process.cwd(), 'x.js'));
const load = async (n) => { const m = await import(pathToFileURL(req.resolve(n))); return m.default && Object.keys(m).length <= 1 ? m.default : { ...m, ...(m.default?.feature || m.default?.presimplify ? m.default : {}) }; };
const { feature } = await load('topojson-client');
const { presimplify, simplify } = await load('topojson-simplify');
const earcutM = await import(pathToFileURL(req.resolve('earcut')));
const earcut = earcutM.default?.default || earcutM.default;
const sharp = (await import(pathToFileURL(req.resolve('sharp')))).default;

// Natural Earth の 名前 → コード（あとの行は 海外領土など：おやの国に まとめる）
const NAME = Object.fromEntries(`Zimbabwe zw|Zambia zm|Yemen ye|Vietnam vn|Venezuela ve|Vatican va|Vanuatu vu|Uzbekistan uz|Uruguay uy|Micronesia fm|Marshall Is. mh|United States of America us|United Kingdom gb|United Arab Emirates ae|Ukraine ua|Uganda ug|Turkmenistan tm|Turkey tr|Tunisia tn|Trinidad and Tobago tt|Tonga to|Togo tg|Timor-Leste tl|Thailand th|Tanzania tz|Tajikistan tj|Taiwan tw|Syria sy|Switzerland ch|Sweden se|eSwatini sz|Suriname sr|S. Sudan ss|Sudan sd|Sri Lanka lk|Spain es|South Korea kr|South Africa za|Somalia so|Somaliland so|Solomon Is. sb|Slovakia sk|Slovenia si|Singapore sg|Sierra Leone sl|Seychelles sc|Serbia rs|Senegal sn|Saudi Arabia sa|São Tomé and Principe st|San Marino sm|Samoa ws|St. Vin. and Gren. vc|Saint Lucia lc|St. Kitts and Nevis kn|Rwanda rw|Russia ru|Romania ro|Qatar qa|Portugal pt|Poland pl|Philippines ph|Peru pe|Paraguay py|Papua New Guinea pg|Panama pa|Palau pw|Pakistan pk|Oman om|Norway no|North Korea kp|Nigeria ng|Niger ne|Nicaragua ni|New Zealand nz|Niue nu|Cook Is. ck|Netherlands nl|Nepal np|Nauru nr|Namibia na|Mozambique mz|Morocco ma|W. Sahara eh|Montenegro me|Mongolia mn|Moldova md|Monaco mc|Mexico mx|Mauritius mu|Mauritania mr|Malta mt|Mali ml|Maldives mv|Malaysia my|Malawi mw|Madagascar mg|Macedonia mk|Luxembourg lu|Lithuania lt|Liechtenstein li|Libya ly|Liberia lr|Lesotho ls|Lebanon lb|Latvia lv|Laos la|Kyrgyzstan kg|Kuwait kw|Kosovo xk|Kiribati ki|Kenya ke|Kazakhstan kz|Jordan jo|Japan jp|Jamaica jm|Italy it|Israel il|Palestine ps|Ireland ie|Iraq iq|Iran ir|Indonesia id|India in|Iceland is|Hungary hu|Honduras hn|Haiti ht|Guyana gy|Guinea-Bissau gw|Guinea gn|Guatemala gt|Grenada gd|Greece gr|Ghana gh|Germany de|Georgia ge|Gambia gm|Gabon ga|France fr|Finland fi|Fiji fj|Ethiopia et|Estonia ee|Eritrea er|Eq. Guinea gq|El Salvador sv|Egypt eg|Ecuador ec|Dominican Rep. do|Dominica dm|Djibouti dj|Greenland gl|Denmark dk|Czechia cz|N. Cyprus cy|Cyprus cy|Cuba cu|Croatia hr|Côte d'Ivoire ci|Costa Rica cr|Dem. Rep. Congo cd|Congo cg|Comoros km|Colombia co|China cn|Chile cl|Chad td|Central African Rep. cf|Cabo Verde cv|Canada ca|Cameroon cm|Cambodia kh|Myanmar mm|Burundi bi|Burkina Faso bf|Bulgaria bg|Brunei bn|Brazil br|Botswana bw|Bosnia and Herz. ba|Bolivia bo|Bhutan bt|Benin bj|Belize bz|Belgium be|Belarus by|Barbados bb|Bangladesh bd|Bahrain bh|Bahamas bs|Azerbaijan az|Austria at|Australia au|Armenia am|Argentina ar|Antigua and Barb. ag|Angola ao|Andorra ad|Algeria dz|Albania al|Afghanistan af|Antarctica aq
N. Mariana Is. us|U.S. Virgin Is. us|Guam us|American Samoa us|Puerto Rico us|S. Geo. and the Is. gb|Br. Indian Ocean Ter. gb|Saint Helena gb|Pitcairn Is. gb|Anguilla gb|Falkland Is. gb|Cayman Is. gb|Bermuda gb|British Virgin Is. gb|Turks and Caicos Is. gb|Montserrat gb|Jersey gb|Guernsey gb|Isle of Man gb|Aruba nl|Curaçao nl|Sint Maarten nl|St. Pierre and Miquelon fr|Wallis and Futuna Is. fr|St-Martin fr|St-Barthélemy fr|Fr. Polynesia fr|New Caledonia fr|Fr. S. Antarctic Lands fr|Åland fi|Faeroe Is. dk|Macao cn|Hong Kong cn|Indian Ocean Ter. au|Heard I. and McDonald Is. au|Norfolk Island au|Ashmore and Cartier Is. au|Siachen Glacier -`
  .split(/[|\n]/).map((s) => { const i = s.lastIndexOf(' '); return [s.slice(0, i), s.slice(i + 1)]; }));

const topo = JSON.parse(readFileSync(req.resolve('world-atlas/countries-50m.json'), 'utf8'));

// ---------- 線を へらす（小さな島・国は あまり へらさない）----------
const pre = presimplify(topo);
const small = new Map();
for (const g of topo.objects.countries.geometries) {
  const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  for (const p of polys) for (const ring of p) {
    let x0 = 999, x1 = -999, y0 = 999, y1 = -999;
    for (const a of ring) for (const [x, y] of pre.arcs[a < 0 ? ~a : a]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const d = Math.max(x1 - x0, y1 - y0);
    for (const a of ring) { const k = a < 0 ? ~a : a; small.set(k, Math.min(small.get(k) ?? 999, d)); }
  }
}
pre.arcs.forEach((arc, i) => {
  const d = small.get(i) ?? 999;
  const boost = d < 1.5 ? 200 : d < 4 ? 20 : d < 9 ? 3.5 : 1;
  for (const p of arc) if (p[2] !== Infinity) p[2] *= boost;
});
const slim = simplify(pre, 0.08)   /* 安い タブレットでも なめらかに 回るよう、ひかえめな 細かさ */;
const feats = feature(slim, slim.objects.countries).features;

// ---------- 国ごとに ポリゴンを あつめる ----------
// 日付変更線を またぐ 国は 経度を 180 より 先まで のばして ひとつづきに する（ロシア・フィジー）
function unwrap(p, code) {
  if (code === 'aq') {
    const far = (r, i) => Math.abs(r[i][0] - r[(i + r.length - 1) % r.length][0]) > 180;
    const r = p.find((q) => q.some(([, y]) => y > -89) && q.some((_, i) => i && far(q, i)));
    if (!r) return p;
    const o = r.slice(0, -1), k = o.findIndex((_, i) => far(o, i));
    const c = [...o.slice(k), ...o.slice(0, k)], e = Math.sign(c[0][0]) * 180;
    return [[[e, c[0][1]], ...c, [-e, c.at(-1)[1]], [-e, -90], [e, -90], [e, c[0][1]]]];
  }
  return p.map((r) => {
    let add = 0;
    const out = r.map((v, i) => {
      if (i) { const d = v[0] - r[i - 1][0]; if (d < -180) add += 360; else if (d > 180) add -= 360; }
      return [v[0] + add, v[1]];
    });
    return Math.min(...out.map((v) => v[0])) < -180.01 ? out.map(([x, y]) => [x + 360, y]) : out;
  });
}
const byCode = new Map(COUNTRIES.map((c) => [c.code, []]));
const none = [];
const box = (r) => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [999, 999, -999, -999]);
for (const f of feats) {
  const code = NAME[f.properties.name];
  if (!code) throw new Error('名前が ない: ' + f.properties.name);
  const polys = !f.geometry ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const raw of polys) {
    const p = unwrap(raw, code);
    if (p[0].length < 4) continue;
    const b = box(p[0]);
    let c = code;
    // 日本の 地図帳に あわせる：北方領土は 日本、クリミアは ウクライナ
    if (c === 'ru' && b[0] > 145 && b[2] < 149 && b[1] > 43.2 && b[3] < 45.7) c = 'jp';
    if (c === 'ru' && b[0] > 32 && b[2] < 37 && b[1] > 44 && b[3] < 46.5) c = 'ua';
    (c === '-' ? none : byCode.get(c)).push(p);
  }
}
// もとの地図に ない 小さな島（ツバル）は まるい 島を おく
const disc = (lon, lat, r) => [Array.from({ length: 13 }, (_, i) => [lon + r * Math.cos(i / 12 * 2 * Math.PI), lat + r * Math.sin(i / 12 * 2 * Math.PI)])];
if (!byCode.get('tv').length) byCode.get('tv').push(disc(179.2, -8.52, 0.12), disc(177.1, -7.2, 0.08), disc(178.7, -7.5, 0.08));

// 大きな国の まわりの ごく小さな島は はぶく（見えないのに 重いだけ なので）。日本だけは ぜんぶ のこす
for (const [c, polys] of byCode) {
  const len = (p) => { const b = box(p[0]); return Math.max(b[2] - b[0], b[3] - b[1]); };
  if (c !== 'jp' && Math.max(...polys.map(len)) > 6) byCode.set(c, polys.filter((p) => len(p) > 0.3));
}

// ---------- 三角形に わける ----------
const MAX = 6;   // 1 辺の 長さ（度）。球に そわせるため 大きな三角形は 分ける
const Q = 160;   // 1 度を いくつに 刻むか（Int16）
const span = (a, b) => Math.max(Math.abs(a[1] - b[1]), Math.abs(a[0] - b[0]) * Math.cos(Math.min(Math.abs(a[1]), Math.abs(b[1])) * Math.PI / 180));

function mesh(polys) {
  const vs = [], ids = new Map(), tri = [], raw = [];   // raw … つぶれた三角形も ふくむ（ふちを さがす用）
  const vid = ([x, y]) => { const q = [Math.round(x * Q), Math.round(y * Q)]; const k = q.join(); if (!ids.has(k)) { ids.set(k, vs.length); vs.push(q); } return ids.get(k); };
  const add = (a, b, c) => {
    const e = [[a, b, c], [b, c, a], [c, a, b]].sort((p, q) => span(q[0], q[1]) - span(p[0], p[1]))[0];
    if (span(e[0], e[1]) > MAX) {
      const m = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
      add(e[0], m, e[2]); add(m, e[1], e[2]); return;
    }
    const t = [vid(a), vid(b), vid(c)];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) return;
    raw.push(...t);
    const [A, B, C] = t.map((i) => vs[i]);
    const s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (s === 0) return;
    tri.push(...(s > 0 ? t : [t[0], t[2], t[1]]));
  };
  for (const p of polys) {
    const flat = [], holes = [];
    p.forEach((ring, i) => { if (i) holes.push(flat.length / 2); ring.slice(0, -1).forEach((q) => flat.push(q[0], q[1])); });
    const t = earcut(flat, holes, 2);
    const at = (i) => [flat[i * 2], flat[i * 2 + 1]];
    for (let i = 0; i < t.length; i += 3) add(at(t[i]), at(t[i + 1]), at(t[i + 2]));
  }
  // ふち（1 つの三角形にしか つかわれていない 辺）
  const cnt = new Map();
  for (let i = 0; i < raw.length; i += 3) for (const [a, b] of [[raw[i], raw[i + 1]], [raw[i + 1], raw[i + 2]], [raw[i + 2], raw[i]]]) {
    if (cnt.has(b + ',' + a)) cnt.delete(b + ',' + a); else cnt.set(a + ',' + b, [a, b]);
  }
  const edge = [];
  for (const [a, b] of cnt.values()) {
    const [A, B] = [vs[a], vs[b]];
    if (Math.abs(A[0]) >= 180 * Q - 2 && Math.abs(B[0]) >= 180 * Q - 2) continue;  // 日付変更線の きれめ
    if (A[1] <= -89.9 * Q && B[1] <= -89.9 * Q) continue;
    edge.push(a, b);
  }
  return { vs, tri, edge };
}

// 国の まんなか（いちばん大きな ポリゴンの、ふちから いちばん遠い点）
function center(polys) {
  const area = (r) => { let s = 0; for (let i = 1; i < r.length; i++) s += (r[i][0] - r[i - 1][0]) * Math.cos(r[i][1] * Math.PI / 180) * (r[i][1] + r[i - 1][1]) / 2; return Math.abs(s); };
  const areaP = (r) => { let s = 0; const k = Math.cos(r[0][1] * Math.PI / 180); for (let i = 1; i < r.length; i++) s += (r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]) * k; return Math.abs(s / 2); };
  void area;
  const p = [...polys].sort((a, b) => areaP(b[0]) - areaP(a[0]))[0];
  const b = box(p[0]);
  const k = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180);
  const inside = (x, y) => { let c = false; for (const r of p) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const dist = (x, y) => { let m = 1e9; for (const r of p) for (let i = 1; i < r.length; i++) { const [ax, ay] = r[i - 1], [bx, by] = r[i]; const dx = (bx - ax) * k, dy = by - ay; const t = Math.max(0, Math.min(1, ((x - ax) * k * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot((x - ax) * k - dx * t, y - ay - dy * t)); } return m; };
  let best = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, -1];
  for (let i = 1; i < 40; i++) for (let j = 1; j < 40; j++) {
    const x = b[0] + (b[2] - b[0]) * i / 40, y = b[1] + (b[3] - b[1]) * j / 40;
    if (!inside(x, y)) continue;
    const d = dist(x, y);
    if (d > best[2]) best = [x, y, d];
  }
  return { at: [+best[0].toFixed(2), +best[1].toFixed(2)], size: +Math.max((b[2] - b[0]) * k, b[3] - b[1]).toFixed(1) };
}
const FIX = { us: { at: [-98.5, 39.5], size: 45 }, aq: { at: [80, -76], size: 40 }, ru: { at: [96, 63], size: 70 }, no: { at: [9, 61.3], size: 13 }, ki: { at: [173, 1.4], size: 3 }, cl: { at: [-71, -33], size: 35 }, fr: { at: [2.5, 46.7], size: 10 }, jp: { at: [138, 36.3], size: 14 } };

const parts = [];
const push = (code, polys) => { const m = mesh(polys); const c = FIX[code] || center(polys); parts.push({ code, ...m, ...c }); };
for (const c of COUNTRIES) { const p = byCode.get(c.code); if (!p.length) throw new Error('形が ない: ' + c.code); push(c.code, p); }
if (none.length) push('-', none);

// ---------- 色わけ（となりの国と ちがう色に）----------
const seen = new Map();
parts.forEach((p, i) => p.vs.forEach((v) => { const k = v.join(); if (!seen.has(k)) seen.set(k, new Set()); seen.get(k).add(i); }));
const near = parts.map(() => new Set());
for (const s of seen.values()) for (const a of s) for (const b of s) if (a !== b) near[a].add(b);
const COLORS = 8;
const color = parts.map(() => -1);
const used = Array(COLORS).fill(0);
for (const i of parts.map((_, k) => k).sort((a, b) => near[b].size - near[a].size)) {
  const bad = new Set([...near[i]].map((k) => color[k]));
  const free = [...Array(COLORS).keys()].filter((c) => !bad.has(c)).sort((a, b) => used[a] - used[b]);
  color[i] = free[0] ?? 0; used[color[i]]++;
}

for (const [i, p] of parts.entries()) if (p.code === 'aq' || p.code === 'gl') color[i] = COLORS;   // こおりの 大地は 白

// ---------- 書き出し ----------
const V = [], T = [], E = [], meta = [];
parts.forEach((p, i) => {
  meta.push([p.code, p.vs.length, p.tri.length, p.edge.length, color[i], ...p.at, p.size]);
  p.vs.forEach((v) => V.push(...v)); T.push(...p.tri); E.push(...p.edge);
});
// さかいめの 線：となりどうしで 同じ線を 2 回 描かないよう 1 本に まとめ、ひとつづきの 列に する（65535 = くぎり）
const L = [];
{
  const id = new Map(), adj = new Map(), key = (i) => V[i * 2] + ',' + V[i * 2 + 1];
  const rep = (i) => { const k = key(i); if (!id.has(k)) id.set(k, i); return id.get(k); };
  let v0 = 0, e0 = 0; const left = new Set();
  for (const p of parts) {
    for (let i = 0; i < p.edge.length; i += 2) {
      const a = rep(p.edge[i] + v0), b = rep(p.edge[i + 1] + v0);
      if (a === b || left.has(b + '_' + a) || left.has(a + '_' + b)) continue;
      left.add(a + '_' + b);
      for (const [m, n] of [[a, b], [b, a]]) { if (!adj.has(m)) adj.set(m, new Set()); adj.get(m).add(n); }
    }
    v0 += p.vs.length; e0 += p.edge.length;
  }
  const walk = (a) => {
    const out = [a];
    for (;;) { const b = adj.get(a)?.values().next().value; if (b === undefined) break; adj.get(a).delete(b); adj.get(b).delete(a); out.push(b); a = b; if (deg.get(a) !== 2) break; }
    if (out.length > 1) L.push(...out, 65535);
  };
  const deg = new Map([...adj].map(([k, s]) => [k, s.size]));
  for (const [k, n] of deg) if (n !== 2) for (let i = 0; i < n; i++) walk(k);
  for (const k of deg.keys()) while (adj.get(k).size) walk(k);
}
if (V.length / 2 > 65000) throw new Error('点が 多すぎる: ' + V.length / 2);
const b64 = (arr) => Buffer.from(arr.buffer).toString('base64');
writeFileSync(join(APP, 'js/data/globe-mesh.js'),
  `// tools/make-globe.mjs が作ったファイル（手で書きかえない）。地図：Natural Earth（パブリックドメイン）\n`
  + `// META: [コード, 点の数, 三角形の番号の数, ふちの番号の数, 色, 経度, 緯度, 大きさ(度)]\n`
  + `export const Q = ${Q};\nexport const META = ${JSON.stringify(meta)};\n`
  + `export const V64 = '${b64(Int16Array.from(V))}';\nexport const T64 = '${b64(Uint16Array.from(T))}';\nexport const E64 = '${b64(Uint16Array.from(E))}';\nexport const L64 = '${b64(Uint16Array.from(L))}';\n`);
console.log(`国・地域 ${parts.length}  点 ${V.length / 2}  三角形 ${T.length / 3}  ふち ${E.length / 2}  線 ${L.length}  色 ${used}`);

// ---------- 国旗 ----------
mkdirSync(join(APP, 'flags'), { recursive: true });
const flagDir = join(dirname(req.resolve('flag-icons/package.json')), 'flags/4x3');
let bytes = 0;
for (const c of COUNTRIES) {
  if (NO_FLAG.has(c.code)) continue;
  const out = await sharp(join(flagDir, c.code + '.svg'), { density: 144 }).resize(400, 300, { fit: 'fill' }).webp({ quality: 88 }).toBuffer();
  bytes += out.length;
  writeFileSync(join(APP, 'flags', c.code + '.webp'), out);
}
console.log(`国旗 ${COUNTRIES.length - NO_FLAG.size} まい ${(bytes / 1024).toFixed(0)} KB`);

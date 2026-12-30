// くるくる まわせる ちきゅうぎ（WebGL・ライブラリなし）
//
//   const g = createGlobe(host, { onPick(code, {lon, lat}) {}, onSea({x, y}) {}, onTouch() {} });
//   g.select('fr')          … その国が ぐいっと とびだす（null で もどす）
//   g.flyTo('fr', { spins })… その国まで まわる（Promise）
//   g.arc('jp', 'fr')       … ひこうきが とんでいく
//   g.hint('fr')            … ひからせる（クイズの ヒント）
//   g.setPins([...])        … こっきの はたを たてる 国
//   g.setLayout({ x, y, r })… 地球の まんなか（0〜1）と 大きさ（みじかい辺に たいする 半径）
//   g.destroy()
//
// 地図の形は data/globe-mesh.js（tools/make-globe.mjs で作る）。
import { h } from './dom.js';
import { Q, META, V64, T64, E64, L64 } from '../data/globe-mesh.js';
import { BY_CODE, FAMOUS, NO_FLAG, flagUrl } from '../data/countries.js';

const RAD = Math.PI / 180;
const D = 4;                    // カメラの きょり（地球の 半径 = 1）
const BASE = 0.012;             // 陸の あつみ
const RAISE = 0.085;            // えらんだ国が とびだす 高さ
const ZMIN = 0.75, ZMAX = 9;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const xyz = (lon, lat) => { const c = Math.cos(lat * RAD); return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)]; };
const PALETTE = ['#ff8fb1', '#ffc24b', '#7ddc6f', '#b48cff', '#ff9a5c', '#4fd6b8', '#f7e463', '#ff7f7f', '#eef8ff'];

// ---------- かるさの 段階 ----------
// 0 = きれい … 4 = いちばん かるい。コマが おそいと 自動で 上がり、つぎに ひらいたときも おぼえている（1 週間）
const CAP = [2, 1.5, 1.15, 0.9, 0.7];
const KEY = 'globe-level';
export const perf = { level: startLevel() };
export const isLite = () => perf.level > 0;
function startLevel() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Date.now() - s.at < 7 * 864e5) return clamp(s.level | 0, 0, CAP.length - 1); } catch {}
  return (navigator.deviceMemory || 8) <= 4 ? 1 : 0;
}
function slower() {
  if (perf.level >= CAP.length - 1) return false;
  perf.level++;
  try { localStorage.setItem(KEY, JSON.stringify({ level: perf.level, at: Date.now() })); } catch {}
  return true;
}

// ---------- 地図データ（1 回だけ ほどく）----------
// 球の上の 位置は ここで 計算しておき、描くときは 回すだけに する。
let geo = null;
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const COLORS = PALETTE.map(rgb);

// 折れ線 → 細い帯。1 つの点が 左右 2 つの 頂点になる（はばは 描くときに きめる）
function ribbon(lines) {
  let n = 0; for (const l of lines) n += l.p.length;
  const buf = new ArrayBuffer(n * 2 * 16), s = new Int16Array(buf), b = new Int8Array(buf), c = new Uint8Array(buf);
  const idx = new Uint16Array(n * 6); let v = 0, k = 0;
  const side = (a, q, n0) => {   // 進む向きの 左（球の 面の上で）
    const d = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
    const o = [n0[1] * d[2] - n0[2] * d[1], n0[2] * d[0] - n0[0] * d[2], n0[0] * d[1] - n0[1] * d[0]], L = Math.hypot(...o) || 1;
    return [o[0] / L, o[1] / L, o[2] / L];
  };
  for (const { p, col, w = 1 } of lines) {
    const loop = p.length > 3 && p[0].every((x, i) => Math.abs(x - p.at(-1)[i]) < 1e-9), e = p.length - 1;
    for (let i = 0; i <= e; i++) {
      const a = i ? p[i - 1] : loop ? p[e - 1] : null, z = i < e ? p[i + 1] : loop ? p[1] : null;
      const m = a && side(a, p[i], p[i]), q = z && side(p[i], z, p[i]);
      let o = m && q ? [m[0] + q[0], m[1] + q[1], m[2] + q[2]] : m || q;
      if (m && q) { const h2 = o[0] ** 2 + o[1] ** 2 + o[2] ** 2, f = h2 < 0.5 ? 1 / Math.sqrt(h2 || 1) : 2 / h2; o = o[0] || o[1] || o[2] ? o.map((x) => x * f) : m; }
      for (const t of [1, -1]) {
        const at = v * 8, B = v * 16;
        for (let j = 0; j < 3; j++) { s[at + j] = Math.round(p[i][j] * 32767); b[B + 8 + j] = Math.round(clamp(o[j] * t * w * 0.6, -1, 1) * 127); }
        c.set(col, B + 12); v++;
      }
      if (i < e) { const x = v - 2; idx.set([x + 1, x + 3, x, x, x + 3, x + 2], k); k += 6; }
    }
  }
  return { data: buf, idx: idx.subarray(0, k) };
}

function loadGeo() {
  if (geo) return geo;
  const bytes = (b64) => { const t = atob(b64), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o.buffer; };
  const V = new Int16Array(bytes(V64)), T = new Uint16Array(bytes(T64)), E = new Uint16Array(bytes(E64)), Ls = new Uint16Array(bytes(L64));
  const nv = V.length / 2, P = new Float32Array(nv * 3);
  const land = new ArrayBuffer(nv * 12), ls = new Int16Array(land), lc = new Uint8Array(land);
  const tris = new Uint16Array(T.length), parts = [];
  let v0 = 0, t0 = 0, e0 = 0;
  META.forEach(([code, nV, nT, nE, col, lon, lat, size], idx) => {
    const b = [1e9, 1e9, -1e9, -1e9], c = [...COLORS[col], 255];
    for (let i = v0; i < v0 + nV; i++) {
      const x = V[i * 2], y = V[i * 2 + 1], p = xyz(x / Q, y / Q);
      for (let j = 0; j < 3; j++) { P[i * 3 + j] = p[j]; ls[i * 6 + j] = Math.round(p[j] * 32767); }
      lc.set(c, i * 12 + 8);
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
    }
    for (let i = 0; i < nT; i++) tris[t0 + i] = T[t0 + i] + v0;
    parts.push({ code, idx, col, lon, lat, size, p: xyz(lon, lat), box: b, v0, t0, nT, e0, nE });
    v0 += nV; t0 += nT; e0 += nE;
  });
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const chains = []; let cur = [];
  for (const i of Ls) if (i === 65535) { chains.push({ p: cur, col: [255, 255, 255, 170] }); cur = []; } else cur.push(at(i));
  // うみの 上の 線：15 度ごとの せん・せきどう・なみ
  const sea = [], arcLine = (f, a, b, st) => { const o = []; for (let x = a; x <= b; x += st) o.push(f(x)); return o; };
  for (let lo = -180; lo < 180; lo += 15) sea.push({ p: arcLine((y) => xyz(lo, y), -85, 85, 5), col: [255, 255, 255, 26] });
  for (let la = -75; la <= 75; la += 15) if (la) sea.push({ p: arcLine((x) => xyz(x, la), -180, 180, 5), col: [255, 255, 255, 26] });
  sea.push({ p: arcLine((x) => xyz(x, 0), -180, 180, 5), col: [255, 219, 102, 150], w: 1.5 });
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) { const la = Math.asin(rnd() * 1.8 - 0.9) / RAD, lo = rnd() * 360 - 180, k = 1 / Math.cos(la * RAD); sea.push({ p: arcLine((x) => xyz(lo + x * k, la + Math.sin(x * 2.1) * 0.55), 0, 6, 0.4), col: [255, 255, 255, 56], w: 1.5 }); }
  geo = { V, E, P, tris, parts, land, border: ribbon(chains), sea: ribbon(sea), by: Object.fromEntries(parts.map((p) => [p.code, p])) };
  // えもじを だす 順番：近くに 先の 国が あれば、もっと 大きくしたときに 出す
  const rank = (p) => { const i = FAMOUS.indexOf(p.code); return i >= 0 ? i : 100 - p.size; };
  const order = parts.filter((p) => BY_CODE[p.code]).sort((a, b) => rank(a) - rank(b));
  order.forEach((p, i) => {
    let near = 9;
    for (let j = 0; j < i; j++) { const o = order[j].p; near = Math.min(near, Math.acos(clamp(p.p[0] * o[0] + p.p[1] * o[1] + p.p[2] * o[2], -1, 1))); }
    p.minZoom = clamp(0.2 / near, i < 12 ? 0 : 0.8, 7.5);
  });
  geo.order = order;
  return geo;
}

export function placeOf(code) { const p = loadGeo().by[code]; return { lon: p.lon, lat: p.lat, size: p.size }; }
export function distanceKm(a, b) {
  const p = loadGeo().by[a].p, q = loadGeo().by[b].p;
  return 6371 * Math.acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1));
}

// ---------- シェーダー ----------
// 計算は できるだけ 頂点で すませ、ドットごとの 計算は「色を ぬるだけ」にする（安い タブレット向け）
const MESH_VS = `
attribute vec3 aP; attribute vec3 aO; attribute vec4 aC;
uniform mat4 uM; uniform float uS, uW; uniform vec4 uTint; uniform vec3 uL, uV; uniform vec2 uFx;
varying lowp vec4 vC;
void main() {
  float z = dot(aP, uV), l = clamp(dot(aP, uL), 0., 1.), r = 1. - clamp(z, 0., 1.);
  vec3 c = mix(aC.rgb, uTint.rgb, uTint.a);
  c *= mix(1., .58 + .5 * l, uFx.x);
  c = mix(c, vec3(.55, .82, 1.), r * r * r * .55 * uFx.x);
  float a = aC.a * mix(1., clamp((z - .22) * 3.6, 0., 1.), uFx.y);
  vC = vec4(c * a, a);
  gl_Position = uM * vec4(aP * uS + aO * uW, 1.);
}`;
const MESH_FS = 'precision mediump float; varying lowp vec4 vC; void main() { gl_FragColor = vC; }';
const SPR_VS = 'attribute vec4 aS; attribute float aA; uniform vec2 uH; varying vec2 vT; varying lowp float vA; void main() { vT = aS.zw; vA = aA; gl_Position = vec4(aS.x / uH.x - 1., 1. - aS.y / uH.y, 0., 1.); }';
const SPR_FS = 'precision mediump float; varying vec2 vT; varying lowp float vA; uniform sampler2D uT; void main() { gl_FragColor = texture2D(uT, vT) * vA; }';
const LIGHT = [-0.4192, 0.4990, 0.7585];

// うみの 玉と ひかり：光の当たりかたは 画面に たいして いつも同じなので、色つきの 円を 1 回だけ 作る
function ballMesh() {
  const N = 72, IN = [0, .15, .3, .42, .54, .64, .73, .81, .88, .93, .97, 1], OUT = [1, 1.02, 1.05, 1.09, 1.14, 1.2, 1.28, 1.38, 1.5, 1.65];
  const rows = [...IN.map((r) => [r, 0]), ...OUT.map((r) => [r, 1])], M = N + 1;
  const buf = new ArrayBuffer(rows.length * M * 12), s = new Int16Array(buf), c = new Uint8Array(buf), idx = [];
  const m3 = (a, b, t) => a.map((x, i) => mix(x, b[i], clamp(t, 0, 1)));
  rows.forEach(([r, out], j) => {
    for (let i = 0; i < M; i++) {
      const a = i / N * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a), v = j * M + i;
      s[v * 6] = x * r / 2 * 32767; s[v * 6 + 1] = y * r / 2 * 32767;
      let col, al = 1;
      if (out) { const e = (q) => Math.exp(-(q - 1) * 9) * .75 + Math.exp(-(q - 1) * 3) * .25; al = Math.max(0, e(r) - e(1.65)) * .95; col = [.5, .86, 1]; } else {
        // 画面の 位置 → 球の 向き（近くから 見ているぶんを こみで）
        const q = r / Math.sqrt(D * D - 1), A = q * q + 1, t = (D - Math.sqrt(Math.max(0, D * D - A * (D * D - 1)))) / A, n = [x * q * t, y * q * t, D - t];
        const l = clamp(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2], 0, 1), nl = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
        const sp = Math.max(0, 2 * nl * n[2] - LIGHT[2]) ** 26 * .32, rim = (1 - clamp(n[2], 0, 1)) ** 2.6 * .7;
        col = m3(m3([.05, .27, .66], [.2, .66, .97], l).map((k) => k + sp), [.6, .88, 1], rim);
      }
      c.set([...col.map((k) => clamp(k, 0, 1) * 255), al * 255], v * 12 + 8);
      if (j && i < N && j !== IN.length) { const p = v - M; idx.push(p, v, v + 1, p, v + 1, p + 1); }
    }
  });
  return { data: buf, idx: new Uint16Array(idx), split: (IN.length - 1) * N * 6 };
}

function program(gl, vs, fs, attrs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n'));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}

const MAXQ = 700;   // 1 コマに 出せる 小さな絵の 数
function buildGL(gl) {
  const g = loadGeo();
  const buf = (data, target = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
  const mesh = (m) => ({ v: buf(m.data), i: buf(m.idx, gl.ELEMENT_ARRAY_BUFFER), n: m.idx.length, split: m.split });
  const qi = new Uint16Array(MAXQ * 6);
  for (let i = 0; i < MAXQ; i++) qi.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
  return {
    mesh: program(gl, MESH_VS, MESH_FS, ['aP', 'aO', 'aC']), spr: program(gl, SPR_VS, SPR_FS, ['aS', 'aA']),
    ball: mesh(ballMesh()), land: mesh({ data: g.land, idx: g.tris }), border: mesh(g.border), sea: mesh(g.sea),
    quads: buf(MAXQ * 80, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), qi: buf(qi, gl.ELEMENT_ARRAY_BUFFER),
    solid: new Map(), buf, atlas: null,
  };
}
// とびだす国の よこの かべと、ふとい ふちどり（えらんだときに その国の分だけ 作る）
function solidMesh(code) {
  const { P, E, by } = loadGeo(), p = by[code], n = p.nE / 2, c = COLORS[p.col];
  const buf = new ArrayBuffer(n * 8 * 28), f = new Float32Array(buf), b = new Uint8Array(buf), wall = new Uint16Array(n * 6), rim = new Uint16Array(n * 6);
  const put = (v, a, o, col) => { f.set(a, v * 7); f.set(o, v * 7 + 3); b.set(col, v * 28 + 24); };
  for (let i = 0; i < n; i++) {
    const A = (E[p.e0 + i * 2] + p.v0) * 3, B = (E[p.e0 + i * 2 + 1] + p.v0) * 3, a = [P[A], P[A + 1], P[A + 2]], q = [P[B], P[B + 1], P[B + 2]], v = i * 8;
    const lo = [...c.map((x) => x * .38), 255], hi = [...c.map((x) => x * .62), 255];
    put(v, a, [0, 0, 0], lo); put(v + 1, q, [0, 0, 0], lo); put(v + 2, q, q, hi); put(v + 3, a, a, hi);
    const d = [q[0] - a[0], q[1] - a[1], q[2] - a[2]], L = Math.hypot(...d) || 1, t = d.map((x) => x / L);
    const s = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]], w = [255, 255, 255, 255];
    put(v + 4, a, s.map((x, j) => x - t[j] * .7), w); put(v + 5, a, s.map((x, j) => -x - t[j] * .7), w); put(v + 6, q, s.map((x, j) => -x + t[j] * .7), w); put(v + 7, q, s.map((x, j) => x + t[j] * .7), w);
    wall.set([0, 1, 2, 0, 2, 3].map((k) => k + v), i * 6); rim.set([4, 5, 6, 4, 6, 7].map((k) => k + v), i * 6);
  }
  const idx = new Uint16Array(n * 12); idx.set(wall); idx.set(rim, n * 6);
  return { data: buf, idx, split: n * 6 };
}

// ---------- えもじ・はた・なまえの 小さな絵（1 まいの 大きな絵に ならべて、いちどに 描く）----------
const scratch = document.createElement('canvas');
let sx2 = null;
const NAME_FONT = '900 15px "Zen Maru Gothic", sans-serif';
const DRAW = {
  e: (e) => ({ w: 52, h: 52, draw(x) { x.font = '36px "Noto Color Emoji", "Segoe UI Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(10,25,70,.6)'; x.shadowBlur = 8; x.shadowOffsetY = 4; x.fillText(e, 26, 28); } }),
  n: (t) => { sx2.font = NAME_FONT; const w = Math.ceil(sx2.measureText(t).width) + 14; return { w, h: 24, draw(x) { x.font = NAME_FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 5; x.strokeStyle = 'rgba(20,35,90,.92)'; x.strokeText(t, w / 2, 12); x.fillStyle = '#fff'; x.fillText(t, w / 2, 12); } }; },
  f: (code, img) => ({ w: 50, h: 58, draw(x) {
    x.shadowColor = 'rgba(10,25,70,.55)'; x.shadowBlur = 5; x.shadowOffsetY = 2;
    x.fillStyle = '#fff'; x.fillRect(6, 3, 3, 52); x.beginPath(); x.arc(7.5, 4, 3.5, 0, 7); x.fillStyle = '#ffd23f'; x.fill();
    x.fillStyle = '#fff'; x.fillRect(9, 5, 38, 29); x.shadowColor = 'transparent'; x.drawImage(img, 10, 6, 36, 27);
  } }),
  dot: (c) => ({ w: 10, h: 10, draw(x) { x.fillStyle = c; x.beginPath(); x.arc(5, 5, 4, 0, 7); x.fill(); } }),
  ring: () => ({ w: 100, h: 60, draw(x) { x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.ellipse(50, 30, 46, 26, 0, 0, 7); x.stroke(); } }),
  plane: () => ({ w: 60, h: 60, draw(x) {
    x.translate(30, 28); x.scale(1.2, 1.2); x.shadowColor = 'rgba(10,25,70,.6)'; x.shadowBlur = 6; x.shadowOffsetY = 4;
    x.fillStyle = '#fff'; x.beginPath();
    x.moveTo(20, 0); x.quadraticCurveTo(18, -4, 10, -4); x.lineTo(5, -4); x.lineTo(-5, -18); x.lineTo(-10, -18); x.lineTo(-5, -4); x.lineTo(-13, -3.5); x.lineTo(-18, -9); x.lineTo(-21, -9); x.lineTo(-18, 0);
    x.lineTo(-21, 9); x.lineTo(-18, 9); x.lineTo(-13, 3.5); x.lineTo(-5, 4); x.lineTo(-10, 18); x.lineTo(-5, 18); x.lineTo(5, 4); x.lineTo(10, 4); x.quadraticCurveTo(18, 4, 20, 0); x.fill();
    x.shadowColor = 'transparent'; x.fillStyle = '#ff6b9a'; x.fillRect(-19, -1.6, 9, 3.2); x.fillStyle = '#3fa7ff'; x.beginPath(); x.arc(13, 0, 2.4, 0, 7); x.fill();
  } }),
};
function makeAtlas(gl, lite) {
  sx2 ??= scratch.getContext('2d', { willReadFrequently: true });
  const W = 2048, H = lite ? 1024 : 2048, k = lite ? 1.1 : 1.5;
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  const map = new Map(); let shelves = [], bottom = 0, spent = 0;
  return {
    tex, late: false,
    frame() { spent = 0; this.late = false; },
    // まだ 描いていない 絵は、1 コマに 少しずつ 作る（まとめて 作ると つっかえるので）
    get(kind, key, img) {
      const id = kind + key; let s = map.get(id);
      if (s) return s;
      if (spent > 4) { this.late = true; return null; }
      const t0 = performance.now(), d = DRAW[kind](key, img), w = Math.ceil(d.w * k), h = Math.ceil(d.h * k);
      let sh = shelves.find((q) => q.h === h && q.x + w + 2 <= W);
      if (!sh) {
        if (bottom + h + 2 > H) { map.clear(); shelves = []; bottom = 0; this.late = true; }   // いっぱい → はじめから ならべなおす
        shelves.push(sh = { y: bottom, h, x: 0 }); bottom += h + 2;
      }
      scratch.width = w; scratch.height = h; sx2.setTransform(k, 0, 0, k, 0, 0); d.draw(sx2);
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, sh.x, sh.y, gl.RGBA, gl.UNSIGNED_BYTE, sx2.getImageData(0, 0, w, h));
      map.set(id, s = { w: d.w, h: d.h, u0: sh.x / W, v0: sh.y / H, u1: (sh.x + w) / W, v1: (sh.y + h) / H });
      sh.x += w + 2; spent += performance.now() - t0;
      return s;
    },
    has: (id) => map.has(id),
  };
}
const flagImgs = new Map();
export function flagImage(code) {
  if (!flagImgs.has(code)) { const i = new Image(); i.src = flagUrl(code); flagImgs.set(code, i); if (flagImgs.size > 12) flagImgs.delete(flagImgs.keys().next().value); }
  return flagImgs.get(code);
}

// よぞら：1 回だけ 描いた 星の絵を うしろに しく
let skyUrl = null;
function sky() {
  if (skyUrl) return skyUrl;
  const c = document.createElement('canvas'); c.width = c.height = 640; const x = c.getContext('2d');
  for (let i = 0; i < 95; i++) {
    const r = Math.random(), s = 0.5 + r * r * 1.6, px = Math.random() * 620 + 10, py = Math.random() * 620 + 10;
    x.globalAlpha = 0.35 + Math.random() * 0.6; x.fillStyle = Math.random() < 0.5 ? '#fff2c0' : '#c4e6ff';
    x.beginPath(); x.arc(px, py, s, 0, 7); x.fill();
    if (s > 1.5) { x.fillRect(px - s * 3, py - 0.4, s * 6, 0.8); x.fillRect(px - 0.4, py - s * 3, 0.8, s * 6); }
  }
  return (skyUrl = c.toDataURL());
}

// ================================================================
export function createGlobe(host, { onPick, onSea, onTouch } = {}) {
  const g = loadGeo();
  const cv = h('canvas', { class: 'globe-gl' });
  const opt = { alpha: true, antialias: perf.level < 3, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' };
  const gl = cv.getContext('webgl2', opt) || cv.getContext('webgl', opt);
  if (!gl) return null;
  host.style.backgroundImage = `url(${sky()})`;
  host.append(cv);
  let R = buildGL(gl);
  let alive = true, lost = false, dirty = true;
  R.atlas = makeAtlas(gl, isLite());
  const wake = () => { dirty = true; };
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => { if (!alive) return; R = buildGL(gl); R.atlas = makeAtlas(gl, isLite()); lost = false; wake(); });

  let W = 1, H = 1;
  const cam = { lon: 138, lat: 22, zoom: 1 };
  const lay = { x: 0.5, y: 0.5, r: 0.42 }, layTo = { ...lay };
  let vlon = 0, vlat = 0, zoomTo = null;
  let fly = null, arc = null;
  let sel = null, prev = null, selT = 0, prevT = 0, hint = null, hintAmt = 0;
  let pins = new Set(), marks = { emoji: true, names: true };
  let idle = 0, spin = true;
  const ripples = [];

  function resize() {
    const r = host.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    const dpr = Math.min(devicePixelRatio || 1, CAP[perf.level]);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    wake();
  }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  const radius = () => Math.min(W, H) * lay.r * cam.zoom;
  const view = () => { const r = radius(); return { r, F: r * Math.sqrt(D * D - 1), cx: W * lay.x, cy: H * lay.y }; };
  let rot = [0, 1, 0, 1];
  const turn = ([x, y, z]) => {
    const X = x * rot[1] - z * rot[0], Z = x * rot[0] + z * rot[1];
    return [X, y * rot[3] - Z * rot[2], y * rot[2] + Z * rot[3]];
  };
  // 球の上の点 → 画面。r は 地面からの 高さこみの 半径
  function project(p, r, v) {
    const q = turn(p), w = D - q[2] * r;
    return { x: v.cx + v.F * q[0] * r / w, y: v.cy - v.F * q[1] * r / w, z: q[2], q };
  }
  function screenToLL(sx, sy) {
    const v = view(), qx = (sx - v.cx) / v.F, qy = (v.cy - sy) / v.F;
    const rr = 1 + BASE, a = qx * qx + qy * qy + 1, s = D * D - a * (D * D - rr * rr);
    if (s <= 0) return null;
    const t = (D - Math.sqrt(s)) / a, n = [qx * t / rr, qy * t / rr, (D - t) / rr];
    const y = n[1] * rot[3] + n[2] * rot[2], z = -n[1] * rot[2] + n[2] * rot[3];
    const X = n[0] * rot[1] + z * rot[0], Z = -n[0] * rot[0] + z * rot[1];
    return { lon: Math.atan2(X, Z) / RAD, lat: Math.asin(clamp(y, -1, 1)) / RAD };
  }
  function countryAt(ll) {
    if (!ll) return null;
    const y = ll.lat * Q, { V, tris } = g;
    for (const p of g.parts) {
      let x = ll.lon * Q;
      if (x < p.box[0] && x + 360 * Q <= p.box[2]) x += 360 * Q;   // 日付変更線の むこう
      if (x < p.box[0] || x > p.box[2] || y < p.box[1] || y > p.box[3]) continue;
      for (let i = p.t0; i < p.t0 + p.nT; i += 3) {
        const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2;
        const s1 = (V[b] - V[a]) * (y - V[a + 1]) - (V[b + 1] - V[a + 1]) * (x - V[a]);
        const s2 = (V[c] - V[b]) * (y - V[b + 1]) - (V[c + 1] - V[b + 1]) * (x - V[b]);
        const s3 = (V[a] - V[c]) * (y - V[c + 1]) - (V[a + 1] - V[c + 1]) * (x - V[c]);
        if (s1 >= 0 && s2 >= 0 && s3 >= 0) return p.code === '-' ? null : p.code;
      }
    }
    return null;
  }
  // 指は 太いので：えもじ → 小さな国 → さわった国 → すぐ近くの国 の順に さがす
  function pick(sx, sy) {
    const v = view();
    let best = null, bd = 25;
    for (const s of shown) { const d = Math.hypot(s.x - sx, s.y - sy); if (d < bd) { bd = d; best = s.code; } }
    if (best) return best;
    const direct = countryAt(screenToLL(sx, sy));
    bd = 20;
    for (const p of g.order) {
      if (p.size * RAD * v.r > 24 || p.code === direct) continue;
      const s = project(p.p, 1 + BASE, v);
      if (s.z < 0.3) continue;
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < bd) { bd = d; best = p.code; }
    }
    if (best && (!direct || bd < 13)) return best;
    if (direct) return direct;
    for (const r of [9, 18]) for (let i = 0; i < 12; i++) {
      const c = countryAt(screenToLL(sx + r * Math.cos(i * Math.PI / 6), sy + r * Math.sin(i * Math.PI / 6)));
      if (c) return c;
    }
    return null;
  }

  // ---------- ゆび ----------
  const pt = new Map();
  let moved = 0, downAt = 0, pinch = 0, lastMove = 0;
  let rect = null;
  const here = (e) => [e.clientX - rect.left, e.clientY - rect.top];
  const down = (e) => {
    cv.setPointerCapture?.(e.pointerId); rect = cv.getBoundingClientRect(); wake();
    pt.set(e.pointerId, here(e));
    if (pt.size === 1) { moved = 0; downAt = performance.now(); } else moved = 99;
    if (pt.size === 2) { const [a, b] = [...pt.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
    vlon = vlat = 0; zoomTo = null; idle = 0;
    if (fly) { fly.done(); fly = null; }
  };
  const move = (e) => {
    const o = pt.get(e.pointerId);
    if (!o) return;
    const n = here(e), k = 1 / pt.size;
    const dx = (n[0] - o[0]) * k, dy = (n[1] - o[1]) * k;
    pt.set(e.pointerId, n);
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 9) {
      const s = 1 / (radius() * RAD) * 0.85, now = performance.now();
      const dt = clamp((now - lastMove) / 1000, 0.004, 0.1); lastMove = now;
      const dl = -dx * s / Math.max(0.45, Math.cos(cam.lat * RAD)), da = dy * s;
      cam.lon += dl; cam.lat = clamp(cam.lat + da, -80, 80);
      vlon = mix(vlon, dl / dt, 0.35); vlat = mix(vlat, da / dt, 0.35);
    }
    if (pt.size === 2) {
      const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) cam.zoom = clamp(cam.zoom * d / pinch, ZMIN, ZMAX);
      pinch = d;
    }
    idle = 0; wake();
  };
  const up = (e) => {
    wake();
    if (!pt.delete(e.pointerId)) return;
    if (pt.size) { moved = 99; return; }
    if (performance.now() - lastMove > 80) vlon = vlat = 0;
    if (moved <= 9 && performance.now() - downAt < 700 && e.type === 'pointerup') {
      vlon = vlat = 0;
      const [sx, sy] = here(e), ll = screenToLL(sx, sy);
      const code = pick(sx, sy);
      if (code) onPick?.(code, ll || placeOf(code));
      else if (ll) { ripples.push({ p: xyz(ll.lon, ll.lat), t: 0, e: ['🐳', '🐟', '🐬', '🐙', '🦈', '🐠'][Math.floor(Math.random() * 6)] }); onSea?.({ x: sx, y: sy }); }
    }
    onTouch?.();
  };
  const wheel = (e) => { e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(-e.deltaY * 0.0012), ZMIN, ZMAX); zoomTo = null; idle = 0; wake(); };
  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', wheel, { passive: false });

  // ---------- 1 コマ ----------
  let shown = [];
  let last = performance.now(), raf = 0, time = 0, skip = false;
  let runs = 0, sum = 0;   // つづけて 描いた コマの 数と 時間
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    const drift = spin && !sel && !hint && !fly && !pt.size && idle > 2.5 && Math.abs(vlon) < 1 && Math.abs(vlat) < 1 && !zoomTo;
    // ひとりでに ゆっくり まわるときは 2 コマに 1 回で じゅうぶん
    if (drift && !dirty && !arc && !ripples.length && (skip = !skip)) return;
    last = now;
    const dt = Math.min(raw, 0.12);   // おそい きかいでも スローモーションに ならないように
    idle += dt;
    const sliding = ['x', 'y', 'r'].some((k) => Math.abs(lay[k] - layTo[k]) > 0.0005);
    const gliding = Math.abs(vlon) > 0.05 || Math.abs(vlat) > 0.05;
    const popping = (sel && selT < 1) || prevT > 0 || hint || hintAmt > 0;
    // なにも 動いていなければ 描かない（ここが いちばん きく）
    if (!(dirty || drift || sliding || gliding || popping || fly || zoomTo || arc || ripples.length)) { runs = sum = 0; return; }
    dirty = false; time += dt;
    if (!drift && raw < 0.6) {
      runs++; sum += raw;
      if (runs >= 24) { if (sum / runs > 0.036 && slower()) resize(); runs = sum = 0; }
    }

    for (const k of ['x', 'y', 'r']) lay[k] = sliding ? mix(lay[k], layTo[k], 1 - Math.exp(-dt * 7)) : layTo[k];
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / fly.dur);
      const e = fly.spins ? easeOut(fly.t) : ease(fly.t);
      cam.lon = mix(fly.a.lon, fly.b.lon, e); cam.lat = mix(fly.a.lat, fly.b.lat, e);
      const dip = Math.sin(Math.PI * fly.t) * fly.dip;
      cam.zoom = Math.exp(mix(Math.log(fly.a.zoom), Math.log(fly.b.zoom), e) - dip);
      if (fly.t >= 1) { const f = fly; fly = null; idle = 0; f.done(); }
    } else if (!pt.size) {
      const f = Math.exp(-dt * 1.7);
      cam.lon += vlon * dt; cam.lat = clamp(cam.lat + vlat * dt, -80, 80); vlon *= f; vlat *= f;
      if (!gliding) vlon = vlat = 0;
      if (zoomTo) { cam.zoom = mix(cam.zoom, zoomTo, 1 - Math.exp(-dt * 8)); if (Math.abs(cam.zoom / zoomTo - 1) < 0.004) { cam.zoom = zoomTo; zoomTo = null; } }
      if (drift) cam.lon += dt * 5 * Math.min(1, (idle - 2.5) / 2);
    }
    selT = Math.min(1, selT + dt / 0.55); prevT = Math.max(0, prevT - dt / 0.3);
    hintAmt = hint ? 0.55 + 0.45 * Math.sin(time * 6) : Math.max(0, hintAmt - dt * 3);
    rot = [Math.sin(cam.lon * RAD), Math.cos(cam.lon * RAD), Math.sin(cam.lat * RAD), Math.cos(cam.lat * RAD)];
    if (lost) return;
    draw();
    sprites(dt);
    if (R.atlas.late) wake();
  }
  // とびだす ときは ちょっと いきすぎて もどる
  const pop = (t) => (t >= 1 ? 1 : 1 - Math.cos(t * 9) * Math.exp(-t * 5) * (1 - t));

  const M = new Float32Array(16), NONE = [0, 0, 0, 0];
  // m … 形、layout … 'land'（位置＋色）'line'（＋はばの向き）'solid'（小数で くわしく）
  function bind(m, layout) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
    if (layout === 'solid') {
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 28, 24);
    } else if (layout === 'line') {
      gl.vertexAttribPointer(0, 3, gl.SHORT, true, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 8); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 12);
    } else {
      gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0); gl.disableVertexAttribArray(1); gl.vertexAttrib3f(1, 0, 0, 0); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 12, 8);
    }
  }
  function solidOf(code) {
    let m = R.solid.get(code);
    if (!m) {
      const d = solidMesh(code);
      R.solid.set(code, m = { v: R.buf(d.data), i: R.buf(d.idx, gl.ELEMENT_ARRAY_BUFFER), n: d.idx.length, split: d.split });
      if (R.solid.size > 6) { const [k, o] = R.solid.entries().next().value; gl.deleteBuffer(o.v); gl.deleteBuffer(o.i); R.solid.delete(k); }
    }
    return m;
  }
  function draw() {
    const v = view(), { p, u } = R.mesh, hw = W / 2, hh = H / 2, ox = v.cx - hw, oy = hh - v.cy;
    const [s0, c0, s1, c1] = rot, X = [c0, 0, -s0], Y = [-s0 * s1, c1, -c0 * s1], Z = [s0 * c1, s1, c0 * c1];
    const set = (scale, w, fx, fade, tint = NONE) => { gl.uniform1f(u.uS, scale); gl.uniform1f(u.uW, w); gl.uniform2f(u.uFx, fx, fade); gl.uniform4fv(u.uTint, tint); };
    const tri = (n, from = 0) => gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, from * 2);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(p); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(2);
    gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // うみと ひかり（回さない）
    M.fill(0); M[0] = v.r / hw; M[5] = v.r / hh; M[12] = ox / hw; M[13] = oy / hh; M[15] = 1;
    gl.uniformMatrix4fv(u.uM, false, M); gl.uniform3f(u.uV, 0, 0, 1); gl.uniform3f(u.uL, 0, 0, 1);
    set(2, 0, 0, 0); bind(R.ball, 'land'); tri(R.ball.n);
    // ここから 地図の 向きに 回す
    for (let j = 0; j < 3; j++) { M[j * 4] = (v.F * X[j] - ox * Z[j]) / hw; M[j * 4 + 1] = (v.F * Y[j] - oy * Z[j]) / hh; M[j * 4 + 2] = 0; M[j * 4 + 3] = -Z[j]; }
    M[12] = ox * D / hw; M[13] = oy * D / hh; M[14] = 0; M[15] = D;
    gl.uniformMatrix4fv(u.uM, false, M); gl.uniform3fv(u.uV, Z);
    gl.uniform3fv(u.uL, [0, 1, 2].map((j) => X[j] * LIGHT[0] + Y[j] * LIGHT[1] + Z[j] * LIGHT[2]));
    const line = Math.max(clamp(1.1 + cam.zoom * 0.25, 1.2, 2.4), 1.2 * W / cv.width) / 2 / 0.6 / v.r;
    gl.enable(gl.BLEND); set(1, line, 0, 1); bind(R.sea, 'line'); tri(R.sea.n);
    gl.disable(gl.BLEND); set(1 + BASE, 0, 1, 0); bind(R.land, 'land'); tri(R.land.n);
    gl.enable(gl.BLEND); set(1 + BASE, line, 0, 1); bind(R.border, 'line'); tri(R.border.n);
    // とびだす国：あな → かべ → 上の面 → ふちどり
    const up = [];
    if (prev && prevT > 0 && prev !== sel) up.push([prev, prevT * prevT * RAISE, prevT * prevT]);
    if (hintAmt > 0 && hintLast && hintLast !== sel) up.push([hintLast, hintAmt * 0.035, hintAmt]);
    if (sel) { const k = pop(selT); up.push([sel, k * RAISE, clamp(k, 0, 1)]); }
    for (const [code, lift, on] of up) {
      const q = g.by[code], m = solidOf(code);
      bind(R.land, 'land'); set(1 + BASE, 0, 0, 0, [0.02, 0.1, 0.3, 1]); tri(q.nT, q.t0);
      gl.disable(gl.CULL_FACE); bind(m, 'solid'); set(1, BASE + lift, 0, 1); tri(m.split); gl.enable(gl.CULL_FACE);
      bind(R.land, 'land'); set(1 + BASE + lift, 0, 1, 0, [1, 0.97, 0.72, on * 0.38]); tri(q.nT, q.t0);
      bind(m, 'solid'); set(1 + BASE + lift, (0.75 + on * 0.55) / v.r, 0, 1); tri(m.n - m.split, m.split);
    }
  }

  // ---------- 小さな絵を まとめて 描く ----------
  const Qd = new Float32Array(MAXQ * 20); let nq = 0;
  function stamp(s, x, y, k, alpha = 1, ay = 0.5, ax = 0.5, turnBy = 0, ky = k) {
    if (!s || nq >= MAXQ || alpha <= 0) return;
    const x0 = -s.w * k * ax, y0 = -s.h * ky * ay, x1 = x0 + s.w * k, y1 = y0 + s.h * ky, c = Math.cos(turnBy), n = Math.sin(turnBy);
    let o = nq++ * 20;
    for (const [px, py, tu, tv] of [[x0, y0, s.u0, s.v0], [x0, y1, s.u0, s.v1], [x1, y1, s.u1, s.v1], [x1, y0, s.u1, s.v0]]) {
      Qd[o++] = x + px * c - py * n; Qd[o++] = y + px * n + py * c; Qd[o++] = tu; Qd[o++] = tv; Qd[o++] = alpha;
    }
  }
  const loading = new Set();
  function flagSprite(code) {
    if (R.atlas.has('f' + code)) return R.atlas.get('f', code);
    if (loading.has(code)) return ready.has(code) ? R.atlas.get('f', code, ready.get(code)) : null;
    // 見えるように なった 旗だけ、うらで 読みこんで 小さく する
    loading.add(code);
    const i = new Image(); i.src = flagUrl(code);
    i.decode().then(() => { ready.set(code, i); wake(); }).catch(() => {});
    return null;
  }
  const ready = new Map();
  // 地球の むこうがわに かくれているか（r は 半径）
  function hidden(q, r) {
    const p = [q[0] * r, q[1] * r, q[2] * r], d = [-p[0], -p[1], D - p[2]], L = Math.hypot(...d);
    const b = (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / L;
    return b < 0 && r * r - b * b < 1;
  }
  function sprites(dt) {
    const v = view(), grow = clamp(v.r / 330, 0.72, 1.25), A = R.atlas;
    A.frame(); nq = 0;
    shown = [];
    if (marks.emoji) {
      for (const p of g.order) {
        const on = p.code === sel;
        const a = on ? 1 : clamp((cam.zoom - p.minZoom) / (p.minZoom * 0.12 + 0.02) + 0.01, 0, 1);
        if (a <= 0.02 || (sel && !on && !pins.has(p.code) && cam.zoom < p.minZoom * 1.1)) continue;
        const s = project(p.p, 1 + BASE + (on ? pop(selT) * RAISE : 0), v);
        const edge = clamp((s.z - 0.33) / 0.18, 0, 1);
        if (!edge || s.x < -40 || s.y < -40 || s.x > W + 40 || s.y > H + 40) continue;
        const flag = (pins.has(p.code) || on) && marks.pins !== false && !NO_FLAG.has(p.code) ? flagSprite(p.code) : null;
        const k = grow * (on ? 1.35 : 0.85) * (0.7 + 0.3 * edge);
        if (flag) { stamp(flag, s.x, s.y, k * 0.86, a * edge, 0.95, 0.15); ready.delete(p.code); loading.delete(p.code); }
        else stamp(A.get('e', BY_CODE[p.code].emoji[0]), s.x, s.y - (on ? 8 : 0), k * 0.9, a * edge);
        if (marks.names && !on && cam.zoom > 1.35 && cam.zoom > p.minZoom * 1.15) stamp(A.get('n', BY_CODE[p.code].name), s.x, s.y + 22 * grow, clamp(grow, 0.85, 1.05), a * edge);
        if (a > 0.6 && edge > 0.5) shown.push({ code: p.code, x: s.x + (flag ? 10 : 0), y: s.y - (flag ? 18 * k : 0) });
      }
    }
    if (arc) {
      arc.t += dt / arc.dur;
      const t = Math.min(1, ease(Math.min(1, arc.t))), al = clamp((arc.keep - (arc.t - 1) * arc.dur) / 0.5, 0, 1);
      const at = (k) => {
        const q0 = Math.sin((1 - k) * arc.w) / Math.sin(arc.w), q1 = Math.sin(k * arc.w) / Math.sin(arc.w);
        const p = arc.a.map((c, i) => c * q0 + arc.b[i] * q1), r = 1 + BASE + Math.sin(Math.PI * k) * arc.high + 0.02;
        const s = project(p, r, v); s.hide = hidden(s.q, r); return s;
      };
      const N = 44, dots = [A.get('dot', '#ffe27a'), A.get('dot', '#ffffff')];
      for (let i = 0; i < N * t; i++) { const s = at(i / N); if (!s.hide) stamp(dots[i % 2], s.x, s.y, 0.68 * grow, al * 0.95); }
      const s = at(t), e = at(Math.min(1, t + 0.02)), b = at(Math.max(0, t - 0.02));
      if (!s.hide && arc.t < 1.15) stamp(A.get('plane', ''), s.x, s.y, 1.05 * grow, 1, 28 / 60, 0.5, Math.atan2(e.y - b.y, e.x - b.x));
      if (al <= 0) { arc = null; wake(); }
    }
    for (const r of ripples) {
      r.t += dt / 1.1;
      const s = project(r.p, 1, v); if (s.z < 0.25) continue;
      for (const o of [0, 0.25]) { const k = clamp(r.t - o, 0, 1); if (k) stamp(A.get('ring', ''), s.x, s.y, k, (1 - k) * 0.8); }
      stamp(A.get('e', r.e), s.x, s.y - Math.sin(Math.PI * clamp(r.t, 0, 1)) * 46, 1, clamp(4 * (1 - r.t), 0, 1));
    }
    if (ripples.length && ripples[0].t >= 1) { ripples.shift(); wake(); }
    if (!nq) return;
    const { p, u } = R.spr;
    gl.useProgram(p); gl.uniform2f(u.uH, W / 2, H / 2); gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, R.quads); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Qd.subarray(0, nq * 20));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, R.qi);
    gl.enableVertexAttribArray(1); gl.disableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    gl.drawElements(gl.TRIANGLES, nq * 6, gl.UNSIGNED_SHORT, 0);
  }
  let hintLast = null;
  raf = requestAnimationFrame(frame);

  // 国が ちょうどよく 見える 大きさ（小さな国ほど 近づく）
  const zoomFor = (size) => clamp(21 / Math.max(size, 3.4), 1, 5);

  return {
    cam,
    select(code) {
      if (code === sel) return;
      if (sel) { prev = sel; prevT = 1; }
      sel = code; selT = 0; wake();
    },
    flyTo(code, { spins = 0, dur, at = null, zoom } = {}) {
      const p = g.by[code], big = p.size > 12 && at;
      const z = zoom || zoomFor(p.size);   // すこし 南から 見て、とびだした あつみを 見せる
      const to = { lon: big ? at.lon : p.lon, lat: clamp((big ? at.lat : p.lat) - Math.min(9, 13 / z), -72, 72), zoom: z };
      let d = ((to.lon - cam.lon + 540) % 360 + 360) % 360 - 180;
      d += 360 * spins;
      fly?.done(); vlon = vlat = 0; zoomTo = null;
      const far = Math.hypot(d, to.lat - cam.lat);
      return new Promise((res) => {
        fly = { t: 0, a: { ...cam }, b: { ...to, lon: cam.lon + d }, spins, dur: dur || (spins ? 3.4 : clamp(0.7 + far / 110, 0.8, 1.9)), dip: spins ? 0 : clamp(far / 260, 0, 0.45), done: res };
      });
    },
    home() { zoomTo = 1; idle = 0; },
    zoomBy(k) { zoomTo = clamp((zoomTo || cam.zoom) * k, ZMIN, ZMAX); idle = 0; },
    arc(a, b, dur = 1.9) {
      const p = g.by[a].p, q = g.by[b].p, w = Math.acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -0.9995, 1));
      arc = w < 0.03 ? null : { a: p, b: q, w, high: clamp(w * 0.16, 0.03, 0.38), t: 0, dur, keep: 2.2 };
    },
    hint(code) { if (hint) hintLast = hint; hint = code; if (code) hintLast = code; wake(); },
    setPins(list) { pins = new Set(list); wake(); },
    setMarks(m) { Object.assign(marks, m); wake(); },
    setLayout(l, now = false) { Object.assign(layTo, l); if (now) Object.assign(lay, l); wake(); },
    look(lon, lat, zoom = 1) { fly?.done(); fly = null; Object.assign(cam, { lon, lat, zoom }); wake(); },
    pickAt: pick, wake,
    screenOf(code) { return project(g.by[code].p, 1 + BASE, view()); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); fly?.done();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      cv.remove();
    },
  };
}

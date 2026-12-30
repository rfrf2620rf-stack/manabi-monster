// くるくる まわせる ちきゅうぎ（WebGL2・ライブラリなし）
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
import { Q, META, V64, T64, E64 } from '../data/globe-mesh.js';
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

// ---------- 地図データ（1 回だけ ほどく）----------
let geo = null;
function loadGeo() {
  if (geo) return geo;
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
  const V = new Int16Array(bytes(V64)), T = new Uint16Array(bytes(T64)), E = new Uint16Array(bytes(E64));
  const nv = V.length / 2;
  const verts = new Int16Array(nv * 4);
  const tris = new Uint32Array(T.length);
  const edges = new Int16Array((E.length / 2) * 6);
  const parts = [];
  let v0 = 0, t0 = 0, e0 = 0;
  META.forEach(([code, nV, nT, nE, col, lon, lat, size], idx) => {
    const b = [1e9, 1e9, -1e9, -1e9];
    for (let i = v0; i < v0 + nV; i++) {
      const x = V[i * 2], y = V[i * 2 + 1];
      verts.set([x, y, idx, col], i * 4);
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
    }
    for (let i = 0; i < nT; i++) tris[t0 + i] = T[t0 + i] + v0;
    for (let i = 0; i < nE; i += 2) {
      const p = E[e0 + i] + v0, q = E[e0 + i + 1] + v0;
      edges.set([V[p * 2], V[p * 2 + 1], V[q * 2], V[q * 2 + 1], idx, col], ((e0 + i) / 2) * 6);
    }
    // 国ぜんたいを つつむ 円（見えない国を 描かずに すませるため）
    let far = 1; const cp = xyz(lon, lat);
    for (let i = v0; i < v0 + nV; i += 2) { const q = xyz(V[i * 2] / Q, V[i * 2 + 1] / Q); far = Math.min(far, cp[0] * q[0] + cp[1] * q[1] + cp[2] * q[2]); }
    parts.push({ reach: Math.acos(clamp(far, -1, 1)) + 0.03, code, idx, col, lon, lat, size, p: xyz(lon, lat), box: b, t0, nT, e0: e0 / 2, nE: nE / 2 });
    v0 += nV; t0 += nT; e0 += nE;
  });
  geo = { verts, tris, edges, parts, by: Object.fromEntries(parts.map((p) => [p.code, p])) };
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
const COMMON = `#version 300 es
precision highp float;
uniform vec4 uRot;      // sin/cos 経度, sin/cos 緯度
uniform vec4 uView;     // F, 中心x, 中心y（画面の まんなかから）, 時間
uniform vec2 uHalf;     // 画面の 半分（px）
const float D = ${D.toFixed(1)};
const float N = D - 1.5, FR = D + 1.5;
vec3 turn(vec3 p) {
  p = vec3(p.x * uRot.y - p.z * uRot.x, p.y, p.x * uRot.x + p.z * uRot.y);
  return vec3(p.x, p.y * uRot.w - p.z * uRot.z, p.y * uRot.z + p.z * uRot.w);
}
vec3 ball(vec2 ll) { ll *= ${(RAD / Q).toExponential(8)}; float c = cos(ll.y); return vec3(c * sin(ll.x), sin(ll.y), c * cos(ll.x)); }
vec4 toClip(vec3 p) {
  float w = D - p.z;
  return vec4((uView.x * p.xy + uView.yz * w) / uHalf, w * (FR + N) / (FR - N) - 2. * FR * N / (FR - N), w);
}
`;
const LIFT = `
uniform vec4 uLift;     // えらんだ国 番号, 高さ, まえの国 番号, 高さ
uniform vec2 uHint;     // ヒントの国 番号, つよさ
float lift(float i) {
  return ${BASE} + (i == uLift.x ? uLift.y : 0.) + (i == uLift.z ? uLift.w : 0.) + (i == uHint.x ? uHint.y * .035 : 0.);
}
`;
const SHADERS = {
  land: [COMMON + LIFT + `
in vec4 aV; uniform vec3 uPal[9]; uniform float uFlat; out vec3 vCol; out vec3 vN;
void main() {
  vec3 n = turn(ball(aV.xy)); vN = n;
  vec3 c = uPal[int(aV.w)];
  float on = (aV.z == uLift.x ? uLift.y / ${RAISE} : 0.) + (aV.z == uHint.x ? uHint.y : 0.);
  vCol = mix(c, vec3(1., .97, .72), on * .38);
  gl_Position = toClip(n * (1. + (uFlat > 0. ? uFlat : lift(aV.z))));
}`, `#version 300 es
precision highp float; in vec3 vCol; in vec3 vN; uniform float uFlat; out vec4 o;
void main() {
  if (uFlat > 0.) { o = vec4(.02, .1, .3, 1.); return; }
  vec3 n = normalize(vN);
  float l = clamp(dot(n, normalize(vec3(-.42, .5, .76))), 0., 1.);
  vec3 c = vCol * (.58 + .5 * l);
  float rim = pow(1. - clamp(n.z, 0., 1.), 3.);
  o = vec4(mix(c, vec3(.55, .82, 1.), rim * .55), 1.);
}`],
  wall: [COMMON + LIFT + `
in vec2 aA; in vec2 aB; in vec2 aI; in vec2 aC; uniform vec3 uPal[9]; out vec3 vCol;
void main() {
  vec3 n = turn(ball(aC.x > .5 ? aB : aA));
  vCol = uPal[int(aI.y)] * mix(.38, .62, aC.y);
  gl_Position = toClip(n * (1. + lift(aI.x) * aC.y));
}`, `#version 300 es
precision highp float; in vec3 vCol; out vec4 o; void main() { o = vec4(vCol, 1.); }`],
  line: [COMMON + LIFT + `
in vec2 aA; in vec2 aB; in vec2 aI; in vec2 aC; uniform float uW; out float vA;
void main() {
  vec3 a = turn(ball(aA)), b = turn(ball(aB));
  if (a.z < .2) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k = 1.0008 + lift(aI.x); float on = aI.x == uLift.x ? uLift.y / ${RAISE} : 0.;
  vec4 A = toClip(a * k), B = toClip(b * k);
  vec2 d = (B.xy / B.w - A.xy / A.w) * uHalf; float len = length(d);
  d = len > .0001 ? d / len : vec2(1., 0.);
  float w = uW * (1. + on * 1.6);
  vec4 p = aC.x > .5 ? B : A;
  p.xy += (vec2(-d.y, d.x) * (aC.y - .5) + d * (aC.x - .5) * .8) * w / uHalf * p.w;
  vA = mix(.62, 1., on) * smoothstep(.22, .5, a.z);
  gl_Position = p;
}`, `#version 300 es
precision highp float; in float vA; out vec4 o; void main() { o = vec4(vA); }`],
  sea: [`#version 300 es
in vec2 aC; void main() { gl_Position = vec4(aC * 2. - 1., 0., 1.); }`, COMMON + `
uniform vec2 uC;        // 中心（gl_FragCoord）
out vec4 o;
void main() {
  vec2 q = (gl_FragCoord.xy - uC) / uView.x;
  float a = dot(q, q) + 1., s = D * D - a * (D * D - 1.);
  float R = uView.x / sqrt(D * D - 1.), r = length(gl_FragCoord.xy - uC) / R;
  float edge = clamp((1. - r) * R + .5, 0., 1.);
  float g = exp(-max(r - 1., 0.) * 9.) * .75 + exp(-max(r - 1., 0.) * 3.) * .25;
  vec4 glow = vec4(vec3(.42, .78, 1.) * g, g * .75);
  gl_FragDepth = 1.;
  if (s <= 0.) { o = glow; return; }
  float t = (D - sqrt(s)) / a;
  vec3 n = vec3(q * t, D - t);
  // 地図の 向きに もどす
  vec3 p = vec3(n.x, n.y * uRot.w + n.z * uRot.z, -n.y * uRot.z + n.z * uRot.w);
  p = vec3(p.x * uRot.y + p.z * uRot.x, p.y, -p.x * uRot.x + p.z * uRot.y);
  float l = clamp(dot(n, normalize(vec3(-.42, .5, .76))), 0., 1.);
  vec3 c = mix(vec3(.05, .27, .66), vec3(.2, .66, .97), l);
  // なみの もよう
  float w = sin(p.x * 23. + uView.w * .5 + sin(p.y * 17.) * 1.4) * sin(p.z * 21. - uView.w * .35 + sin(p.x * 13. + p.y * 19.)) ;
  c += smoothstep(.72, .95, w) * .07;
  // 15 度ごとの せん・せきどう
  vec2 ll = vec2(atan(p.x, p.z), asin(clamp(p.y, -1., 1.))) * 57.29578;
  vec2 cell = abs(fract(ll / 15. + .5) - .5) * 15.; cell.x *= cos(ll.y / 57.29578);
  float px = 57.29578 / R;
  float grid = 1. - smoothstep(px * .5, px * 1.6, min(cell.x, cell.y));
  c += grid * .07;
  c = mix(c, vec3(1., .86, .4), (1. - smoothstep(px * 1., px * 2.2, abs(ll.y))) * .55);
  float spec = pow(max(dot(reflect(-normalize(vec3(-.42, .5, .76)), n), vec3(0., 0., 1.)), 0.), 26.);
  c += spec * .32;
  float rim = pow(1. - clamp(n.z, 0., 1.), 2.6);
  c = mix(c, vec3(.6, .88, 1.), rim * .7);
  gl_FragDepth = ((FR + N) / (FR - N) - 2. * FR * N / ((FR - N) * t)) * .5 + .5;
  o = mix(glow, vec4(c, 1.), edge);
}`],
  star: [`#version 300 es
in vec4 aS; uniform vec4 uRot; uniform vec2 uHalf; uniform float uT; uniform float uDpr; out float vA; out float vH;
void main() {
  vec3 p = vec3(aS.x * uRot.y - aS.z * uRot.x, aS.y, aS.x * uRot.x + aS.z * uRot.y);
  p = vec3(p.x, p.y * uRot.w - p.z * uRot.z, p.y * uRot.z + p.z * uRot.w);
  gl_Position = p.z > -.1 ? vec4(2., 2., 2., 1.) : vec4(p.xy / -p.z * max(uHalf.x, uHalf.y) / uHalf, .9999, 1.);
  float k = fract(aS.w * 7.13);
  gl_PointSize = (3. + k * k * 13.) * uDpr; vH = fract(aS.w * 3.7);
  vA = .35 + .65 * abs(sin(uT * (.4 + k) + aS.w * 40.));
}`, `#version 300 es
precision highp float; in float vA; in float vH; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.; float r = length(q);
  float a = (smoothstep(.45, 0., r) + .5 * smoothstep(1., 0., r) * smoothstep(.16, 0., min(abs(q.x), abs(q.y)))) * vA;
  o = vec4(mix(vec3(1., .95, .75), vec3(.75, .9, 1.), vH) * a, a * .6);
}`],
};

function buildGL(gl) {
  const { verts, tris, edges } = loadGeo();
  const prog = {};
  for (const [name, [vs, fs]] of Object.entries(SHADERS)) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n');
      throw new Error(`${name}: ${gl.getProgramInfoLog(p)}\n${logs}`);
    }
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name;
      u[n.replace('[0]', '')] = gl.getUniformLocation(p, n);
    }
    prog[name] = { p, u, a: (n) => gl.getAttribLocation(p, n) };
  }
  const buf = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };

  const land = gl.createVertexArray(); gl.bindVertexArray(land);
  buf(verts); const aV = prog.land.a('aV'); gl.enableVertexAttribArray(aV); gl.vertexAttribPointer(aV, 4, gl.SHORT, false, 0, 0);
  buf(tris, gl.ELEMENT_ARRAY_BUFFER);

  const quad = buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  const edgeBuf = buf(edges);
  // ふちは 国ごとに 一部だけ 描けるよう、描く前に 開始位置を かえる
  const edgeVao = (pr) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); const c = pr.a('aC'); gl.enableVertexAttribArray(c); gl.vertexAttribPointer(c, 2, gl.FLOAT, false, 0, 0);
    const at = ['aA', 'aB', 'aI'].map((n) => pr.a(n));
    at.forEach((l) => { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); });
    const from = (k) => { gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, edgeBuf); at.forEach((l, i) => gl.vertexAttribPointer(l, 2, gl.SHORT, false, 12, k * 12 + i * 4)); };
    from(0);
    return from;
  };
  const wallFrom = edgeVao(prog.wall), lineFrom = edgeVao(prog.line);

  const sea = gl.createVertexArray(); gl.bindVertexArray(sea);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); const sc = prog.sea.a('aC'); gl.enableVertexAttribArray(sc); gl.vertexAttribPointer(sc, 2, gl.FLOAT, false, 0, 0);

  const NS = 520, st = new Float32Array(NS * 4);
  for (let i = 0; i < NS; i++) { const y = Math.random() * 2 - 1, a = Math.random() * 6.283, c = Math.sqrt(1 - y * y); st.set([c * Math.cos(a), y, c * Math.sin(a), Math.random()], i * 4); }
  const star = gl.createVertexArray(); gl.bindVertexArray(star);
  buf(st); const aS = prog.star.a('aS'); gl.enableVertexAttribArray(aS); gl.vertexAttribPointer(aS, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const pal = new Float32Array(PALETTE.flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)));
  return { prog, land, wallFrom, lineFrom, sea, star, NS, pal };
}

// ---------- えもじ・はた・なまえの 小さな絵（1 回 描いて 使いまわす）----------
function sprite(w, hh, draw) {
  const k = 2.5, c = document.createElement('canvas');
  c.width = w * k; c.height = hh * k;
  const x = c.getContext('2d'); x.scale(k, k); draw(x);
  return { c, w, h: hh };
}
const emojiSprites = new Map();
function emojiSprite(e) {
  if (!emojiSprites.has(e)) emojiSprites.set(e, sprite(52, 52, (x) => {
    x.font = '36px "Noto Color Emoji", "Segoe UI Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(10,25,70,.6)'; x.shadowBlur = 8; x.shadowOffsetY = 4; x.fillText(e, 26, 28);
  }));
  return emojiSprites.get(e);
}
const nameSprites = new Map();
function nameSprite(t) {
  if (!nameSprites.has(t)) {
    const font = '900 15px "Zen Maru Gothic", sans-serif';
    const m = document.createElement('canvas').getContext('2d'); m.font = font;
    const w = Math.ceil(m.measureText(t).width) + 14;
    nameSprites.set(t, sprite(w, 24, (x) => {
      x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      x.lineWidth = 5; x.strokeStyle = 'rgba(20,35,90,.92)'; x.strokeText(t, w / 2, 12); x.fillStyle = '#fff'; x.fillText(t, w / 2, 12);
    }));
  }
  return nameSprites.get(t);
}
const flagImgs = new Map();
export function flagImage(code) {
  if (!flagImgs.has(code)) { const i = new Image(); i.src = flagUrl(code); flagImgs.set(code, i); }
  return flagImgs.get(code);
}
const pinSprites = new Map();
function pinSprite(code) {
  if (pinSprites.has(code)) return pinSprites.get(code);
  const img = flagImage(code);
  if (!img.complete || !img.naturalWidth) return null;
  const s = sprite(50, 58, (x) => {
    x.shadowColor = 'rgba(10,25,70,.55)'; x.shadowBlur = 5; x.shadowOffsetY = 2;
    x.fillStyle = '#fff'; x.fillRect(6, 3, 3, 52); x.beginPath(); x.arc(7.5, 4, 3.5, 0, 7); x.fillStyle = '#ffd23f'; x.fill();
    x.fillStyle = '#fff'; x.fillRect(9, 5, 38, 29); x.shadowColor = 'transparent';
    x.drawImage(img, 10, 6, 36, 27);
  });
  pinSprites.set(code, s);
  return s;
}

// ================================================================
export function createGlobe(host, { onPick, onSea, onTouch } = {}) {
  const g = loadGeo();
  const cv = h('canvas', { class: 'globe-gl' }), ov = h('canvas', { class: 'globe-ov' });
  host.append(cv, ov);
  const x2 = ov.getContext('2d');
  let gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) { cv.remove(); ov.remove(); return null; }
  let R = buildGL(gl);
  let alive = true, lost = false;
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => { if (!alive) return; R = buildGL(gl); lost = false; });

  let W = 1, H = 1, dpr = 1, quality = 1;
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
    dpr = Math.min(devicePixelRatio || 1, 2) * quality;
    for (const c of [cv, ov]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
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
    const y = ll.lat * Q, { verts, tris } = g;
    for (const p of g.parts) {
      let x = ll.lon * Q;
      if (x < p.box[0] && x + 360 * Q <= p.box[2]) x += 360 * Q;   // 日付変更線の むこう
      if (x < p.box[0] || x > p.box[2] || y < p.box[1] || y > p.box[3]) continue;
      for (let i = p.t0; i < p.t0 + p.nT; i += 3) {
        const a = tris[i] * 4, b = tris[i + 1] * 4, c = tris[i + 2] * 4;
        const s1 = (verts[b] - verts[a]) * (y - verts[a + 1]) - (verts[b + 1] - verts[a + 1]) * (x - verts[a]);
        const s2 = (verts[c] - verts[b]) * (y - verts[b + 1]) - (verts[c + 1] - verts[b + 1]) * (x - verts[b]);
        const s3 = (verts[a] - verts[c]) * (y - verts[c + 1]) - (verts[a + 1] - verts[c + 1]) * (x - verts[c]);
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
  const here = (e) => { const r = ov.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => {
    ov.setPointerCapture?.(e.pointerId);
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
    idle = 0;
  };
  const up = (e) => {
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
  const wheel = (e) => { e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(-e.deltaY * 0.0012), ZMIN, ZMAX); zoomTo = null; idle = 0; };
  ov.addEventListener('pointerdown', down);
  ov.addEventListener('pointermove', move);
  ov.addEventListener('pointerup', up);
  ov.addEventListener('pointercancel', up);
  ov.addEventListener('wheel', wheel, { passive: false });

  // ---------- 1 コマ ----------
  let shown = [];
  let last = performance.now(), raf = 0, slow = 0, time = 0;
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(raw, 0.05);
    time += dt; idle += dt;
    // おそい タブレットでは 絵を すこし あらくして なめらかさを まもる
    slow = mix(slow, raw > 0.042 && raw < 0.2 ? 1 : 0, 0.03);
    if (slow > 0.7 && quality > 0.55) { quality *= 0.75; slow = 0; resize(); }

    for (const k of ['x', 'y', 'r']) lay[k] = mix(lay[k], layTo[k], 1 - Math.exp(-dt * 7));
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
      if (zoomTo) { cam.zoom = mix(cam.zoom, zoomTo, 1 - Math.exp(-dt * 8)); if (Math.abs(cam.zoom / zoomTo - 1) < 0.004) zoomTo = null; }
      if (spin && !sel && !hint && idle > 2.5) cam.lon += dt * 5 * Math.min(1, (idle - 2.5) / 2);
    }
    selT = Math.min(1, selT + dt / 0.55); prevT = Math.max(0, prevT - dt / 0.3);
    hintAmt = hint ? 0.55 + 0.45 * Math.sin(time * 6) : Math.max(0, hintAmt - dt * 3);
    rot = [Math.sin(cam.lon * RAD), Math.cos(cam.lon * RAD), Math.sin(cam.lat * RAD), Math.cos(cam.lat * RAD)];
    if (!lost) draw();
    overlay(dt);
  }
  // とびだす ときは ちょっと いきすぎて もどる
  const pop = (t) => (t >= 1 ? 1 : 1 - Math.cos(t * 9) * Math.exp(-t * 5) * (1 - t));

  // 見えている国だけを、つづき番号の かたまりに まとめて 描く
  function ranges(v) {
    const rx = Math.hypot(Math.max(v.cx, W - v.cx), Math.max(v.cy, H - v.cy)) / v.r;
    const see = rx >= 0.95 ? 1.42 : Math.asin(rx) + 0.12, out = [];
    for (const p of g.parts) {
      const z = turn(p.p)[2];
      if (Math.acos(clamp(z, -1, 1)) - p.reach > see) continue;
      const l = out.at(-1);
      if (l && l.end === p.idx) { l.end++; l.nT += p.nT; l.nE += p.nE; } else out.push({ end: p.idx + 1, t0: p.t0, nT: p.nT, e0: p.e0, nE: p.nE });
    }
    return out;
  }
  function draw() {
    const v = view(), { prog } = R, i = (c) => (c ? g.by[c].idx : -1);
    const vw = [v.F * dpr, (v.cx - W / 2) * dpr, (H / 2 - v.cy) * dpr, time];
    const lift = [i(sel), pop(selT) * RAISE, i(prev), prevT * prevT * RAISE], hn = [i(hint || hintLast), hintAmt];
    const use = (n) => {
      const { p, u } = prog[n];
      gl.useProgram(p);
      if (u.uRot) gl.uniform4fv(u.uRot, rot);
      if (u.uView) gl.uniform4fv(u.uView, vw);
      if (u.uHalf) gl.uniform2f(u.uHalf, cv.width / 2, cv.height / 2);
      if (u.uLift) gl.uniform4fv(u.uLift, lift);
      if (u.uHint) gl.uniform2fv(u.uHint, hn);
      if (u.uPal) gl.uniform3fv(u.uPal, R.pal);
      return u;
    };
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // ほし
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    let u = use('star');
    const a = cam.lon * RAD * 0.35, b = cam.lat * RAD * 0.35;
    gl.uniform4f(u.uRot, Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)); gl.uniform1f(u.uT, time); gl.uniform1f(u.uDpr, dpr);
    gl.bindVertexArray(R.star); gl.drawArrays(gl.POINTS, 0, R.NS);
    // うみ
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    u = use('sea'); gl.uniform2f(u.uC, v.cx * dpr, (H - v.cy) * dpr);
    gl.bindVertexArray(R.sea); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // りく
    gl.enable(gl.CULL_FACE);
    u = use('land'); gl.bindVertexArray(R.land);
    gl.uniform1f(u.uFlat, 0);
    const vis = ranges(v);
    for (const p of vis) gl.drawElements(gl.TRIANGLES, p.nT, gl.UNSIGNED_INT, p.t0 * 4);
    const up = [...new Set([sel, prevT ? prev : null, hintAmt ? hint || hintLast : null])].filter(Boolean).map((c) => g.by[c]);
    gl.uniform1f(u.uFlat, 0.004);   // とびだした国の 下の かげ
    for (const p of up) gl.drawElements(gl.TRIANGLES, p.nT, gl.UNSIGNED_INT, p.t0 * 4);
    gl.disable(gl.CULL_FACE);
    use('wall');
    for (const p of up) { R.wallFrom(p.e0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.nE); }
    // さかいめの せん
    u = use('line'); gl.uniform1f(u.uW, clamp(1.1 + cam.zoom * 0.25, 1.2, 2.4) * dpr);
    gl.depthMask(false);
    for (const p of vis) { R.lineFrom(p.e0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.nE); }
    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  function stamp(s, x, y, k, alpha = 1, ay = 0.5, ax = 0.5) {
    x2.globalAlpha = alpha;
    x2.drawImage(s.c, x - s.w * k * ax, y - s.h * k * ay, s.w * k, s.h * k);
    x2.globalAlpha = 1;
  }
  // 地球の むこうがわに かくれているか（r は 半径）
  function hidden(q, r) {
    const p = [q[0] * r, q[1] * r, q[2] * r], d = [-p[0], -p[1], D - p[2]], L = Math.hypot(...d);
    const b = (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / L;
    return b < 0 && r * r - b * b < 1;
  }
  function overlay(dt) {
    x2.setTransform(dpr, 0, 0, dpr, 0, 0);
    x2.clearRect(0, 0, W, H);
    const v = view(), grow = clamp(v.r / 330, 0.72, 1.25);
    shown = [];
    if (marks.emoji) {
      for (const p of g.order) {
        const on = p.code === sel;
        const a = on ? 1 : clamp((cam.zoom - p.minZoom) / (p.minZoom * 0.12 + 0.02) + 0.01, 0, 1);
        if (a <= 0.02 || (sel && !on && !pins.has(p.code) && cam.zoom < p.minZoom * 1.1)) continue;
        const s = project(p.p, 1 + BASE + (on ? pop(selT) * RAISE : 0), v);
        const edge = clamp((s.z - 0.33) / 0.18, 0, 1);
        if (!edge || s.x < -40 || s.y < -40 || s.x > W + 40 || s.y > H + 40) continue;
        const flag = (pins.has(p.code) || on) && marks.pins !== false && !NO_FLAG.has(p.code) ? pinSprite(p.code) : null;
        const k = grow * (on ? 1.35 : 0.85) * (0.7 + 0.3 * edge);
        if (flag) stamp(flag, s.x, s.y, k * 0.86, a * edge, 0.95, 0.15);
        else stamp(emojiSprite(BY_CODE[p.code].emoji[0]), s.x, s.y + (on ? Math.sin(time * 4) * 4 - 8 : 0), k * 0.9, a * edge);
        if (marks.names && !on && cam.zoom > 1.35 && cam.zoom > p.minZoom * 1.15) stamp(nameSprite(BY_CODE[p.code].name), s.x, s.y + 22 * grow, clamp(grow, 0.85, 1.05), a * edge);
        if (a > 0.6 && edge > 0.5) shown.push({ code: p.code, x: s.x + (flag ? 10 : 0), y: s.y - (flag ? 18 * k : 0) });
      }
    }
    if (arc) {
      arc.t += dt / arc.dur;
      const t = Math.min(1, ease(Math.min(1, arc.t))), al = clamp((arc.keep - (arc.t - 1) * arc.dur) / 0.5, 0, 1);
      const at = (k) => {
        const s0 = Math.sin((1 - k) * arc.w) / Math.sin(arc.w), s1 = Math.sin(k * arc.w) / Math.sin(arc.w);
        const p = arc.a.map((c, i) => c * s0 + arc.b[i] * s1), r = 1 + BASE + Math.sin(Math.PI * k) * arc.high + 0.02;
        const s = project(p, r, v); s.hide = hidden(s.q, r); return s;
      };
      const N = 56; x2.lineCap = 'round';
      for (let i = 0; i < N * t; i++) {
        const s = at(i / N);
        if (s.hide) continue;
        x2.globalAlpha = al * 0.95; x2.fillStyle = i % 2 ? '#fff' : '#ffe27a';
        x2.beginPath(); x2.arc(s.x, s.y, 2.6 * grow, 0, 7); x2.fill();
      }
      x2.globalAlpha = 1;
      const s = at(t), e = at(Math.min(1, t + 0.02)), b = at(Math.max(0, t - 0.02));
      if (!s.hide && arc.t < 1.15) plane(s.x, s.y, Math.atan2(e.y - b.y, e.x - b.x), 1.25 * grow);
      if (al <= 0) arc = null;
    }
    for (const r of ripples) {
      r.t += dt / 1.1;
      const s = project(r.p, 1, v); if (s.z < 0.25) continue;
      x2.strokeStyle = '#fff'; x2.lineWidth = 3;
      for (const o of [0, 0.25]) { const k = clamp(r.t - o, 0, 1); if (!k) continue; x2.globalAlpha = (1 - k) * 0.8; x2.beginPath(); x2.ellipse(s.x, s.y, 46 * k, 26 * k, 0, 0, 7); x2.stroke(); }
      stamp(emojiSprite(r.e), s.x, s.y - Math.sin(Math.PI * clamp(r.t, 0, 1)) * 46, 1, clamp(4 * (1 - r.t), 0, 1));
    }
    while (ripples.length && ripples[0].t >= 1) ripples.shift();
  }
  function plane(x, y, a, k) {
    x2.save(); x2.translate(x, y); x2.rotate(a); x2.scale(k, k);
    x2.shadowColor = 'rgba(10,25,70,.6)'; x2.shadowBlur = 6; x2.shadowOffsetY = 5;
    x2.fillStyle = '#fff'; x2.beginPath();
    x2.moveTo(20, 0); x2.quadraticCurveTo(18, -4, 10, -4); x2.lineTo(5, -4); x2.lineTo(-5, -18); x2.lineTo(-10, -18); x2.lineTo(-5, -4); x2.lineTo(-13, -3.5); x2.lineTo(-18, -9); x2.lineTo(-21, -9); x2.lineTo(-18, 0);
    x2.lineTo(-21, 9); x2.lineTo(-18, 9); x2.lineTo(-13, 3.5); x2.lineTo(-5, 4); x2.lineTo(-10, 18); x2.lineTo(-5, 18); x2.lineTo(5, 4); x2.lineTo(10, 4); x2.quadraticCurveTo(18, 4, 20, 0); x2.fill();
    x2.shadowColor = 'transparent'; x2.fillStyle = '#ff6b9a'; x2.fillRect(-19, -1.6, 9, 3.2); x2.fillStyle = '#3fa7ff'; x2.beginPath(); x2.arc(13, 0, 2.4, 0, 7); x2.fill();
    x2.restore();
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
      sel = code; selT = 0;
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
    hint(code) { if (hint) hintLast = hint; hint = code; if (code) hintLast = code; },
    setPins(list) { pins = new Set(list); pins.forEach((c) => NO_FLAG.has(c) || flagImage(c)); },
    setMarks(m) { Object.assign(marks, m); },
    setLayout(l, now = false) { Object.assign(layTo, l); if (now) Object.assign(lay, l); },
    look(lon, lat, zoom = 1) { fly?.done(); fly = null; Object.assign(cam, { lon, lat, zoom }); },
    pickAt: pick,
    screenOf(code) { return project(g.by[code].p, 1 + BASE, view()); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); fly?.done();
      gl.getExtension('WEBGL_lose_context')?.loseContext(); gl = null;
      cv.remove(); ov.remove();
    },
  };
}

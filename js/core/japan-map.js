// にほんちず そのもの（平らな 地図。ライブラリなし・WebGL なし）。
//
// かるく うごかす くふう：
//   ・地図は はじめに 1 回だけ canvas に かく。うごかす間は その絵を transform で ずらすだけ（かきなおさない）
//   ・とまったら 1 回だけ、いまの 大きさで くっきり かきなおす
//   ・とびだす県は 小さな canvas 1 まい。これも transform / opacity だけで うごかす
//   ・なにも していない ときは requestAnimationFrame を まわさない
import { VIEW, INSET, LAKE, SHAPES } from '../data/japan-map.js';
import { PLACES, BY_CODE, REGIONS } from '../data/japan.js';
import { h } from './dom.js';

const DPR = Math.min(2, window.devicePixelRatio || 1);
const MAX_ZOOM = 7;
const SLOP = 10;          // これより うごいたら タッチでは なく ドラッグ（px）
const NEAR = 30;          // 海を さわっても、この近さに 県が あれば その県（px）
const SEA = '#8fd6f2';
export const SADO_BALL = { x: 1300, y: 1372, r: 208, zoom: 2.7 };   // さどがしまの 虫めがね（地図の めもり）
const SADO_MIN = 34;      // さどがしまは どんな 大きさでも、まん中から この px までは かならず さわれる

// ---------- 地図の データ ----------
const rings = {}, boxes = {}, path = {};
const boxOf = (rs) => { const b = [1e9, 1e9, -1e9, -1e9]; for (const r of rs) for (const [x, y] of r) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return b; };
function toRings(d) {
  return d.split('z').filter(Boolean).map((s) => {
    const n = s.match(/-?\d+/g).map(Number);
    let x = n[0], y = n[1];
    const out = [[x, y]];
    for (let i = 2; i < n.length; i += 2) { x += n[i]; y += n[i + 1]; out.push([x, y]); }
    return out;
  });
}
const inInset = ([x, y]) => x < INSET[0] + INSET[2] && y < INSET[1] + INSET[3];
for (const [code, s] of Object.entries(SHAPES)) {
  rings[code] = toRings(s.d);
  path[code] = new Path2D(s.d);
  // とびだす ところ・カメラを よせる ところ（わくの 中の 奄美は、鹿児島の 本土と べつに する）
  // 東京は 伊豆諸島が 遠いので、本土だけ
  boxes[code] = boxOf(code === '47' ? rings[code] : code === '13' ? rings[code].slice(0, 1) : rings[code].filter((r) => !inInset(r[0])));
}
const lake = new Path2D(LAKE);
// 県ざかいの 線。小さな島は 線で うまって しまうので、大きな ところだけ
const edges = Object.fromEntries(Object.keys(SHAPES).map((code) => {
  const e = new Path2D();
  for (const r of rings[code]) { const b = boxOf([r]); if (Math.max(b[2] - b[0], b[3] - b[1]) > 130) { r.forEach(([x, y], i) => e[i ? 'lineTo' : 'moveTo'](x, y)); e.closePath(); } }
  return [code, e];
}));
const whole = new Path2D();
for (const p of Object.values(path)) whole.addPath(p);

const region = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
// 県の いろ：地方の いろを、となりと ちがうように すこし ずらす。d … 明るさの たしひき
export function colorOf(code, d = 0) {
  const [hue, sat, light] = region[BY_CODE[code].region].hsl;
  const s = SHAPES[code].s;
  if (code === 'sado') return `hsl(330 90% ${72 + d}%)`;
  return `hsl(${hue + [0, -9, 10, -4, 6][s]} ${sat}% ${light + [0, 7, -7, 13, -12][s] + d}%)`;
}
export const boxFor = (code) => boxes[code];
export const middleOf = (code) => SHAPES[code].c;

// 形だけの SVG（スタンプちょう・ずけい用）。body は 本土の まわりだけ
export function shapeSVG(code, fill, extra = '') {
  const [a, b, c, d] = boxes[code], m = Math.max(c - a, d - b) * 0.06;
  return `<svg viewBox="${a - m} ${b - m} ${c - a + m * 2} ${d - b + m * 2}" preserveAspectRatio="xMidYMid meet"><path d="${SHAPES[code].d}" fill="${fill}" ${extra}/></svg>`;
}

// 1 つの 県を 小さな canvas に かく。scale … 地図 1 めもりの px。rs … かく 島（なければ 本土の まわり ぜんぶ）
export function pieceCanvas(code, scale, { fill = colorOf(code, -3), side = colorOf(code, -26), line = '#fff', depth = 7, border = 4, dpr = DPR, from = rings[code], box = boxes[code] } = {}) {
  const pad = border + 2;
  const w = (box[2] - box[0]) * scale + pad * 2, hh = (box[3] - box[1]) * scale + pad * 2 + depth;
  const el = h('canvas', { width: Math.ceil(w * dpr), height: Math.ceil(hh * dpr) });
  const c = el.getContext('2d');
  const p = new Path2D();
  for (const r of from) { r.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo']((x - box[0]) * scale + pad, (y - box[1]) * scale + pad)); p.closePath(); }
  c.scale(dpr, dpr);
  c.lineJoin = 'round';
  if (depth) { c.save(); c.translate(0, depth); c.fillStyle = c.strokeStyle = side; c.lineWidth = border; c.fill(p); c.stroke(p); c.restore(); }
  c.strokeStyle = line; c.lineWidth = border * 2;
  if (border) c.stroke(p);
  c.fillStyle = fill; c.fill(p);
  if (code === '25') { c.save(); c.translate(pad - box[0] * scale, pad - box[1] * scale); c.scale(scale, scale); c.fillStyle = SEA; c.fill(lake); c.restore(); }
  return Object.assign(el, { size: [w, hh], pad });
}
export const ringsOf = (code) => rings[code];

// ---------- 地図 ----------
export function createMap(host, { onPick, onSea } = {}) {
  const low = h('canvas', { class: 'jp-low' });
  const under = h('div', { class: 'jp-stage' }, low);
  const crisp = h('canvas', { class: 'jp-crisp' });
  const dim = h('div', { class: 'jp-dim' });
  const over = h('div', { class: 'jp-stage' });
  const ball = h('div', { class: 'jp-ball' });
  over.append(ball);
  const top = h('div', { class: 'jp-top' });
  host.append(under, crisp, dim, over, top);

  let W = 0, H = 0, base = 1;               // base … low を かいたときの 1 めもりの px
  let v = { s: 1, x: 0, y: 0 };             // 画面 = 地図 × s + (x, y)
  let area = { x: 0, y: 0, w: 1, h: 1 };    // 地図を おさめる ところ（host に たいする わりあい）
  let pins = new Set(), names = true, stamps = true, selected = null, dead = false;
  let raf = 0, settleT = 0, pop = null, blink = null, mon = null, monAt = null;

  const rect = () => ({ x: area.x * W, y: area.y * H, w: area.w * W, h: area.h * H });
  const fitScale = () => { const r = rect(); return Math.min(r.w / VIEW[2], r.h / VIEW[3]) * 0.985; };
  const fullScale = () => Math.min(W / VIEW[2], H / VIEW[3]) * 0.985;
  const viewOf = (cx, cy, s) => { const r = rect(); return { s, x: r.x + r.w / 2 - cx * s, y: r.y + r.h / 2 - cy * s }; };
  const homeView = () => viewOf(VIEW[2] / 2, VIEW[3] / 2, fitScale());

  // ---------- かく ----------
  function paint(c, s, x, y, D) {              // D … 画面の 1px が canvas の なんピクセルか
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(s, 0, 0, s, x, y);
    c.lineJoin = 'round';
    const px = D / s;                       // 画面の 1px
    // 沖縄の わく
    c.beginPath(); c.roundRect(...INSET, 60);
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fill();
    c.setLineDash([26, 20]); c.lineWidth = 2.5 * px; c.strokeStyle = 'rgba(255,255,255,.95)'; c.stroke(); c.setLineDash([]);
    // 海ぎわの 白い ふち・地図の あつみ
    c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 6 * px; c.stroke(whole);
    c.save(); c.translate(0, 5 * px); c.fillStyle = '#4f7fa6'; c.fill(whole); c.restore();
    c.strokeStyle = '#fff'; c.lineWidth = 1.6 * px;
    for (const p of PLACES) { c.fillStyle = colorOf(p.code); c.fill(path[p.code]); c.stroke(edges[p.code]); }
    c.fillStyle = SEA; c.fill(lake);
    // みつけた県の えもじと、大きく したときの 名前
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (names) {
      const fs = Math.max(11, Math.min(24, 82 * s / D)), X = (INSET[0] + INSET[2] * 0.72) * s + x, Y = (INSET[1] + INSET[3] - 75) * s + y;
      c.font = `900 ${fs * D}px "Zen Maru Gothic", "BIZ UDPGothic", sans-serif`; c.fillStyle = '#2b5a7c';
      c.fillText('おきなわけん', X, Y);
      if (stamps && pins.has('47')) { c.font = `${fs * 1.5 * D}px sans-serif`; c.fillText(BY_CODE['47'].emoji[0], X, Y - fs * 1.6 * D); }
    }
    for (const p of PLACES) {
      const [mx, my, r] = SHAPES[p.code].c, rp = r * s / D, X = mx * s + x, Y = my * s + y;
      if (X < -99 || Y < -99 || X > c.canvas.width + 99 || Y > c.canvas.height + 99) continue;
      const got = stamps && pins.has(p.code) && p.code !== 'sado' && p.code !== '47';     // さどがしまは 虫めがねが 金色に、沖縄は 名前の 上に
      const fs = Math.min(22, rp * 2.55 / p.name.length), named = names && fs >= 12;
      if (got) {
        const es = Math.max(11, Math.min(38, rp * (named ? 0.85 : 1.15)));
        c.font = `${es * D}px sans-serif`;
        c.fillStyle = '#000';
        c.fillText(p.emoji[0], X, Y - (named ? fs * 0.75 * D : 0));
      }
      if (named) {
        c.font = `900 ${fs * D}px "Zen Maru Gothic", "BIZ UDPGothic", sans-serif`;
        c.lineWidth = 4 * D; c.strokeStyle = 'rgba(255,255,255,.92)'; c.fillStyle = '#3b2f4a';
        const ty = Y + (got ? fs * 0.9 * D : 0);
        c.strokeText(p.name, X, ty); c.fillText(p.name, X, ty);
      }
    }
  }
  function paintLow() {
    base = fullScale();
    const k = Math.min(base * DPR * 1.4, 1700 / VIEW[3]);
    low.width = Math.ceil(VIEW[2] * k); low.height = Math.ceil(VIEW[3] * k);
    low.style.width = `${VIEW[2] * base}px`; low.style.height = `${VIEW[3] * base}px`;
    paint(low.getContext('2d'), k, 0, 0, k / base);
    placeBall();
  }
  // さどがしまの 虫めがね。小さい地図でも 見えて さわれるように、海の 上に 大きく 出す
  function placeBall() {
    const { x, y, r, zoom } = SADO_BALL, [a, b, , d] = boxes.sado, R = r * base;
    const c = pieceCanvas('sado', base * zoom, { depth: 3, border: 2 });
    c.style.cssText = `width:${c.size[0]}px;height:${c.size[1]}px`;
    const tx = (a - x) * base, ty = ((b + d) / 2 - y) * base;    // 本物の 島へ のびる 線
    ball.replaceChildren(
      h('i', { class: 'jp-ball-line', style: `width:${Math.hypot(tx, ty) - 4}px;transform:rotate(${Math.atan2(ty, tx)}rad)` }),
      h('div', { class: 'jp-ball-in' + (pins.has('sado') && stamps ? ' got' : '') }, c),
      h('b', { style: `font-size:${Math.max(11, R * 0.34)}px` }, 'さどがしま'));
    ball.style.cssText = `left:${x * base}px;top:${y * base}px;--r:${R}px`;
  }
  const showBall = () => { ball.classList.toggle('off', !!selected || v.s > fitScale() * 1.9); };

  function apply() {
    const t = `translate(${v.x}px,${v.y}px) scale(${v.s / base})`;
    under.style.transform = t; over.style.transform = t;
    if (mon && monAt) mon.style.transform = `translate(${monAt[0] * v.s + v.x}px,${monAt[1] * v.s + v.y}px)`;
  }
  // うごいている間は うすい絵だけ。とまったら くっきり かきなおす
  function moving() { crisp.style.visibility = 'hidden'; clearTimeout(settleT); }
  function settle(ms = 120) {
    clearTimeout(settleT);
    settleT = setTimeout(() => {
      if (dead || !W) return;
      showBall();
      paint(crisp.getContext('2d'), v.s * DPR, v.x * DPR, v.y * DPR, DPR);
      crisp.style.visibility = 'visible';
    }, ms);
  }
  function setView(n) { v = n; apply(); }
  function clamp(n) {
    const lo = fitScale(), s = Math.min(lo * MAX_ZOOM, Math.max(lo, n.s)), r = rect();
    const lim = (p, size, start, len) => (size <= len ? start + (len - size) / 2 : Math.min(start + len * 0.3, Math.max(start + len * 0.7 - size, p)));
    return { s, x: lim(n.x, VIEW[2] * s, r.x, r.w), y: lim(n.y, VIEW[3] * s, r.y, r.h) };
  }

  let endFly = null;
  function stop() { cancelAnimationFrame(raf); raf = 0; const f = endFly; endFly = null; f?.(); }
  function animate(dur, step) {
    stop();
    return new Promise((res) => {
      endFly = res;
      const t0 = performance.now();
      const tick = (now) => {
        const t = Math.min(1, Math.max(0, (now - t0) / dur));
        step(t);
        if (t < 1 && !dead) raf = requestAnimationFrame(tick); else { raf = 0; endFly = null; res(); }
      };
      raf = requestAnimationFrame(tick);
    });
  }
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  async function flyView(to, dur = 700) {
    moving();
    const a = v, ca = { x: (W / 2 - a.x) / a.s, y: (H / 2 - a.y) / a.s }, cb = { x: (W / 2 - to.x) / to.s, y: (H / 2 - to.y) / to.s };
    await animate(dur, (t) => {
      const e = ease(t), s = a.s * (to.s / a.s) ** e;
      const f = Math.abs(to.s - a.s) < 1e-6 ? e : (1 / a.s - 1 / s) / (1 / a.s - 1 / to.s);    // 大きさに あわせて まん中を うごかす
      setView({ s, x: W / 2 - (ca.x + (cb.x - ca.x) * f) * s, y: H / 2 - (ca.y + (cb.y - ca.y) * f) * s });
    });
    if (!dead) settle(0);
  }
  function viewFor(code, fill = 0.5) {
    const [a, b, c, d] = boxes[code], r = rect(), lo = fitScale();
    const s = Math.min(lo * (code === 'sado' ? 7 : 5.2), Math.max(lo, Math.min(r.w / (c - a), r.h / (d - b)) * fill));
    return viewOf((a + c) / 2, (b + d) / 2, s);
  }

  // ---------- さわった ところは どこ？ ----------
  const probe = h('canvas', { width: 1, height: 1 }).getContext('2d');
  const gap = (code, x, y) => {
    let m = 1e9;
    for (const r of rings[code]) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [a, b] = r[j], dx = r[i][0] - a, dy = r[i][1] - b;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
      m = Math.min(m, Math.hypot(x - a - t * dx, y - b - t * dy));
    }
    return m;
  };
  function hit(px, py) {
    const x = (px - v.x) / v.s, y = (py - v.y) / v.s;
    if (!ball.classList.contains('off') && Math.hypot(x - SADO_BALL.x, y - SADO_BALL.y) < Math.max(SADO_BALL.r * 1.12, SADO_MIN / v.s)) return 'sado';
    for (const p of PLACES) if (probe.isPointInPath(path[p.code], x, y)) return p.code;
    // 海の 上：いちばん 近い 県（沖縄の わくの 中は どこでも）
    const boxed = inInset([x, y]);
    let best = null, d = boxed ? 1e9 : NEAR / v.s;
    for (const p of PLACES) {
      if (boxed && p.code !== '47' && p.code !== '46') continue;
      const g = gap(p.code, x, y) * (p.code === 'sado' ? 0.55 : 1);     // さどがしまは 少し ひいき
      if (g < d) { d = g; best = p.code; }
    }
    return best;
  }

  // ---------- 指 ----------
  const pts = new Map();
  let moved = 0, multi = false, start = null, locked = false;
  const at = (e) => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const mid = () => { const [a, b] = [...pts.values()]; return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, d: 0 }; };
  const down = (e) => {
    if (locked || pts.size > 1) return;
    if (!pts.size) { moved = 0; multi = false; stop(); }
    pts.set(e.pointerId, at(e));
    try { host.setPointerCapture(e.pointerId); } catch { /* ためしの タッチ */ }
    if (pts.size > 1) multi = true;
    start = { v, m: mid() };
  };
  const move = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, at(e));
    const m = mid(), dx = m.x - start.m.x, dy = m.y - start.m.y;
    moved = Math.max(moved, Math.hypot(dx, dy));
    if (moved < SLOP && !multi) return;
    moving();
    const s = Math.min(fitScale() * MAX_ZOOM, Math.max(fitScale(), start.v.s * (multi && start.m.d ? m.d / start.m.d : 1))), k = s / start.v.s;
    setView(clamp({ s, x: m.x - (start.m.x - start.v.x) * k, y: m.y - (start.m.y - start.v.y) * k }));
  };
  const up = (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    pts.delete(e.pointerId);
    if (pts.size) { start = { v, m: mid() }; return; }
    if (e.type === 'pointerup' && !multi && moved < SLOP) {
      const code = hit(p.x, p.y);
      if (crisp.style.visibility === 'hidden') settle();
      if (code) onPick?.(code, p); else onSea?.();
    } else settle();
  };
  const wheel = (e) => { e.preventDefault(); if (!locked) { moving(); const p = at(e), k = Math.exp(-e.deltaY * 0.0015); zoomAt(p, k); settle(200); } };
  const zoomed = (p, k) => { const s = Math.min(fitScale() * MAX_ZOOM, Math.max(fitScale(), v.s * k)), q = s / v.s; return clamp({ s, x: p.x - (p.x - v.x) * q, y: p.y - (p.y - v.y) * q }); };
  const zoomAt = (p, k) => setView(zoomed(p, k));
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener('wheel', wheel, { passive: false });

  // ---------- とびだす県 ----------
  function overlay(code, opts, target) {
    const s = Math.min(target, 1600 / (Math.max(boxes[code][2] - boxes[code][0], boxes[code][3] - boxes[code][1]) * DPR));
    const el = pieceCanvas(code, s, opts), k = base / s, [a, b] = boxes[code];
    el.className = 'jp-pop';
    // 1 … いまの 大きさ（target）で 見たとき ちょうど の px に なるように、base の めもりに なおして おく
    el.style.cssText = `width:${el.size[0] * k}px;height:${el.size[1] * k}px;left:${a * base - el.pad * k}px;top:${b * base - el.pad * k}px`;
    over.append(el);
    return el;
  }
  function select(code) {
    if (code === selected) return;
    const old = pop; pop = null; selected = code;
    if (old) { old.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.95)' }], { duration: 180 }).onfinish = () => old.remove(); setTimeout(() => old.remove(), 260); }
    dim.classList.toggle('on', !!code);
    showBall();
    if (!code) return;
    const target = viewFor(code).s;
    pop = overlay(code, { depth: 12, border: 4 }, target);
    pop.animate([
      { transform: 'scale(1)', easing: 'cubic-bezier(.3,0,.4,1)' },
      { transform: 'scale(.92)', offset: 0.18, easing: 'cubic-bezier(.2,.9,.4,1)' },
      { transform: 'translateY(-9%) scale(1.3)', offset: 0.62, easing: 'ease-in' },
      { transform: 'translateY(0) scale(1.12)', offset: 0.85, easing: 'ease-out' },
      { transform: 'translateY(-2%) scale(1.16)' }], { duration: 760, fill: 'forwards' });
  }

  function resize() {
    if (dead) return;
    const w = host.clientWidth, hh = host.clientHeight;
    if (!w || !hh || (w === W && hh === H)) return;
    const first = !W;
    W = w; H = hh;
    crisp.width = Math.ceil(W * DPR); crisp.height = Math.ceil(H * DPR);
    paintLow();
    const code = selected;
    if (pop) { pop.remove(); pop = null; selected = null; }
    stop();
    moving();
    setView(code ? viewFor(code) : homeView());
    if (code) select(code);
    settle(first ? 0 : 60);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  return {
    select, hit,
    hint(code) {
      blink?.remove(); blink = null;
      if (!code) return;
      blink = overlay(code, { fill: '#fff', side: '#fff', depth: 0, border: 5, line: '#ff3d7f' }, viewFor(code).s);
      const b = blink;
      b.style.opacity = 0;
      b.animate([{ opacity: 0 }, { opacity: 0.95 }, { opacity: 0 }], { duration: 850, iterations: 7 });
    },
    setArea(a) { area = a; },
    start() { stop(); resize(); setView(homeView()); settle(0); },
    flyTo(code, { fill, dur } = {}) { return flyView(viewFor(code, fill), dur); },
    home(dur) { return flyView(homeView(), dur); },
    zoomBy(k) { if (!locked) flyView(zoomed({ x: W / 2, y: H / 2 }, k), 260); },
    setPins(list) { pins = new Set(list); if (W) { paintLow(); if (crisp.style.visibility === 'visible') settle(0); } },
    setMarks(o) { stamps = o.pins ?? stamps; names = o.names ?? names; if (W) { paintLow(); if (crisp.style.visibility === 'visible') settle(0); } },
    // さわった ところ（画面の px）から その県までの 近さ
    gapTo(code, p) { const x = (p.x - v.x) / v.s, y = (p.y - v.y) / v.s; return probe.isPointInPath(path[code], x, y) ? 0 : gap(code, x, y) * v.s; },
    lock(on) { locked = on; if (on) pts.clear(); },
    // あいぼうを 地図に のせる・ぴょんと とばす
    setMon(html, code) { mon = h('div', { class: 'jp-mon' }, h('div', { html })); top.append(mon); monAt = SHAPES[code].c; apply(); },
    async hop(code, dur = 420) {
      if (!mon) return;
      const a = monAt, b = SHAPES[code].c;
      mon.firstChild.animate([{ transform: 'none' }, { transform: `translateY(-${dur > 350 ? 90 : 46}px) scale(1.15)` }, { transform: 'none' }], { duration: dur, easing: 'ease-in-out' });
      await animate(dur, (t) => { monAt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; apply(); });
      monAt = b; apply();
    },
    moveMon(code) { monAt = SHAPES[code].c; apply(); },
    showMon(on) { mon?.classList.toggle('off', !on); },
    // ためし用：地図の 点が 画面の どこに あるか
    screenOf: (x, y) => [x * v.s + v.x, y * v.s + v.y],
    get view() { return { ...v, fit: fitScale() }; },
    destroy() { dead = true; stop(); clearTimeout(settleT); ro.disconnect(); host.replaceChildren(); },
  };
}

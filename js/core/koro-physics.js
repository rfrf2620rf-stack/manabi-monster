// ころころ そうち の うごき（画面とは べつ。同じ おきかたなら、どの 機械でも かならず 同じ うごきに なる）
//   1 ます = 1。たて 7 × よこ 12。いちばん 下や よこに ゆかは なく、おちると おしまい。
//
// ステージの 地図の 記号：
//   S ボールの スタート　b とまっている ボール　G ベル（ゴール）　* ほし
//   # ブロック　_ いた（ますの 下の はし）　d ドミノ（よこに つなげて かく）　D ドミノが たおれると ひらく とびら
//   W ワープの いりぐち　w ワープの でぐち
// 部品：[しゅるい, x, y, むき]
//   r さか（よこ 2 ます。0 みぎへ おりる / 1 ひだりへ おりる）　b いた（よこ 2 ます）
//   s ばね（0 みぎうえ / 1 ひだりうえ / 2 まうえ）　f せんぷうき（0 みぎへ / 1 ひだりへ）
export const W = 12, H = 7, R = 0.24;
export const DT = 1 / 240, LIMIT = 15;
const G = 12, T = 0.06, WIND = 5;
export const TURNS = { r: 2, b: 1, s: 3, f: 2 };
export const SPAN = { r: 2, b: 2, s: 1, f: 1 };
export const cellsOf = ([k, x, y]) => Array.from({ length: SPAN[k] }, (_, i) => [x + i, y]);

// 部品を おけない ます（いたの 上や ほしの ところには おける）
export function blocked(map) {
  const s = new Set();
  map.forEach((row, y) => [...row].forEach((c, x) => { if (!'.*_'.includes(c)) s.add(x + ',' + y); }));
  return s;
}
export function canPut(used, p) {
  return cellsOf(p).every(([x, y]) => x >= 0 && y >= 0 && x < W && y < H && !used.has(x + ',' + y));
}

export function build(stage, parts) {
  const w = { t: 0, segs: [], boxes: [], balls: [], springs: [], fans: [], dominos: [], gates: [], warps: [], bell: null, star: null, got: false, rung: false, open: false, ev: [], still: 0, over: '' };
  const at = (x, y) => stage.map[y]?.[x] ?? '.';
  const box = (x0, y0, x1, y1, more) => { const b = { x0, y0, x1, y1, on: true, ...more }; w.boxes.push(b); return b; };
  let enter = null, exit = null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = at(x, y), cx = x + 0.5, cy = y + 0.5;
    if (c === 'S' || c === 'b') w.balls.push({ x: cx, y: c === 'S' ? cy : y + 1 - R - T, vx: 0, vy: 0, a: 0, main: c === 'S', alive: true, cool: 0, warp: 0 });
    else if (c === 'G') w.bell = { x: cx, y: cy };
    else if (c === '*') w.star = { x: cx, y: cy };
    else if (c === 'W') enter = { x: cx, y: cy }; else if (c === 'w') exit = { x: cx, y: cy };
    else if (c === 'D') w.gates.push(box(x + 0.3, y, x + 0.7, y + 1, { gate: true }));
    if (c === 'b' || c === 'D') w.segs.push([x, y + 1, x + 1, y + 1]);   // とまっている ボールと とびらには ゆかが つく
    if ((c === '#' || c === '_' || c === 'd') && at(x - 1, y) !== c) {
      let e = x; while (at(e + 1, y) === c) e++;
      if (c === '#') box(x, y, e + 1, y + 1);
      else w.segs.push([x, y + 1, e + 1, y + 1]);
      if (c === 'd') w.dominos.push({ x0: x, x1: e + 1, y, n: (e + 1 - x) * 3, dir: 0, t: -1, done: false, box: box(x + 0.1, y + 0.3, e + 0.9, y + 1, {}) });
    }
  }
  w.dominos.forEach((d) => { d.box.domino = d; });
  w.balls.sort((a, b) => b.main - a.main);
  if (enter && exit) w.warps.push([enter, exit]);
  for (const [k, x, y, dir = 0] of [...(stage.fix || []), ...parts]) {
    if (k === 'r') w.segs.push(dir ? [x, y + 1, x + 2, y] : [x, y, x + 2, y + 1]);
    if (k === 'b') w.segs.push([x, y + 1, x + 2, y + 1]);
    if (k === 's') { w.segs.push([x, y + 1, x + 1, y + 1]); w.springs.push({ x, y, dir, n: 0 }); }
    if (k === 'f') { box(x + 0.1, y + 0.08, x + 0.9, y + 1); w.fans.push({ x, y, d: dir ? -1 : 1 }); }
  }
  blow(w);
  return w;
}

// かぜが とどく ところ（ブロック・たっている ドミノ・しまっている とびらに あたるまで、5 ます）
function blow(w) {
  const wall = (x, y) => w.boxes.some((q) => q.on && x + 0.5 > q.x0 && x + 0.5 < q.x1 && y + 0.5 > q.y0 && y + 0.5 < q.y1);
  for (const f of w.fans) {
    let n = 0;
    while (n < 5 && !wall(f.x + f.d * (n + 1), f.y)) n++;
    f.a = f.d > 0 ? f.x + 1 : f.x - n; f.b = f.d > 0 ? f.x + 1 + n : f.x;
  }
}

function push(w, b, px, py, r, soft) {
  let dx = b.x - px, dy = b.y - py;
  const q = dx * dx + dy * dy;
  if (q >= r * r) return false;
  const d = Math.sqrt(q);
  if (d < 1e-6) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
  b.x = px + dx * r; b.y = py + dy * r;
  const vn = b.vx * dx + b.vy * dy;
  if (vn < 0) {
    const e = -vn > 1 ? (soft ? 0.1 : 0.32) : 0;
    b.vx -= (1 + e) * vn * dx; b.vy -= (1 + e) * vn * dy;
    if (vn < -1.6) w.ev.push({ k: 'hit', v: -vn });
  }
  // ころがる ときの まさつ
  const tx = -dy, ty = dx, vt = b.vx * tx + b.vy * ty;
  const slow = Math.min(Math.abs(vt), (0.3 + 0.12 * Math.abs(vt)) * DT) * Math.sign(vt);
  b.vx -= slow * tx; b.vy -= slow * ty;
  b.a += (vt * DT) / R;
  return true;
}

export function step(w) {
  if (w.over) return;
  w.t += DT;
  let moving = false;
  for (const b of w.balls) {
    if (!b.alive) continue;
    const ox = b.x, oy = b.y;
    b.vy += G * DT;
    for (const f of w.fans) if (b.x > f.a && b.x < f.b && b.y > f.y && b.y < f.y + 1 && b.vx * f.d < WIND) b.vx += f.d * 5 * (WIND - b.vx * f.d) * DT;
    b.x += b.vx * DT; b.y += b.vy * DT;
    for (const [x0, y0, x1, y1] of w.segs) {
      const ex = x1 - x0, ey = y1 - y0;
      const k = Math.max(0, Math.min(1, ((b.x - x0) * ex + (b.y - y0) * ey) / (ex * ex + ey * ey)));
      push(w, b, x0 + ex * k, y0 + ey * k, R + T);
    }
    for (const q of w.boxes) {
      if (!q.on) continue;
      const px = Math.max(q.x0, Math.min(q.x1, b.x)), py = Math.max(q.y0, Math.min(q.y1, b.y));
      if (push(w, b, px, py, R, q.domino) && q.domino && !q.domino.dir) {
        const d = q.domino; d.dir = b.x < (d.x0 + d.x1) / 2 ? 1 : -1; d.t = 0;
        w.ev.push({ k: 'domino', i: w.dominos.indexOf(d) });
      }
    }
    // ばね：ふむと ポーンと とぶ
    if (b.cool > 0) b.cool -= DT;
    else for (const s of w.springs) {
      if (Math.abs(b.x - s.x - 0.5) < 0.38 && b.y > s.y + 0.5 && b.y < s.y + 1 && b.vy > -0.5) {
        b.vy = -8.9; if (s.dir < 2) b.vx = s.dir ? -2.6 : 2.6; else b.vx *= 0.9;
        b.cool = 0.3; s.n++; w.ev.push({ k: 'boing', i: w.springs.indexOf(s) });
        if (s.n > 4) w.over = 'loop';
      }
    }
    if (b.warp > 0) b.warp -= DT;
    else for (const [i, o] of w.warps) if ((b.x - i.x) ** 2 + (b.y - i.y) ** 2 < 0.2) { b.x = o.x; b.y = o.y; b.warp = 1; w.ev.push({ k: 'warp' }); }
    if (w.star && !w.got && (b.x - w.star.x) ** 2 + (b.y - w.star.y) ** 2 < 0.3) { w.got = true; w.ev.push({ k: 'star' }); }
    if (w.bell && (b.x - w.bell.x) ** 2 + (b.y - w.bell.y) ** 2 < 0.45) { w.rung = true; w.over = 'win'; w.ev.push({ k: 'ring' }); }
    if (b.y > H + 0.6 || b.x < -0.8 || b.x > W + 0.8) { b.alive = false; w.ev.push({ k: 'gone' }); }
    if (Math.abs(b.x - ox) + Math.abs(b.y - oy) > 0.06 * DT) moving = true;
  }
  // ボールどうし
  for (let i = 0; i < w.balls.length; i++) for (let j = i + 1; j < w.balls.length; j++) {
    const a = w.balls[i], b = w.balls[j];
    if (!a.alive || !b.alive) continue;
    const dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy;
    if (q >= 4 * R * R || q < 1e-9) continue;
    const d = Math.sqrt(q), nx = dx / d, ny = dy / d, lap = (2 * R - d) / 2;
    a.x -= nx * lap; a.y -= ny * lap; b.x += nx * lap; b.y += ny * lap;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn < 0) { const p = 0.95 * vn; a.vx += p * nx; a.vy += p * ny; b.vx -= p * nx; b.vy -= p * ny; if (vn < -0.5) w.ev.push({ k: 'hit', v: -vn }); }
  }
  // ドミノ：はしから じゅんばんに たおれて、さいごに とびらを あけ、となりの ボールを おす
  for (const d of w.dominos) {
    if (!d.dir || d.done) continue;
    moving = true; d.t += DT;
    if (d.t < d.n * 0.11) continue;
    d.done = true; d.box.on = false;
    const end = d.dir > 0 ? d.x1 : d.x0;
    for (const b of w.balls) if (b.alive && (b.x - end) * d.dir > -0.1 && (b.x - end) * d.dir < 1 && b.y > d.y && b.y < d.y + 1) { b.vx = d.dir * 4.5; w.ev.push({ k: 'hit', v: 3 }); }
    if (w.gates.length && w.dominos.every((q) => q.done)) { w.gates.forEach((g) => { g.on = false; }); w.ev.push({ k: 'gate' }); }
    blow(w);
  }
  w.still = moving ? 0 : w.still + DT;
  if (!w.over && (w.still > 0.7 || w.t > LIMIT || w.balls.every((b) => !b.alive))) w.over = w.balls.some((b) => b.main && !b.alive) ? 'fall' : 'stop';
}

// さいごまで うごかす（たしかめ用）
export function simulate(stage, parts, onStep) {
  const w = build(stage, parts);
  while (!w.over) { step(w); onStep?.(w); }
  return w;
}

// 文字を書く部品。ひらがな・カタカナ・漢字・数字など 1 文字なら何でも使える。
//
// const t = createTracer(hostElement, {
//   char: 'あ',
//   mode: 'trace' | 'fade' | 'write',   // なぞる / うすい字 / みないで書く
//   onSuccess: (stageEl) => {},
//   onFail: (reason) => {},             // （なくてもよい）
//   compact: false,                     // （バトル用）メッセージ行を出さない
// });
// t.destroy();   // 画面をはなれるとき
//
// 判定のしくみ：お手本の字と、書いた線を 40×40 のマスに置きかえて
//   ・お手本をどれだけ通ったか（カバー率）
//   ・はみだしが少ないか（正確さ）
// の 2 つを見る。「みないで書く」では、書いた字の 位置と大きさを お手本に そろえてから くらべる。
// 書き順は見ていない（KanjiVG のデータを入れると見られるようになる）。
import { h } from './dom.js';
import * as sound from './sound.js';
import { state } from './storage.js';

const PEN = ['#ff595e', '#ff924c', '#f2a900', '#2fb380', '#1982c4', '#8e5cd9'];
const FONT = (px) => `600 ${px}px "Klee One", "UD Digi Kyokasho N-R", "Yu Mincho", serif`;
const GLYPH_SCALE = 0.78;   // マスに対する字の大きさ
const PEN_SCALE = 0.075;    // マスに対するペンの太さ
let N = 40;                 // 判定のマス目（みないで書くときは こまかく）
// 合格ライン（おうちの方の画面で「やさしい」にすると easy を使う）
// どの だんかいも「書いた字の 位置と大きさを お手本に そろえてから 形を くらべる」＋ 画数。
// はみ出しは お手本から 2 マスまで「中」と みなす（6 さいの 手でも 通るように）。
// なぞる・うすい字 では、だいたい お手本の 上に 書けているかも 見る（ゆるめ）。
const NEED = {
  normal: { cover: 0.7, inside: 0.62 },
  easy: { cover: 0.6, inside: 0.52 },
};
// 同じ字で 2 回 うまくいかなかったら、3 回目からは これだけ ゆるめる（画数も 見ない）
const MERCY = 0.15;
const GUIDE = { trace: '#d9d2e9', fade: 'rgba(217,210,233,.33)', write: null };

export function createTracer(host, { char, mode = 'trace', strokes: expectStrokes = 0, onSuccess, onFail, compact = false, gridN, mercyAfter = 2 }) {
  const GN = gridN || 40;
  let alive = true;
  let size = 0;
  let dpr = 1;
  let drawing = null;
  let finished = false;
  let hintTimer = 0;
  let hintOn = false;
  let guideOff = false;   // かきじゅんの アニメの あいだは お手本を けす

  const guide = h('canvas', { class: 'tracer-guide' });
  const ink = h('canvas', { class: 'tracer-ink' });
  const stamp = h('div', { class: 'tracer-stamp' }, '💮');
  const stage = h('div', { class: 'tracer-stage mode-' + mode }, guide, ink, stamp);
  const msg = h('div', { class: 'tracer-msg' }, startMsg());
  const hintBtn = mode === 'write' ? h('button', { class: 'btn btn-sub', onClick: () => hint() }, '💡 ヒント') : null;
  const actions = h('div', { class: 'tracer-actions' },
    h('button', { class: 'btn btn-sub', onClick: () => clear() }, '🧽 けす'),
    hintBtn,
    h('button', { class: 'btn btn-main', onClick: () => judge() }, '✨ できた！'));
  // マスは box の中で「あいている 場所いっぱいの 正方形」になる（CSS の container で きめる）
  const box = h('div', { class: 'tracer-box' }, stage);
  host.append(h('div', { class: 'tracer' + (compact ? ' compact' : '') }, box, compact ? null : msg, actions));

  function startMsg() {
    return { trace: 'ゆびで なぞってね', fade: 'うすい じを よく みて かいてね', write: 'みないで かいてみよう！' }[mode];
  }

  function glyphPos(g, px) {
    g.font = FONT(px);
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const m = g.measureText(char);
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const hh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    return [(size - w) / 2 + m.actualBoundingBoxLeft, (size - hh) / 2 + m.actualBoundingBoxAscent];
  }

  // マスと お手本をかく（color が null なら お手本なし）
  function drawGuide(color = guideOff ? null : hintOn ? GUIDE.trace : GUIDE[mode]) {
    const g = guide.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#fffdf7';
    g.fillRect(0, 0, size, size);
    g.strokeStyle = '#f4b9b9';
    g.lineWidth = 2;
    g.setLineDash([8, 8]);
    g.beginPath();
    g.moveTo(size / 2, 0); g.lineTo(size / 2, size);
    g.moveTo(0, size / 2); g.lineTo(size, size / 2);
    g.stroke();
    g.setLineDash([]);
    if (!color) return;
    const [x, y] = glyphPos(g, size * GLYPH_SCALE);
    g.fillStyle = color;
    g.fillText(char, x, y);
  }

  function layout() {
    if (!alive) return;
    size = Math.floor(stage.getBoundingClientRect().width);
    if (!size) return;
    lastSize = size;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [guide, ink]) { c.width = size * dpr; c.height = size * dpr; }
    drawGuide();
    clear(true);
  }

  function inkCtx() {
    const g = ink.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = size * PEN_SCALE;
    return g;
  }

  let strokes = 0;
  let fails = 0;
  function clear(silent = false) {
    ink.getContext('2d').clearRect(0, 0, ink.width, ink.height);
    strokes = 0;
    finished = false;
    clearTimeout(hintTimer);
    drawGuide();
    stage.classList.remove('done', 'shake');
    if (!silent) msg.textContent = startMsg();
  }

  // ヒント：おすと お手本が 出たままに なる。もう一度 おすと きえる。
  function hint() {
    hintOn = !hintOn;
    hintBtn?.classList.toggle('on', hintOn);
    if (hintBtn) hintBtn.textContent = hintOn ? '💡 ヒントを けす' : '💡 ヒント';
    if (!finished) drawGuide();
  }

  const pt = (e) => {
    const r = ink.getBoundingClientRect();
    return [((e.clientX - r.left) * size) / r.width, ((e.clientY - r.top) * size) / r.height];
  };

  function seg(a, b, color) {
    const g = inkCtx();
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
  }

  ink.addEventListener('pointerdown', (e) => {
    if (drawing || finished) return;
    e.preventDefault();
    try { ink.setPointerCapture(e.pointerId); } catch { /* テスト用の にせの ゆびなど */ }
    const p = pt(e);
    drawing = { id: e.pointerId, last: p, color: PEN[strokes % PEN.length] };
    strokes++;
    seg(p, [p[0] + 0.1, p[1]], drawing.color);
    msg.textContent = '';
  });
  ink.addEventListener('pointermove', (e) => {
    if (!drawing || e.pointerId !== drawing.id) return;
    const evs = e.getCoalescedEvents?.();
    for (const ev of evs?.length ? evs : [e]) {
      const p = pt(ev);
      seg(drawing.last, p, drawing.color);
      drawing.last = p;
    }
  });
  const end = (e) => { if (drawing && e.pointerId === drawing.id) drawing = null; };
  ink.addEventListener('pointerup', end);
  ink.addEventListener('pointercancel', end);

  // ---------- 判定 ----------
  function grid(canvas) {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(canvas, 0, 0, N, N);
    const d = g.getImageData(0, 0, N, N).data;
    const out = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) out[i] = d[i * 4 + 3] > 50 ? 1 : 0;
    return out;
  }
  function dilate(a) {
    const out = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!a[y * N + x]) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < N && xx >= 0 && xx < N) out[yy * N + xx] = 1;
      }
    }
    return out;
  }
  function glyphMask() {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const [x, y] = glyphPos(g, size * GLYPH_SCALE);
    g.fillStyle = '#000';
    g.fillText(char, x, y);
    return c;
  }
  // 絵の中の 書いてある はんい（css px）
  function bbox(canvas) {
    const R = 120;
    const c = document.createElement('canvas');
    c.width = c.height = R;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(canvas, 0, 0, R, R);
    const d = g.getImageData(0, 0, R, R).data;
    let x0 = R, y0 = R, x1 = -1, y1 = -1;
    for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
      if (d[(y * R + x) * 4 + 3] > 30) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
    if (x1 < 0) return null;
    const k = size / R;
    return { x: x0 * k, y: y0 * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k };
  }
  // 書いた字を お手本の 位置・大きさに そろえる
  function alignedInk(mask) {
    const u = bbox(ink);
    const gb = bbox(mask);
    if (!u || !gb) return ink;
    let sx = gb.w / u.w;
    let sy = gb.h / u.h;
    const small = size * 0.22;
    if (gb.w < small || u.w < small) sx = sy;   // 「一」のように ほそいもの
    if (gb.h < small || u.h < small) sy = sx;
    if (gb.w < small && gb.h < small) sx = sy = 1;
    const dw = u.w * sx, dh = u.h * sy;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d').drawImage(ink, u.x * dpr, u.y * dpr, u.w * dpr, u.h * dpr,
      gb.x + (gb.w - dw) / 2, gb.y + (gb.h - dh) / 2, dw, dh);
    return c;
  }

  function score() {
    N = GN;
    const mask = glyphMask();
    const G = grid(mask);
    const U = grid(alignedInk(mask));
    const raw = grid(ink);
    const Gd = dilate(dilate(G));
    const Ud = dilate(U);
    let gc = 0, uc = 0, rc = 0, cover = 0, inside = 0;
    for (let i = 0; i < N * N; i++) {
      if (G[i]) { gc++; if (Ud[i]) cover++; }
      if (U[i]) { uc++; if (Gd[i]) inside++; }
      if (raw[i]) rc++;
    }
    // お手本の 上に 書けているか（なぞる・うすい字 用）：まんなかの ずれと 大きさの ちがい
    const gb = bbox(mask), ub = bbox(ink);
    let onGuide = true;
    if (gb && ub) {
      const dx = (ub.x + ub.w / 2) - (gb.x + gb.w / 2), dy = (ub.y + ub.h / 2) - (gb.y + gb.h / 2);
      const ratio = Math.max(ub.w, ub.h) / Math.max(gb.w, gb.h);
      onGuide = Math.hypot(dx, dy) <= size * 0.18 && ratio >= 0.55 && ratio <= 1.7;
    }
    return { cover: gc ? cover / gc : 0, inside: uc ? inside / uc : 0, amount: gc ? rc / gc : 0, strokes, onGuide };
  }

  function judge() {
    if (finished) return;
    const s = score();
    const easy = state.settings.writeLevel === 'easy';
    const need = NEED[easy ? 'easy' : 'normal'];
    if (s.amount < 0.25) {
      msg.textContent = mode === 'write' ? 'おおきく かいてみよう！' : 'うすい もじを ゆびで なぞってみよう！';
      nudge();
      onFail?.('empty');
      return;
    }
    // 画数：みないで書くときだけ見る（つなげたり 分けたりは 1 本まで ゆるす）
    // 画数：つなげて へるのは 1 本まで。なぞるときは 指が はなれやすいので ふえるのは 2 本まで
    // （みないで書くときは 1 本まで。画数が 多い字は どちらも +1）
    const extra = expectStrokes >= 8 ? 1 : 0;
    const diff = strokes - expectStrokes;
    const strokeOk = easy || !expectStrokes || (diff >= -(1 + extra) && diff <= (mode === 'write' ? 1 : 2) + extra);
    const posOk = mode === 'write' || s.onGuide;
    const good = s.cover >= need.cover && s.inside >= need.inside && strokeOk && posOk;
    // がんばり救済：2 回 しっぱいしたあとは、おしい字なら 合格に
    // （救済でも 画数が 2 本 以上 たりないもの＝ぐるぐる書き などは 通さない）
    const enoughStrokes = !expectStrokes || diff >= -(1 + extra);
    const mercy = !good && fails >= mercyAfter && posOk && enoughStrokes && s.cover >= need.cover - MERCY && s.inside >= need.inside - MERCY;
    if (good || mercy) {
      finished = true;
      stage.classList.add('done');
      if (mode !== 'trace') drawGuide('rgba(255,107,154,.22)');  // お手本を かさねて 見せる
      msg.textContent = mercy ? 'よく がんばったね！' : 'はなまる！';
      sound.correct();
      onSuccess?.(stage);
    } else {
      if (mode === 'write') {
        msg.textContent = strokeOk ? 'おしい！ おてほんと くらべてみよう' : `${expectStrokes}かくで かけるかな？ おてほんを みてみよう`;
        drawGuide('rgba(255,107,154,.22)');
        clearTimeout(hintTimer);
        // お手本を 見せたあと、書いた線を けして すぐ やりなおせるように
        hintTimer = setTimeout(() => alive && !finished && clear(true), 2500);
      } else {
        msg.textContent = !posOk ? 'うすい もじの うえを なぞってね'
          : !strokeOk ? `${expectStrokes}かくで かけるかな？ もういちど！`
          : s.cover < need.cover ? 'なぞって いない ところが あるよ。もういちど！' : 'ちょっと はみだしちゃった。もういちど！';
      }
      fails++;
      nudge();
      onFail?.('miss');
    }
  }

  function nudge() {
    sound.oops();
    stage.classList.remove('shake');
    void stage.offsetWidth;
    stage.classList.add('shake');
  }

  // マスの 大きさが かわったら（画面の向き・アドレスバーの 出し入れ など）かきなおす
  let rt = 0;
  let lastSize = 0;
  const onResize = () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      const w = Math.floor(stage.getBoundingClientRect().width);
      if (w && w !== lastSize) layout();
    }, 150);
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
  ro?.observe(stage);
  window.addEventListener('resize', onResize);

  document.fonts.load(FONT(100), char).catch(() => {}).finally(() => requestAnimationFrame(layout));

  return {
    clear,
    score,
    hint,
    stage,
    // お手本の字が マスの どこに あるか（マスの 大きさに たいする わりあい）
    glyphBox() {
      if (!size) return null;
      const g = guide.getContext('2d');
      g.save();
      g.font = FONT(size * GLYPH_SCALE);
      const m = g.measureText(char);
      g.restore();
      const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const hh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      return { size, x: (size - w) / 2 / size, y: (size - hh) / 2 / size, w: w / size, h: hh / size };
    },
    showGuide(on) { guideOff = !on; if (!finished && size) drawGuide(); },
    // 判定の しくみを 目で たしかめる用
    debug: () => { const m = glyphMask(); return { mask: m, aligned: alignedInk(m), glyph: bbox(m), ink: bbox(ink) }; },
    destroy() {
      alive = false;
      clearTimeout(rt);
      clearTimeout(hintTimer);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    },
  };
}

// にほんちず：県を タッチすると とびだして、けんちょうの ある まちと プチじょうほうが 出る。
//   japan              … じゆうに たんけん
//   japan/at/23        … 愛知県を ひらいた ところから（sado … さどがしま）
//   japan/book         … スタンプちょう
//   japan/find         … さがして クイズ（地図の 上で 県を さがす）
//   japan/puzzle       … パズル（地方を えらぶ）、japan/puzzle/kanto … かんとうの パズル
import { L } from '../lines.js';
import { PREFS, PLACES, SADO, BY_CODE, REGIONS, EASY, officeOf } from '../data/japan.js';
import { partnerOf } from '../core/partner.js';
import { monsterSVG } from '../core/monster-art.js';
import { pick, shuffle } from '../core/util.js';
import { PRAISE } from '../config.js';

const STAMPS = 5;        // スタンプ 5 こごとに
const STAMP_STARS = 3;   // ⭐ 3 こ
const SADO_STARS = 3;    // とくべつな しまを みつけたとき
const ALL_STARS = 10;    // 47 ぜんぶ みつけたとき
const QUIZ = 5;
const FAT = 12;          // クイズで 指の ずれを ゆるす 広さ（px）
const HOME = '13';       // あいぼうは とうきょうから とびたつ

const store = (ctx) => { const p = ctx.progress('japan'); p.found ??= {}; p.plays ??= 0; p.puzzle ??= {}; return p; };
const countOf = (p) => PREFS.filter((c) => p.found[c.code]).length;      // さどがしまは 数えない
const regionOf = (id) => REGIONS.find((r) => r.id === id);

// 地図は この画面を ひらいたときに はじめて 読みこむ
const engine = () => import('../core/japan-map.js');

// はじめて みつけた ときに しるしを つけて、もらえる ごほうびを かえす
function discover(ctx, code) {
  const p = store(ctx);
  if (p.found[code]) return null;
  p.found[code] = 1; ctx.save();
  if (code === 'sado') return { stars: SADO_STARS, sado: true };
  const n = countOf(p), reg = BY_CODE[code].region;
  return {
    stars: (n % STAMPS ? 0 : STAMP_STARS) + (n === PREFS.length ? ALL_STARS : 0),
    five: n % STAMPS === 0,
    region: PREFS.every((c) => c.region !== reg || p.found[c.code]) ? regionOf(reg) : null,
    all: n === PREFS.length,
  };
}

// ================= たんけん =================
function explore(body, ctx, startAt) {
  const { h } = ctx;
  const p = store(ctx);
  body.classList.add('globe-body', 'jp-body');
  const host = h('div', { class: 'jp-host' });
  const side = h('div', { class: 'globe-side' });
  const count = h('b');
  const nextStar = h('span');
  const sadoMark = h('em');
  const meter = h('button', { class: 'globe-meter', onClick: () => ctx.go('japan/book') }, '📖 ', count, h('small', {}, ` / ${PREFS.length}`), sadoMark, nextStar);
  const hello = h('div', { class: 'globe-hello' }, h('span', {}, '👆'), 'すきな ところを タッチ！');
  const tools = h('div', { class: 'globe-tools' },
    h('button', { class: 'gbtn go', onClick: () => random() }, h('i', {}, '🎲'), 'どこに いく？'),
    h('button', { class: 'gbtn find', onClick: () => ctx.go('japan/find') }, h('i', {}, '🔍'), 'さがして クイズ'),
    h('button', { class: 'gbtn flags', onClick: () => ctx.go('japan/puzzle') }, h('i', {}, '🧩'), 'パズル'));
  const zoom = h('div', { class: 'globe-zoom' },
    h('button', { 'aria-label': 'おおきく', onClick: () => g?.zoomBy(1.7) }, '＋'),
    h('button', { 'aria-label': 'ちいさく', onClick: () => g?.zoomBy(1 / 1.7) }, '－'));
  body.append(host, meter, hello, zoom, tools, side);

  let g = null, alive = true, open = null, busy = false, core = null;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));
  const wide = () => body.clientWidth > body.clientHeight;
  const layout = () => g?.setArea(!open ? (wide() ? { x: 0, y: 0, w: 1, h: 1 } : { x: 0, y: 0.06, w: 1, h: 0.8 })
    : wide() ? { x: 0.06, y: 0, w: 0.46, h: 1 } : { x: 0, y: 0.07, w: 1, h: 0.35 });
  const refresh = () => {
    const n = countOf(p);
    count.textContent = n;
    sadoMark.textContent = p.found.sado ? ` ＋ ${SADO.emoji[0]}` : '';
    nextStar.textContent = n >= PREFS.length ? ' 👑' : `　あと ${STAMPS - (n % STAMPS)}こで ⭐${STAMP_STARS}`;
  };
  refresh();

  function close() {
    if (!open) return;
    open = null;
    ctx.speak('');
    side.replaceChildren(); side.classList.remove('on');
    layout(); g.select(null); g.home(500); g.showMon(true);
    tools.classList.remove('hide'); zoom.classList.remove('hide');
  }

  async function show(code) {
    if (busy) return;
    hello.classList.add('hide'); tools.classList.add('hide'); zoom.classList.add('hide');
    const same = open === code;
    open = code;
    ctx.sound.pop();
    layout(); g.select(code);
    card(BY_CODE[code], discover(ctx, code));
    if (same) return;
    ctx.sound.whoosh(0.8);
    await g.hop(code, 380);
    if (!alive || open !== code) return;
    g.showMon(false);
    g.flyTo(code);
  }

  function card(c, prize) {
    const reg = regionOf(c.region), sado = c === SADO;
    let k = 0;
    const text = h('p', { class: 'gc-fact' });
    const mon = h('div', { class: 'gc-mon', html: monsterSVG(partnerOf(ctx.state).spec) });
    const jump = () => mon.animate([{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-6deg)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
    const [office] = officeOf(c.code);
    const intro = sado ? L.japanSadoOf : L.japanCap(office, c.cap);
    const fact = (withName, tail = []) => {
      text.textContent = c.facts[k].text; jump();
      return ctx.speak([withName && L.country(c.name), withName && intro, c.facts[k].text, ...tail]);
    };
    const el = h('div', { class: 'globe-card jp-card' + (sado ? ' sado' : ''), style: `--rc:${sado ? '#ff5fa2' : reg.color}` },
      h('button', { class: 'gc-close', 'aria-label': 'とじる', onClick: close }, '✕'),
      h('div', { class: 'gc-emoji' }, c.emoji.map((e, i) => h('span', { style: `--i:${i}` }, e))),
      h('div', { class: 'gc-head' },
        h('div', { class: 'gc-name' }, c.name),
        h('div', { class: 'jp-kanji' }, c.kanji),
        h('div', { class: 'gc-chips' },
          h('span', { class: 'chip reg' }, sado ? '🌟 とくべつな しま' : `${reg.icon} ${reg.name}`),
          h('span', { class: 'chip' }, sado ? '🍚 にいがたけんの しま' : `🏛️ ${office}：${c.cap}`))),
      h('div', { class: 'gc-say' }, mon, text),
      h('div', { class: 'gc-btns' },
        h('button', { class: 'btn btn-sub small', 'aria-label': 'もういちど きく', onClick: () => fact(true) }, '🔊'),
        c.facts.length > 1 ? h('button', { class: 'btn btn-main small', onClick: () => { k = (k + 1) % c.facts.length; fact(false); } }, '💡 もっと！') : null));
    side.replaceChildren(el); side.classList.add('on');

    const tail = [];
    if (prize) {
      later(() => {
        g.setPins(Object.keys(p.found)); refresh();
        if (!el.isConnected) return;
        el.append(h('div', { class: 'gc-stamp' }, h('b', {}, sado ? 'とくべつ' : 'はじめて'), sado ? 'スタンプ！' : 'みつけた！'));
        ctx.sound.stamp();
        meter.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 350 });
      }, 1300);
      if (prize.sado) tail.push(L.japanSado);
      if (prize.all) tail.push(L.japanAll);
      else if (prize.region) tail.push(L.globeRegion(prize.region.name));
      else if (prize.five) tail.push(L.globeStamp);
      if (prize.stars) later(() => ctx.addStars(prize.stars, el.isConnected ? el : null), 1900);
      if (prize.region || prize.sado || prize.all) later(() => { ctx.celebrate(prize.all ? 160 : 80); ctx.sound.fanfare(); }, 2000);
    }
    fact(true, tail);
  }

  // さいころ：あいぼうが ぴょんぴょん とんで、とまった ところへ
  async function random() {
    if (busy || !g) return;
    busy = true; g.lock(true);
    hello.classList.add('hide'); tools.classList.add('hide');
    const rest = PLACES.filter((c) => !p.found[c.code]);     // まだの ところを 出やすく
    const goal = pick(rest.length ? rest : PLACES);
    ctx.speak(L.globeSpin);
    await g.home(300);
    const way = shuffle(PREFS.filter((c) => c !== goal)).slice(0, 6);
    for (const [i, c] of way.entries()) {
      if (!alive) return;
      ctx.sound.pop();
      await g.hop(c.code, 230 + i * 35);
    }
    if (!alive) return;
    busy = false; g.lock(false);
    show(goal.code);
  }

  engine().then((m) => {
    if (!alive) return;
    core = m;
    g = core.createMap(host, { onPick: show, onSea: () => { ctx.sound.pop(); if (open) close(); } });
    if (new URLSearchParams(location.search).has('debug')) window.__japan = g;
    g.setPins(Object.keys(p.found));
    layout();
    g.start();
    g.setMon(monsterSVG(partnerOf(ctx.state).spec), HOME);
    if (startAt && BY_CODE[startAt]) show(startAt);
    else ctx.speak(L.japanHi);
  }).catch((e) => console.error(e));
  const onSize = () => layout();
  addEventListener('resize', onSize);
  return () => { alive = false; timers.forEach(clearTimeout); removeEventListener('resize', onSize); g?.destroy(); };
}

// ================= スタンプちょう =================
function book(body, ctx) {
  const { h } = ctx;
  const p = store(ctx);
  let alive = true;
  engine().then((m) => {
    if (!alive) return;
    const cell = (c) => {
      const got = p.found[c.code];
      return h('button', { class: 'stamp-cell jp-cell' + (got ? ' got' : ''), onClick: () => ctx.go('japan/at/' + c.code) },
        h('span', { class: 'jp-shape' }, h('span', { html: m.shapeSVG(c.code, got ? m.colorOf(c.code) : '#ded5e6') }), h('i', {}, got ? c.emoji[0] : '？')),
        h('span', { class: 'stamp-name' }, c.name));
    };
    body.append(h('div', { class: 'globe-book' },
      h('section', { style: '--rc:#ff5fa2' }, h('h2', {}, '🌟 とくべつな しま', p.found.sado ? '👑' : ''), h('div', { class: 'stamp-grid jp-special' }, cell(SADO))),
      REGIONS.map((r) => {
        const list = PREFS.filter((c) => c.region === r.id);
        const n = list.filter((c) => p.found[c.code]).length;
        return h('section', { style: `--rc:${r.color}` },
          h('h2', {}, `${r.icon} ${r.name}`, h('span', {}, `${n} / ${list.length}`), n === list.length ? '👑' : ''),
          h('div', { class: 'stamp-grid' }, list.map(cell)));
      })));
  });
  return () => { alive = false; };
}

// クイズ・パズルの おわりの 画面
function result(body, ctx, { title, stars, size, again, say, party, later }) {
  const { h } = ctx;
  body.classList.remove('globe-body', 'jp-body');
  const row = h('div', { class: 'result-stars' }, Array.from({ length: size }, (_, k) => h('span', { class: k < stars ? 'rs on' : 'rs' }, '★')));
  body.replaceChildren(h('div', { class: 'result' },
    h('div', { class: 'result-title' }, title), row,
    h('div', { class: 'result-actions' },
      h('button', { class: 'btn btn-main', onClick: again }, '🔁 もういっかい'),
      h('button', { class: 'btn btn-sub', onClick: () => ctx.back() }, '◀ もどる'))));
  ctx.sound.fanfare();
  if (party) ctx.celebrate();
  ctx.speak(say);
  return row;
}

// ================= さがして クイズ =================
function find(body, ctx) {
  const { h } = ctx;
  const p = store(ctx);
  body.classList.add('globe-body', 'jp-body');
  const host = h('div', { class: 'jp-host' });
  const bar = h('div', { class: 'find-bar' });
  const say = h('div', { class: 'find-say' });
  body.append(host, bar, say);
  let g = null, alive = true, i = 0, score = 0, miss = 0, locked = true, target = null, gift = 0;
  const praise = [], timers = {};
  const later = (fn, ms, key = 'main') => { clearTimeout(timers[key]); timers[key] = setTimeout(() => alive && fn(), ms); };
  const list = shuffle(EASY.slice(0, Math.min(EASY.length, 12 + p.plays * 3))).slice(0, QUIZ);

  const ask = () => ctx.speak([L.country(BY_CODE[target].name), L.globeWhere]);
  function next() {
    if (i >= QUIZ) return finish();
    target = list[i]; miss = 0; locked = false;
    g.select(null); g.hint(null); g.home(500);
    say.classList.remove('on');
    const c = BY_CODE[target];
    bar.replaceChildren(
      h('div', { class: 'quiz-dots' }, list.map((_, k) => h('span', { class: k < i ? 'dot done' : k === i ? 'dot now' : 'dot' }))),
      h('div', { class: 'find-q' }, h('span', { class: 'jp-q-emoji' }, c.emoji[0]),
        h('div', {}, h('b', {}, c.name), h('span', {}, 'は どこかな？')),
        h('button', { class: 'btn-say', 'aria-label': 'もういちど きく', onClick: ask }, '🔊'),
        h('button', { class: 'btn-say', 'aria-label': 'ヒント', onClick: hint }, '💡')));
    bar.animate([{ transform: 'translateY(-120%)' }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.3,1.5,.5,1)' });
    later(ask, 350);
  }
  function hint() {
    if (locked) return;
    miss = Math.max(miss, 1);
    g.select(null); g.hint(target);
    g.flyTo(target, { fill: 0.22 });
    ctx.speak(L.globeHint);
  }
  function bubble(text, ok) {
    say.textContent = text; say.className = 'find-say on ' + (ok ? 'ok' : 'ng');
    say.animate([{ scale: 0.6 }, { scale: 1 }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  }
  function onPick(code, at) {
    if (locked) return;
    if (code !== target && code !== 'sado' && g.gapTo(target, at) < FAT) code = target;     // 小さい県は 指が 少し ずれても よい
    const c = BY_CODE[code];
    if (code === target) {
      locked = true;
      if (!miss) score++;
      g.hint(null); g.select(code);
      ctx.sound.correct(); ctx.celebrate(30);
      const prize = discover(ctx, code);
      if (prize) { gift += prize.stars; if (prize.sado) praise.push(L.japanSado); if (prize.all) praise.push(L.japanAll); else if (prize.region) praise.push(L.globeRegion(prize.region.name)); }
      g.flyTo(code, { fill: 0.4 });
      bubble(`⭕ ${c.name}！`, true);
      ctx.speak([pick(PRAISE), L.country(c.name)]);
      later(() => { i++; next(); }, 3000);
    } else {
      // 新潟県を さがしていて 佐渡島を さわったときは、おしい（まちがいに しない）
      if (!(target === '15' && code === 'sado')) miss++;
      ctx.sound.oops();
      bubble(`そこは ${c.name} だよ`, false);
      ctx.speak([L.globeThatIs, L.country(c.name)]);
      if (miss >= 2) later(hint, 2400);
    }
  }
  function finish() {
    p.plays++; ctx.save();
    g.destroy(); g = null;
    const perfect = score === QUIZ;
    const row = result(body, ctx, {
      title: perfect ? 'ぜんもん せいかい！' : 'よく がんばったね！', stars: score, size: QUIZ, party: perfect || praise.length,
      say: [perfect ? L.roundPerfect : L.roundScore(score), ...praise], again: () => ctx.go('japan/find', { replace: true }),
    });
    if (score + gift) later(() => ctx.addStars(score + gift, row), 700);
  }

  engine().then((m) => {
    if (!alive) return;
    g = m.createMap(host, { onPick });
    if (new URLSearchParams(location.search).has('debug')) { window.__japan = g; window.__target = () => target; }
    g.setMarks({ pins: false, names: false });
    g.setArea(body.clientWidth > body.clientHeight ? { x: 0, y: 0.17, w: 1, h: 0.83 } : { x: 0, y: 0.12, w: 1, h: 0.84 });
    g.start();
    next();
  }).catch((e) => console.error(e));
  return () => { alive = false; Object.values(timers).forEach(clearTimeout); g?.destroy(); };
}

// ================= パズル =================
function puzzleMenu(body, ctx) {
  const { h } = ctx;
  const p = store(ctx);
  let alive = true;
  engine().then((m) => {
    if (!alive) return;
    body.append(h('div', { class: 'jp-menu' }, REGIONS.map((r) => {
      const list = PREFS.filter((c) => c.region === r.id && c.code !== '47');
      const b = list.map((c) => m.boxFor(c.code)).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]);
      const svg = `<svg viewBox="${b[0]} ${b[1]} ${b[2] - b[0]} ${b[3] - b[1]}">${list.map((c) => m.shapeSVG(c.code, m.colorOf(c.code), 'stroke="#fff" stroke-width="7"').replace(/<\/?svg[^>]*>/g, '')).join('')}</svg>`;
      const n = piecesOf(r.id).length;
      return h('button', { class: 'jp-pz-card', style: `--rc:${r.color}`, onClick: () => ctx.go('japan/puzzle/' + r.id) },
        h('span', { class: 'jp-pz-map', html: svg }), h('b', { class: r.name.length > 7 ? 's' : '' }, r.name), h('small', {}, `🧩 ${n}ピース`), p.puzzle[r.id] ? h('i', {}, '👑') : null);
    })));
    ctx.speak(L.japanPuzzleHi);
  });
  return () => { alive = false; };
}
const piecesOf = (id) => PLACES.filter((c) => c.region === id);

function puzzle(body, ctx, id) {
  const { h } = ctx;
  const p = store(ctx);
  body.classList.add('globe-body', 'jp-body');
  const board = h('div', { class: 'jp-board' });
  const tray = h('div', { class: 'jp-tray' });
  const name = h('div', { class: 'jp-tray-name' });
  const left = h('div', { class: 'jp-tray-left' });
  body.append(board, tray);
  tray.append(name, left);
  let alive = true, i = 0, clean = 0, m = null, cur = null, s = 1, ox = 0, oy = 0;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));
  const list = shuffle(piecesOf(id));
  const done = new Set();
  const geo = {};
  const boxOf = (rs) => rs.flat().reduce((a, [x, y]) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)], [1e9, 1e9, -1e9, -1e9]);

  function prepare() {
    for (const c of PLACES) {
      let rs = m.ringsOf(c.code);
      if (c.code === '47') rs = rs.filter((r) => r[0][0] > 680).map((r) => r.map(([x, y]) => [x + 60, y + 2540]));   // 沖縄本島を 九州の よこへ
      if (c.code === '46') rs = rs.filter((r) => r[0][1] > 1000);     // 奄美は のぞく
      if (c.code === '13') rs = rs.slice(0, 1);                       // 伊豆諸島は のぞく
      geo[c.code] = { from: rs, box: boxOf(rs) };
    }
  }
  const canvas = h('canvas', { class: 'jp-crisp' });
  board.append(canvas);
  const DPR = Math.min(2, devicePixelRatio || 1);
  function fit() {
    const W = board.clientWidth, H = board.clientHeight, b = boxOf(list.map((c) => { const q = geo[c.code].box; return [[q[0], q[1]], [q[2], q[3]]]; }));
    const big = Math.max(...list.map((c) => geo[c.code].box[2] - geo[c.code].box[0])), tall = Math.max(...list.map((c) => geo[c.code].box[3] - geo[c.code].box[1]));
    s = Math.min((W - 36) / (b[2] - b[0]), (H - 36) / (b[3] - b[1]), (tray.clientWidth - 20) / big, (tray.clientHeight - 90) / tall);
    ox = (W - (b[2] + b[0]) * s) / 2; oy = (H - (b[3] + b[1]) * s) / 2;
    const bw = body.clientWidth, bh = body.clientHeight;      // まわりの 県は トレイの うしろまで かく
    canvas.width = bw * DPR; canvas.height = bh * DPR;
    canvas.style.width = `${bw}px`; canvas.style.height = `${bh}px`;
    draw();
  }
  function draw() {
    const c = canvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height);
    c.setTransform(s * DPR, 0, 0, s * DPR, ox * DPR, oy * DPR);
    c.lineJoin = 'round';
    for (const q of PLACES) {
      const mine = q.region === id, g = geo[q.code];
      if (!mine && q.code === '47') continue;
      const path = new Path2D();
      for (const r of g.from) { r.forEach(([x, y], k) => path[k ? 'lineTo' : 'moveTo'](x, y)); path.closePath(); }
      const ok = done.has(q.code);
      c.fillStyle = !mine ? 'rgba(255,255,255,.45)' : ok ? m.colorOf(q.code) : '#5d86a8';
      c.fill(path);
      c.lineWidth = (mine ? 2.5 : 1.2) / s; c.strokeStyle = mine ? '#fff' : 'rgba(255,255,255,.8)';
      c.stroke(path);
    }
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000';
    for (const q of list) {
      if (!done.has(q.code)) continue;
      const [a, b, x, y] = geo[q.code].box, mid = q.code === '47' ? [(a + x) / 2, (b + y) / 2, 50] : m.middleOf(q.code);
      c.font = `${Math.max(14, Math.min(46, mid[2] * s * 1.2))}px sans-serif`;
      c.fillText(q.emoji[0], mid[0] * s + ox, mid[1] * s + oy);
    }
  }
  const spot = (code) => { const [a, b, c, d] = geo[code].box; return [(a + c) / 2 * s + ox, (b + d) / 2 * s + oy]; };

  function deal() {
    if (i >= list.length) return finish();
    const c = list[i];
    name.textContent = c.name;
    left.textContent = `🧩 あと ${list.length - i}`;
    const el = m.pieceCanvas(c.code, s, { ...geo[c.code], depth: 5, border: 3 });
    el.className = 'jp-piece';
    const [w, hh] = el.size;
    el.style.width = `${w}px`; el.style.height = `${hh}px`;
    const wrap = h('div', { class: 'jp-hand', style: `min-width:${Math.max(96, w)}px;min-height:${Math.max(96, hh)}px` }, el);
    body.append(wrap);
    // トレイの まん中に おく。x, y は 指で うごかした ぶん
    const b0 = body.getBoundingClientRect(), t = tray.getBoundingClientRect();
    const hx = t.left - b0.left + t.width / 2, hy = t.top - b0.top + (t.height + 34) / 2;
    let x = 0, y = 0, from = null, miss = 0, fixed = false;
    const place = () => { wrap.style.transform = `translate(${hx + x}px,${hy + y}px) translate(-50%,-50%)`; };
    place();
    el.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    const glide = (nx, ny, ms) => {
      const a = wrap.style.transform; x = nx; y = ny; place();
      return wrap.animate([{ transform: a }, { transform: wrap.style.transform }], { duration: ms, easing: 'cubic-bezier(.3,1.2,.5,1)' }).finished.catch(() => {});
    };
    wrap.addEventListener('pointerdown', (e) => { if (fixed || from) return; from = { id: e.pointerId, x: e.clientX - x, y: e.clientY - y }; try { wrap.setPointerCapture(e.pointerId); } catch { /* ためし */ } ctx.sound.pop(); });
    wrap.addEventListener('pointermove', (e) => { if (from?.id !== e.pointerId) return; x = e.clientX - from.x; y = e.clientY - from.y; place(); });
    const drop = async (e) => {
      if (from?.id !== e.pointerId) return;
      from = null;
      const r = board.getBoundingClientRect(), [sx, sy] = spot(c.code);
      const gx = r.left - b0.left + sx - hx, gy = r.top - b0.top + sy - hy, far = Math.hypot(x - gx, y - gy);
      if (far < Math.max(46, Math.min(w, hh) * 0.4)) {
        fixed = true;
        await glide(gx, gy + 2, 160);
        if (!alive) return;
        done.add(c.code); draw(); wrap.remove(); blink?.remove();
        if (!miss) clean++;
        ctx.sound.correct(); ctx.speak([pick(PRAISE), L.country(c.name)]);
        i++;
        later(deal, i < list.length ? 1100 : 1700);
        if (i >= list.length) { ctx.celebrate(60); name.textContent = 'かんせい！'; left.textContent = '🎉'; }
      } else if (Math.hypot(x, y) > 40) {
        miss++;
        ctx.sound.oops();
        glide(0, 0, 320);
        if (miss >= 2) showHole(c.code);
      } else glide(0, 0, 160);
    };
    wrap.addEventListener('pointerup', drop);
    wrap.addEventListener('pointercancel', drop);
    cur = { code: c.code, wrap, goal: () => { const r = board.getBoundingClientRect(), [sx, sy] = spot(c.code); return [r.left + sx, r.top + sy]; } };
    if (i) later(() => !fixed && ctx.speak(L.country(c.name)), 250); else ctx.speak([L.japanPuzzleGo, L.country(c.name)]);
  }
  // 2 かい まちがえたら、はめる ところが ピカピカ する
  let blink = null;
  function showHole(code) {
    blink?.remove();
    const el = blink = m.pieceCanvas(code, s, { ...geo[code], fill: '#fff', line: '#ff3d7f', depth: 0, border: 3 });
    const [sx, sy] = spot(code);
    el.className = 'jp-hole';
    el.style.cssText = `width:${el.size[0]}px;height:${el.size[1]}px;left:${sx - el.size[0] / 2}px;top:${sy - el.size[1] / 2}px`;
    board.append(el);
    el.animate([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], { duration: 850, iterations: 6 }).onfinish = () => el.remove();
  }
  function finish() {
    p.puzzle[id] = 1; ctx.save();
    ro.disconnect();
    const stars = Math.max(1, Math.round((clean / list.length) * 5));
    const row = result(body, ctx, { title: 'パズル かんせい！', stars, size: 5, party: true, say: L.japanPuzzleDone, again: () => ctx.go('japan/puzzle/' + id, { replace: true }) });
    later(() => ctx.addStars(stars, row), 700);
  }
  let size = '';
  const ro = new ResizeObserver(() => {
    const now = `${body.clientWidth}x${body.clientHeight}`;
    if (!m || !alive || now === size) return;
    size = now;
    fit();
    if (cur && !done.has(cur.code) && cur.wrap.isConnected) { cur.wrap.remove(); deal(); }   // 向きを かえたら 手もとの ピースも 作りなおす
  });

  engine().then((mod) => {
    if (!alive) return;
    m = mod; prepare();
    size = `${body.clientWidth}x${body.clientHeight}`;
    fit(); ro.observe(body); deal();
    if (new URLSearchParams(location.search).has('debug')) window.__puzzle = () => cur;
  }).catch((e) => console.error(e));
  return () => { alive = false; timers.forEach(clearTimeout); ro.disconnect(); };
}

export default {
  id: 'japan',
  title: 'にほんちず',
  icon: '🗾',
  color: '#ef6a3a',
  badge: (ctx) => `${PREFS.filter((c) => ctx.progress('japan').found?.[c.code]).length} / ${PREFS.length}`,

  mount(body, ctx, [mode, arg]) {
    if (mode === 'book') return book(body, ctx);
    if (mode === 'find') return find(body, ctx);
    if (mode === 'puzzle') return regionOf(arg) ? puzzle(body, ctx, arg) : puzzleMenu(body, ctx);
    return explore(body, ctx, mode === 'at' ? arg : null);
  },
};

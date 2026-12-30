// ちきゅうぎ：くるくる まわして、国を タッチすると とびだして、こっきと プチじょうほうが 出る。
//   globe              … じゆうに たんけん
//   globe/at/fr        … フランスを ひらいた ところから
//   globe/book         … スタンプちょう（みつけた国の こっき）
//   globe/find         … さがして クイズ（ちきゅうぎの 上で 国を さがす）
//   globe/flags        … こっき クイズ
import { L } from '../lines.js';
import { COUNTRIES, BY_CODE, REGIONS, FAMOUS, LOOKALIKE, NO_FLAG, flagUrl } from '../data/countries.js';
import { choiceQuiz } from '../core/quiz.js';
import { partnerOf } from '../core/partner.js';
import { monsterSVG } from '../core/monster-art.js';
import { pick, shuffle } from '../core/util.js';
import { PRAISE } from '../config.js';

const STAMPS = 5;        // スタンプ 5 こごとに
const STAMP_STARS = 3;   // ⭐ 3 こ
const QUIZ = 5;
const HOME = 'jp';       // ひこうきは にほんから とびたつ

const store = (ctx) => { const p = ctx.progress('globe'); p.found ??= {}; p.plays ??= 0; return p; };
const regionOf = (id) => REGIONS.find((r) => r.id === id);
const flag = (h, code, cls = '') => (NO_FLAG.has(code)
  ? h('span', { class: 'flag none ' + cls }, BY_CODE[code].emoji[0])
  : h('img', { class: 'flag ' + cls, src: flagUrl(code), alt: '', draggable: 'false' }));

// 地図の データは 大きいので、この画面を ひらいたときに はじめて 読みこむ
const engine = () => import('../core/globe3d.js');

function noGlobe(body, ctx) {
  body.replaceChildren(ctx.h('div', { class: 'empty' },
    ctx.h('div', { class: 'empty-icon' }, '🌍'),
    ctx.h('div', { class: 'empty-title' }, 'この きかいでは ちきゅうぎが うごかないみたい'),
    ctx.h('button', { class: 'btn btn-main', onClick: () => ctx.go('globe/book', { replace: true }) }, '📖 スタンプちょう')));
}

// ひらひら ゆれる こっき。かるさ優先（still）のときは、なみうった形を 1 回だけ 描く
function wavingFlag(canvas, img, alive, still) {
  const x = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, pad = H * 0.1, N = 55;
  const t0 = performance.now();
  let last = -99;
  const paint = (t) => {
    x.clearRect(0, 0, W, H);
    const sw = img.naturalWidth / N, dw = W / N;
    for (let i = 0; i < N; i++) {
      const k = i / N, a = Math.sin(k * 7 - t * 3.4), y = a * pad * 0.8 * (0.25 + k * 0.75);
      x.drawImage(img, i * sw, 0, sw, img.naturalHeight, i * dw, pad + y, dw + 1, H - pad * 2);
      const s = Math.cos(k * 7 - t * 3.4) * 0.2 * (0.3 + k);
      x.fillStyle = s > 0 ? `rgba(255,255,255,${s})` : `rgba(0,0,30,${-s})`;
      x.fillRect(i * dw, pad + y, dw + 1, H - pad * 2);
    }
  };
  const go = () => {
    if (!alive()) return;
    if (still) { paint(0.4); return; }
    (function draw(now) {
      if (!alive()) return;
      requestAnimationFrame(draw);
      if (now - last < 30) return;
      last = now; paint((now - t0) / 1000);
    })(performance.now());
  };
  img.decode().then(go, () => {});
}

// ================= たんけん =================
function explore(body, ctx, startAt) {
  const { h } = ctx;
  const p = store(ctx);
  body.classList.add('globe-body');
  const host = h('div', { class: 'globe-host' });
  const side = h('div', { class: 'globe-side' });
  const count = h('b');
  const nextStar = h('span');
  const meter = h('button', { class: 'globe-meter', onClick: () => ctx.go('globe/book') }, '📖 ', count, h('small', {}, ` / ${COUNTRIES.length}`), nextStar);
  const hello = h('div', { class: 'globe-hello' }, h('span', {}, '👆'), 'くるくる まわして、くにを タッチ！');
  const tools = h('div', { class: 'globe-tools' },
    h('button', { class: 'gbtn go', onClick: () => random() }, h('i', {}, '🎲'), 'どこに いく？'),
    h('button', { class: 'gbtn find', onClick: () => ctx.go('globe/find') }, h('i', {}, '🔍'), 'さがして クイズ'),
    h('button', { class: 'gbtn flags', onClick: () => ctx.go('globe/flags') }, h('i', {}, '🚩'), 'こっき クイズ'));
  const zoom = h('div', { class: 'globe-zoom' },
    h('button', { 'aria-label': 'おおきく', onClick: () => g?.zoomBy(1.7) }, '＋'),
    h('button', { 'aria-label': 'ちいさく', onClick: () => g?.zoomBy(1 / 1.7) }, '－'));
  body.append(host, meter, hello, zoom, tools, side);

  let g = null, alive = true, open = null, from = HOME, busy = false, far = null;
  const wide = () => host.clientWidth > host.clientHeight * 1.12;
  const layout = (now) => {
    if (!g) return;
    if (!open) g.setLayout(wide() ? { x: 0.5, y: 0.5, r: 0.44 } : { x: 0.5, y: 0.46, r: 0.46 }, now);
    else g.setLayout(wide() ? { x: 0.3, y: 0.5, r: 0.42 } : { x: 0.5, y: 0.25, r: 0.4 }, now);
  };
  const refresh = () => {
    const n = Object.keys(p.found).length;
    count.textContent = n;
    nextStar.textContent = n >= COUNTRIES.length ? ' 👑' : `　あと ${STAMPS - (n % STAMPS)}こで ⭐${STAMP_STARS}`;
  };
  refresh();

  function close() {
    if (!open) return;
    open = null;
    ctx.speak('');
    side.replaceChildren(); side.classList.remove('on');
    g.select(null); g.home(); layout();
    tools.classList.remove('hide');
  }

  async function show(code, at) {
    if (busy) return;
    const c = BY_CODE[code];
    hello.classList.add('hide');
    const first = !p.found[code];
    const same = open === code;
    open = code;
    ctx.sound.pop();
    if (from !== code) { g.arc(from, code); ctx.sound.whoosh(1.1); }
    from = code;
    g.select(code); layout();
    tools.classList.add('hide');
    if (!same) g.flyTo(code, { at });
    card(c, first);
  }

  function card(c, first) {
    body.classList.toggle('lite', far.isLite());
    const reg = regionOf(c.region);
    let k = 0;
    const text = h('p', { class: 'gc-fact' });
    const mon = h('div', { class: 'gc-mon', html: monsterSVG(partnerOf(ctx.state).spec) });
    const jump = () => mon.animate([{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-6deg)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
    const fact = (withName, tail = []) => { text.textContent = c.facts[k].text; jump(); return ctx.speak([withName && L.country(c.name), c.facts[k].text, ...tail]); };
    const cv = h('canvas', { class: 'gc-flag', width: 440, height: 340 });
    const hours = c.code === HOME ? null : Math.max(1, Math.round(far.distanceKm(HOME, c.code) / 850 + 0.5));
    const el = h('div', { class: 'globe-card', style: `--rc:${reg.color}` },
      h('button', { class: 'gc-close', 'aria-label': 'とじる', onClick: close }, '✕'),
      h('div', { class: 'gc-top' },
        NO_FLAG.has(c.code) ? h('div', { class: 'gc-flag none' }, c.emoji[0]) : cv,
        h('div', { class: 'gc-head' },
          h('div', { class: 'gc-name' + (c.name.length > 13 ? ' xs' : c.name.length > 8 ? ' s' : '') }, c.name),
          h('div', { class: 'gc-chips' },
            h('span', { class: 'chip reg' }, `${reg.icon} ${reg.name}`),
            h('span', { class: 'chip' }, hours ? `✈️ にほんから やく ${hours}じかん` : '🏠 きみは ここに いるよ')))),
      h('div', { class: 'gc-emoji' }, c.emoji.map((e, i) => h('span', { style: `--i:${i}` }, e))),
      h('div', { class: 'gc-say' }, mon, text),
      h('div', { class: 'gc-btns' },
        h('button', { class: 'btn btn-sub small', 'aria-label': 'もういちど きく', onClick: () => fact(true) }, '🔊'),
        c.hello ? h('button', { class: 'btn btn-sub small', onClick: () => { text.replaceChildren('「こんにちは」は ', h('b', {}, `${c.hello}！`)); jump(); ctx.speak(L.country(c.hello)); } }, '👋 あいさつ') : null,
        c.facts.length > 1 ? h('button', { class: 'btn btn-main small', onClick: () => { k = (k + 1) % c.facts.length; fact(false); } }, '💡 もっと！') : null));
    side.replaceChildren(el); side.classList.add('on');
    if (!NO_FLAG.has(c.code)) wavingFlag(cv, far.flagImage(c.code), () => alive && open === c.code && el.isConnected, far.isLite());

    const tail = [];
    if (first) {
      p.found[c.code] = 1; ctx.save();
      const n = Object.keys(p.found).length;
      const all = COUNTRIES.filter((x) => x.region === c.region);
      const regionDone = all.every((x) => p.found[x.code]);
      setTimeout(() => {
        if (!alive) return;
        g.setPins(Object.keys(p.found)); refresh();
        if (!el.isConnected) return;
        el.append(h('div', { class: 'gc-stamp' }, h('b', {}, 'はじめて'), 'みつけた！'));
        ctx.sound.stamp();
        meter.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 350 });
      }, 750);
      if (n % STAMPS === 0) { tail.push(L.globeStamp); setTimeout(() => { ctx.addStars(STAMP_STARS, alive ? el : null); }, 1500); }
      if (regionDone && all.length > 1) { tail.push(L.globeRegion(reg.name)); setTimeout(() => { ctx.celebrate(120); ctx.sound.fanfare(); }, 1600); }
    }
    fact(true, tail);
  }

  async function random() {
    if (busy || !g) return;
    busy = true;
    hello.classList.add('hide'); tools.classList.add('hide');
    // まだ みつけていない国を 出やすく
    const rest = COUNTRIES.filter((c) => !p.found[c.code] && c.code !== from);
    const famous = rest.filter((c) => FAMOUS.includes(c.code));
    const c = pick(famous.length && Math.random() < 0.5 ? famous : rest.length ? rest : COUNTRIES);
    ctx.speak(L.globeSpin);
    ctx.sound.whoosh(3);
    await g.flyTo(c.code, { spins: 3 });
    busy = false;
    if (alive) show(c.code);
  }

  engine().then((m) => {
    if (!alive) return;
    far = m; body.classList.toggle('lite', m.isLite());
    g = m.createGlobe(host, { onPick: show, onSea: () => { ctx.sound.pop(); if (open) close(); } });
    if (!g) return noGlobe(body, ctx);
    if (new URLSearchParams(location.search).has('debug')) window.__globe = g;
    g.setPins(Object.keys(p.found));
    layout(true);
    if (startAt && BY_CODE[startAt]) { const q = m.placeOf(startAt); g.look(q.lon - 40, 15); from = startAt === HOME ? 'us' : HOME; show(startAt); }
    else { g.look(-60, 20); g.flyTo(HOME, { zoom: 1, dur: 2.2 }); ctx.sound.whoosh(1.6); ctx.speak(L.globeHi); }
  }).catch((e) => { console.error(e); if (alive) noGlobe(body, ctx); });
  const onSize = () => layout();
  addEventListener('resize', onSize);
  return () => { alive = false; removeEventListener('resize', onSize); g?.destroy(); };
}

// ================= スタンプちょう =================
function book(body, ctx) {
  const { h } = ctx;
  const p = store(ctx);
  body.append(h('div', { class: 'globe-book' }, REGIONS.map((r) => {
    const list = COUNTRIES.filter((c) => c.region === r.id);
    const n = list.filter((c) => p.found[c.code]).length;
    return h('section', { style: `--rc:${r.color}` },
      h('h2', {}, `${r.icon} ${r.name}`, h('span', {}, `${n} / ${list.length}`), n === list.length ? '👑' : ''),
      h('div', { class: 'stamp-grid' }, list.map((c) => {
        const got = p.found[c.code];
        return h('button', { class: 'stamp-cell' + (got ? ' got' : ''), onClick: () => ctx.go('globe/at/' + c.code) },
          got ? flag(h, c.code) : h('span', { class: 'flag q' }, '？'),
          h('span', { class: 'stamp-name' + (c.name.length > 9 ? ' s' : '') }, c.name));
      })));
  })));
  body.querySelectorAll('.stamp-cell img').forEach((i) => { i.loading = 'lazy'; });
}

// ================= さがして クイズ =================
function find(body, ctx) {
  const { h } = ctx;
  const p = store(ctx);
  body.classList.add('globe-body');
  const host = h('div', { class: 'globe-host' });
  const bar = h('div', { class: 'find-bar' });
  const say = h('div', { class: 'find-say' });
  body.append(host, bar, say);
  let g = null, alive = true, i = 0, score = 0, miss = 0, locked = true, target = null, list = [], timer = 0;
  const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(() => alive && fn(), ms); };

  function start() {
    i = 0; score = 0;
    list = shuffle(FAMOUS.slice(0, Math.min(FAMOUS.length, 14 + p.plays * 3))).slice(0, QUIZ);
    next();
  }
  const ask = () => ctx.speak([L.country(BY_CODE[target].name), L.globeWhere]);
  function next() {
    if (i >= QUIZ) return finish();
    target = list[i]; miss = 0; locked = false;
    g.select(null); g.hint(null); g.setMarks({ pins: false, names: false }); g.home();
    say.classList.remove('on');
    bar.replaceChildren(
      h('div', { class: 'quiz-dots' }, list.map((_, k) => h('span', { class: k < i ? 'dot done' : k === i ? 'dot now' : 'dot' }))),
      h('div', { class: 'find-q' }, flag(h, target),
        h('div', {}, h('b', {}, BY_CODE[target].name), h('span', {}, 'は どこかな？')),
        h('button', { class: 'btn-say', 'aria-label': 'もういちど きく', onClick: ask }, '🔊'),
        h('button', { class: 'btn-say', 'aria-label': 'ヒント', onClick: hint }, '💡')));
    bar.animate([{ transform: 'translateY(-120%)' }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.3,1.5,.5,1)' });
    later(ask, 350);
  }
  function hint() {
    if (locked) return;
    miss = Math.max(miss, 1);
    g.hint(target);
    g.flyTo(target, { zoom: 1.25 });
    ctx.speak(L.globeHint);
  }
  function bubble(text, ok) {
    say.textContent = text; say.className = 'find-say on ' + (ok ? 'ok' : 'ng');
    say.animate([{ scale: 0.6 }, { scale: 1 }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  }
  function onPick(code, at) {
    if (locked) return;
    const c = BY_CODE[code];
    g.select(code);
    if (code === target) {
      locked = true;
      if (!miss) score++;
      g.hint(null); g.setMarks({ pins: true });
      ctx.sound.correct(); ctx.celebrate(30);
      p.found[code] = 1; ctx.save(); g.setPins(Object.keys(p.found));
      g.flyTo(code, { at });
      bubble(`⭕ ${c.name}！`, true);
      ctx.speak([pick(PRAISE), L.country(c.name)]);
      later(() => { i++; next(); }, 3000);
    } else {
      miss++;
      ctx.sound.oops();
      bubble(`そこは ${c.name} だよ`, false);
      ctx.speak([L.globeThatIs, L.country(c.name)]);
      if (miss >= 2) later(hint, 2400);
    }
  }
  function finish() {
    p.plays++; ctx.save();
    g.destroy(); g = null;
    body.classList.remove('globe-body');
    const row = h('div', { class: 'result-stars' }, list.map((_, k) => h('span', { class: k < score ? 'rs on' : 'rs' }, '★')));
    const perfect = score === QUIZ;
    body.replaceChildren(h('div', { class: 'result' },
      h('div', { class: 'result-title' }, perfect ? 'ぜんもん せいかい！' : 'よく がんばったね！'), row,
      h('div', { class: 'result-actions' },
        h('button', { class: 'btn btn-main', onClick: () => ctx.go('globe/find', { replace: true }) }, '🔁 もういっかい'),
        h('button', { class: 'btn btn-sub', onClick: () => ctx.back() }, '◀ もどる'))));
    ctx.sound.fanfare();
    if (perfect) ctx.celebrate();
    ctx.speak(perfect ? L.roundPerfect : L.roundScore(score));
    if (score) later(() => ctx.addStars(score, row), 700);
  }

  engine().then((m) => {
    if (!alive) return;
    g = m.createGlobe(host, { onPick });
    if (!g) return noGlobe(body, ctx);
    if (new URLSearchParams(location.search).has('debug')) window.__globe = g;
    g.setLayout({ x: 0.5, y: 0.56, r: 0.41 }, true);
    g.look(60, 20);
    start();
  }).catch((e) => { console.error(e); if (alive) noGlobe(body, ctx); });
  return () => { alive = false; clearTimeout(timer); g?.destroy(); };
}

// ================= こっき クイズ =================
function flagQuiz(body, ctx) {
  const { h } = ctx;
  const p = store(ctx);
  const known = Object.keys(p.found).filter((c) => !FAMOUS.includes(c));
  const pool = [...FAMOUS.slice(0, Math.min(FAMOUS.length, 18 + p.plays * 3)), ...known].filter((c) => !NO_FLAG.has(c));
  const order = shuffle(pool);
  const alike = (a, b) => LOOKALIKE.some((g) => g.includes(a) && g.includes(b));
  return choiceQuiz(body, ctx, {
    make: (i) => {
      const code = order[i % order.length], c = BY_CODE[code];
      const others = [];
      for (const o of shuffle(pool)) { if (others.length === 2) break; if (o !== code && !alike(o, code) && !others.some((x) => alike(x, o))) others.push(o); }
      return {
        prompt: h('div', { class: 'flag-q' }, h('div', { class: 'flag-q-emoji' }, c.emoji.join(' ')), h('div', { class: 'flag-q-name' }, c.name)),
        say: [L.country(c.name), L.globeFlagQ],
        choiceClass: 'flags',
        choices: shuffle([code, ...others]).map((o) => ({ label: flag(h, o), correct: o === code })),
      };
    },
    onFinish: () => { p.plays++; ctx.save(); },
    onExit: () => ctx.back(),
  });
}

export default {
  id: 'globe',
  title: 'ちきゅうぎ',
  icon: '🌍',
  color: '#14a8c4',
  wide: true,
  badge: (ctx) => `${Object.keys(ctx.progress('globe').found || {}).length} / ${COUNTRIES.length}`,

  mount(body, ctx, [mode, arg]) {
    if (mode === 'book') return book(body, ctx);
    if (mode === 'find') return find(body, ctx);
    if (mode === 'flags') return flagQuiz(body, ctx);
    return explore(body, ctx, mode === 'at' ? arg : null);
  },
};

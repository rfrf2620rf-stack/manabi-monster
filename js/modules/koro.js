// ころころ そうち：さか・ばね・せんぷうき・ドミノを おいて、ボールを ベルまで ころがす
//   koro            … ステージを えらぶ
//   koro/bane-3     … あそぶ
//   koro/free-1     … じゆうに つくる（3 つまで のこせる）
// ステージは data/koro.js、うごきの 計算は core/koro-physics.js、絵は core/koro-art.js
import { L } from '../lines.js';
import { WORLDS, ALL, NAMES } from '../data/koro.js';
import { W, H, R, DT, TURNS, build, step, blocked } from '../core/koro-physics.js';
import { ART, BALL, FLOOR, BLOCK } from '../core/koro-art.js';
import { partnerOf } from '../core/partner.js';
import { monsterSVG } from '../core/monster-art.js';

const CLEAR_STARS = 2, STAR_STARS = 1, WORLD_STARS = 3;
const OPEN_AT = 3;       // まえの ばしょを なんめん クリアしたら つぎが ひらくか
const SPEED = 0.72;      // すこし ゆっくり うごかして、目で おえるように
const FREE_MAX = 24, FREE_DAY = 3;
const FREE_KINDS = { r: 9, b: 9, s: 6, f: 4, d: 5, o: 4, x: 12, D: 1, W: 1, w: 1 };
const span = (k) => ('rbd'.includes(k) ? 2 : 1);
const cells = (p) => Array.from({ length: span(p[0]) }, (_, i) => `${p[1] + i},${p[2]}`);

const store = (ctx) => { const p = ctx.progress('koro'); p.clear ??= {}; p.star ??= {}; p.free ??= {}; return p; };
const cleared = (p, w) => w.stages.filter((s) => p.clear[s.id]).length;
const worldOpen = (p, i) => i === 0 || cleared(p, WORLDS[i - 1]) >= OPEN_AT;
const stageOpen = (p, s) => worldOpen(p, WORLDS.indexOf(s.world)) && (s.no === 0 || p.clear[s.world.stages[s.no - 1].id]);

// ================= ステージを えらぶ =================
function menu(body, ctx) {
  const { h } = ctx, p = store(ctx);
  const next = ALL.find((s) => !p.clear[s.id] && stageOpen(p, s));
  const total = Object.keys(p.clear).length;
  body.append(h('div', { class: 'tk-menu kr-menu' },
    h('section', { class: 'tk-world kr-free', style: '--w:#e5588a' },
      h('h2', {}, h('i', {}, '🛠️'), 'じゆうに つくる'),
      h('div', { class: 'tk-stages' }, [1, 2, 3].map((n) => h('button', { class: 'tk-stage' + (p.free[n] ? ' got' : ''), 'aria-label': `じゆうに つくる ${n}`, onClick: () => ctx.go('koro/free-' + n) }, `${n}`)))),
    WORLDS.map((w, wi) => {
      const open = worldOpen(p, wi), n = cleared(p, w);
      return h('section', { class: 'tk-world' + (open ? '' : ' locked'), style: `--w:${w.color}` },
        h('h2', {}, h('i', {}, w.icon), w.name, h('span', {}, n === w.stages.length ? '👑' : `${n} / ${w.stages.length}`)),
        open ? null : h('p', { class: 'tk-lock' }, `🔒 まえの ばしょで あと ${OPEN_AT - cleared(p, WORLDS[wi - 1])}こ クリアすると ひらくよ`),
        h('div', { class: 'tk-stages' }, w.stages.map((s) => {
          const ok = stageOpen(p, s);
          return h('button', { class: `tk-stage${p.clear[s.id] ? ' got' : ''}${s === next ? ' next' : ''}`, disabled: !ok, 'aria-label': `${w.name} ${s.no + 1}`, onClick: () => ctx.go('koro/' + s.id) },
            p.clear[s.id] ? h('span', { class: 'tk-prize' }, '🔔') : ok ? s.no + 1 : '🔒', p.star[s.id] ? h('b', { class: 'tk-crown' }, '⭐') : null);
        })));
    })));
  if (total) body.querySelector('.tk-stage.next')?.closest('section').scrollIntoView({ block: 'center' });
  else ctx.speak(L.koroHi);
}

// ================= あそぶ（stage が null なら じゆうに つくる） =================
function play(body, ctx, stage, slot) {
  const { h } = ctx, p = store(ctx), free = !stage;
  const color = free ? '#e5588a' : stage.world.color;
  const first = [['S', 1, 0, 0], ['G', 9, 5, 0]];
  let items = free ? (p.free[slot] || [...first, ['r', 1, 2, 0]]).map((q) => [...q]) : [];
  let trash = null, hints = stage?.no === 0 && !p.clear[stage.id] ? 1 : 0, fails = 0;
  let alive = true, running = false, world = null, raf = 0, hold = null, chosen = null, timers = [];
  const tray = free ? FREE_KINDS : stage.tray;
  const later = (f, ms) => timers.push(setTimeout(() => alive && f(), ms));
  body.classList.add('tk-body', 'kr-body'); body.style.setProperty('--w', color);

  // いまの おきかたを 計算の 部品に わたせる 形に する
  function current(list = items) {
    if (!free) return [stage, list];
    const g = Array.from({ length: H }, () => Array(W).fill('.'));
    const sign = { S: 'S', G: 'G', o: 'b', x: '#', D: 'D', W: 'W', w: 'w', d: 'd' };
    for (const q of list) if (sign[q[0]]) for (let i = 0; i < span(q[0]); i++) g[q[2]][q[1] + i] = sign[q[0]];
    return [{ map: g.map((r) => r.join('')) }, list.filter((q) => 'rbsf'.includes(q[0]))];
  }
  const left = (k) => (tray[k] || 0) - items.filter((q) => q[0] === k).length;
  const base = free ? new Set() : blocked(stage.map);
  if (!free) stage.fix.forEach((f) => cells(f).forEach((c) => base.add(c)));
  const fits = (q) => {
    const used = new Set(base); items.forEach((o) => cells(o).forEach((c) => used.add(c)));
    return q[1] >= 0 && q[2] >= 0 && q[2] < H && q[1] + span(q[0]) <= W && cells(q).every((c) => !used.has(c));
  };

  // ---------- ばめん ----------
  const box = (x, y, n) => `left:${x / W * 100}%;top:${y / H * 100}%;width:${n / W * 100}%`;
  const piece = (q, cls = '') => h('div', { class: `kr-it k-${q[0] === '*' ? 'star' : q[0]} ${cls}`, style: box(q[1], q[2], span(q[0])), html: ART[q[0]](q[3] || 0) });
  const layer = h('div', { class: 'kr-layer' }), ballLayer = h('div', { class: 'kr-layer' }), shade = h('div', { class: 'kr-layer' });
  const trail = h('div', { class: 'kr-layer kr-trail' });
  const board = h('div', { class: 'kr-board' }, layer, trail, ballLayer, shade);
  const say = h('div', { class: 'tk-say' });
  const tell = (text) => { say.textContent = text; say.className = 'tk-say on'; };
  const hush = () => { say.className = 'tk-say'; };
  let balls = [], springs = [], starEl = null, bellEl = null;
  function draw() {
    const [st, parts] = current(), els = [];
    springs = [];
    if (!free) {
      st.map.forEach((row, y) => [...row].forEach((c, x) => {
        if ((c === '#' || c === '_') && row[x - 1] !== c) {
          let e = x; while (row[e] === c) e++;
          els.push(h('div', { class: 'kr-it' + (c === '_' && y === H - 1 ? ' low' : ''), style: box(x, y, e - x), html: (c === '#' ? BLOCK : FLOOR)(e - x) }));
        }
        if (c === 'd' && (row.slice(0, x).match(/d*$/)[0].length % 2 === 0)) {   // ドミノは 2 ますずつ（あまりは 半分だけ 見せる）
          const half = row[x + 1] !== 'd', el = piece(['d', x, y]);
          if (half) el.classList.add('half');
          el.dataset.x = x; el.dataset.y = y; els.push(el);
        }
        if (c === 'b') els.push(h('div', { class: 'kr-it', style: box(x, y, 1), html: FLOOR(1) }));
        if ('GSDWw*'.includes(c)) els.push(piece([c, x, y]));
      }));
      stage.fix.forEach((f) => els.push(piece(f)));
      stage.ans.slice(0, hints).filter((a) => !items.some((q) => q.join() === a.join())).forEach((a) => els.push(piece(a, 'ghost')));
    }
    items.forEach((q) => {
      const el = piece(q, 'mine');
      if (q[0] === 'o') el.innerHTML = FLOOR(1);
      if (q[0] === 'd') { el.dataset.x = q[1]; el.dataset.y = q[2]; }
      if (q === hold?.item) el.classList.add('held');
      els.push(el);
    });
    layer.replaceChildren(...els);
    starEl = layer.querySelector('.k-star'); bellEl = layer.querySelector('.k-G');
    const ss = [...(st.fix || []), ...parts].filter((q) => q[0] === 's');   // build() と 同じ 順番
    const all = [...layer.querySelectorAll('.k-s:not(.ghost)')]; springs = ss.map((_, i) => all[i]);
    world = build(st, parts);
    balls = world.balls.map((b) => h('div', { class: 'kr-ball', html: BALL(b.main) }));
    ballLayer.replaceChildren(...balls); place();
    chips.forEach((c) => { const n = left(c.k); c.num.textContent = free ? '' : `×${n}`; c.el.classList.toggle('empty', n <= 0); c.el.classList.toggle('on', chosen === c.k); });
    go.replaceChildren(h('i', {}, running ? '■' : '▶'), running ? 'とめる' : 'スタート');
    go.classList.toggle('want', !free && !running && fails === 0 && Object.keys(tray).every((k) => left(k) <= 0));
    wipe.textContent = trash ? '↩️' : '🗑️'; wipe.disabled = running || (!trash && items.length <= (free ? 2 : 0));
    body.classList.toggle('running', running);
  }
  const unit = () => board.clientWidth / W;
  function place() {
    const u = unit();
    world.balls.forEach((b, i) => { balls[i].style.transform = `translate(${(b.x - R) * u}px, ${(b.y - R) * u}px) rotate(${b.a}rad)`; balls[i].style.opacity = b.alive ? 1 : 0; });
  }
  function changed() {
    trash = null; hush(); trail.replaceChildren();
    if (free) { p.free[slot] = items.map((q) => [...q]); ctx.save(); }
    draw();
  }

  // ---------- 部品を もつ・はこぶ・おく ----------
  const chips = Object.keys(tray).map((k) => {
    const num = h('b', {}), el = h('button', { class: 'kr-chip', 'aria-label': NAMES[k][0] }, h('span', { class: span(k) === 2 ? 'two' : '', html: ART[k](0) }), h('small', {}, k === 'w' ? 'でぐち' : NAMES[k][0]), num);
    el.addEventListener('pointerdown', (e) => {
      if (running) stop();
      if (left(k) <= 0 || (free && items.length >= FREE_MAX)) { ctx.sound.oops(); return; }
      ctx.speak(L.koroName(NAMES[k][0])); ctx.sound.tap();
      grab(e, [k, 0, 0, 0], null);
    });
    return { k, el, num };
  });
  function grab(e, q, item) {
    e.preventDefault();
    const u = unit();
    hold = { q: [...q], item, x0: e.clientX, y0: e.clientY, moved: false, id: e.pointerId, lift: e.pointerType === 'mouse' ? 0 : 0.75, spot: null };
    hold.el = h('div', { class: 'kr-drag', style: `width:${span(q[0]) * u}px;height:${u}px`, html: ART[q[0]](q[3]) });
    hold.r = body.getBoundingClientRect();
  }
  function drag(e) {
    if (!hold || e.pointerId !== hold.id) return;
    if (!hold.moved) {
      if (Math.hypot(e.clientX - hold.x0, e.clientY - hold.y0) < 10) return;
      hold.moved = true; chosen = null; body.append(hold.el);
      if (hold.item) { items = items.filter((o) => o !== hold.item); draw(); } else draw();
    }
    const u = unit(), b = board.getBoundingClientRect(), n = span(hold.q[0]);
    const cx = e.clientX, cy = e.clientY - hold.lift * u;
    hold.el.style.transform = `translate(${cx - hold.r.left - n * u / 2}px, ${cy - hold.r.top - u / 2}px)`;
    const x = Math.round((cx - b.left) / u - n / 2), y = Math.floor((cy - b.top) / u);
    const inside = cx > b.left - u / 2 && cx < b.right + u / 2 && cy > b.top - u / 2 && cy < b.bottom + u / 2;
    const q = [hold.q[0], Math.max(0, Math.min(W - n, x)), Math.max(0, Math.min(H - 1, y)), hold.q[3]];
    const key = inside ? q.join() : '';
    if (key === hold.key) return;
    hold.key = key; hold.inside = inside; hold.spot = inside && fits(q) ? q : null;
    shade.replaceChildren(...(inside ? [piece(q, hold.spot ? 'spot' : 'spot ng')] : []));
  }
  function drop(e) {
    if (!hold || e.pointerId !== hold.id) return;
    const { item, moved, spot, inside, q, el } = hold; hold = null;
    el.remove(); shade.replaceChildren();
    if (e.type === 'pointercancel') { if (moved && item) items.push(item); draw(); return; }
    if (!moved) {
      if (item) {   // トンと すると むきが かわる
        if ((TURNS[item[0]] || 1) > 1) { item[3] = (item[3] + 1) % TURNS[item[0]]; ctx.sound.pop(); changed(); }
      } else { chosen = chosen === q[0] ? null : q[0]; draw(); }   // トンと えらんで、ばんめんを トンと しても おける
      return;
    }
    if (spot) { items.push(spot); ctx.sound.pop(); changed(); return; }
    if (item && (inside || 'SG'.includes(item[0]))) { items.push(item); ctx.sound.oops(); draw(); return; }
    if (inside) { ctx.sound.oops(); tell(L.koroHere); ctx.speak(L.koroHere); draw(); return; }
    if (item) { ctx.sound.whoosh(0.3); changed(); } else draw();   // ばんめんの そとへ すてる
  }
  board.addEventListener('pointerdown', (e) => {
    if (hold) return;
    if (running) { stop(); return; }
    const b = board.getBoundingClientRect(), u = unit(), x = Math.floor((e.clientX - b.left) / u), y = Math.floor((e.clientY - b.top) / u);
    const item = items.findLast ? items.findLast((q) => cells(q).includes(`${x},${y}`)) : [...items].reverse().find((q) => cells(q).includes(`${x},${y}`));
    if (item) { chosen = null; grab(e, item, item); return; }
    if (!chosen) return;
    const q = [[chosen, x, y, 0], [chosen, x - 1, y, 0]].slice(0, span(chosen)).find(fits);
    if (!q) { ctx.sound.oops(); return; }
    items.push(q); if (left(chosen) <= 0) chosen = null;
    ctx.sound.pop(); changed();
  });
  addEventListener('pointermove', drag); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

  // ---------- うごかす ----------
  const go = h('button', { class: 'tk-go', onClick: () => (running ? stop() : start()) });
  const wipe = h('button', { class: 'tk-tool', 'aria-label': 'ぜんぶ かたづける', onClick: () => {
    if (trash) { items = trash; changed(); return; }
    const old = items; items = free ? items.filter((q) => 'SG'.includes(q[0])) : []; changed(); trash = old; draw();
  } }, '🗑️');
  const lamp = free ? null : h('button', { class: 'tk-tool', 'aria-label': 'ヒント', onClick: () => {
    if (running) stop();
    hints = Math.min(stage.ans.length, hints + 1); lamp.classList.remove('want'); hush(); draw(); ctx.speak(L.koroHint);
  } }, '💡');
  function stop() { cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = []; running = false; hush(); draw(); }
  function start() {
    chosen = null; hush(); trail.replaceChildren(); lamp?.classList.remove('want');
    running = true; draw(); ctx.speak(''); ctx.sound.tap();
    const dots = []; let last = performance.now(), acc = 0, n = 0, hitAt = 0;
    const frame = (now) => {
      if (!alive || !running) return;
      acc += Math.min(0.05, (now - last) / 1000) * SPEED; last = now;
      while (acc >= DT && !world.over) {
        acc -= DT; step(world);
        if (n++ % 22 === 0 && world.balls[0]?.alive) dots.push([world.balls[0].x, world.balls[0].y]);
      }
      place();
      for (const e of world.ev.splice(0)) {
        if (e.k === 'hit' && now - hitAt > 70) { hitAt = now; ctx.sound.knock(e.v); }
        if (e.k === 'boing') { ctx.sound.boing(); springs[e.i]?.querySelector('.kr-plate').animate([{ transform: 'translateY(22px)' }, { transform: 'translateY(-14px)' }, { transform: 'none' }], { duration: 380 }); }
        if (e.k === 'warp') ctx.sound.whoosh(0.5);
        if (e.k === 'star') { ctx.sound.star(); starEl?.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(2)', opacity: 0 }], { duration: 400, fill: 'forwards' }); }
        if (e.k === 'gate') { ctx.sound.stamp(); layer.querySelectorAll('.kr-gate').forEach((g) => g.classList.add('open')); }
        if (e.k === 'domino') topple(world.dominos[e.i]);
      }
      if (!world.over) { raf = requestAnimationFrame(frame); return; }
      if (world.over === 'win') win(); else lose(world.over, dots);
    };
    later(() => { last = performance.now(); raf = requestAnimationFrame(frame); }, 250);
  }
  function topple(d) {
    layer.querySelectorAll('.k-d').forEach((el) => {
      if (+el.dataset.y !== d.y || +el.dataset.x < d.x0 || +el.dataset.x >= d.x1) return;
      el.querySelectorAll('.kr-dm').forEach((m) => {
        const at = +el.dataset.x + (+m.dataset.i + 0.5) / 3; if (at > d.x1) return;
        m.style.transformOrigin = d.dir > 0 ? '100% 100%' : '0% 100%';
        const ms = ((d.dir > 0 ? at - d.x0 : d.x1 - at) * 3 * 0.11 / SPEED) * 1000;
        m.style.transition = `transform .22s ${Math.round(ms - 50)}ms ease-in`; m.style.transform = `rotate(${d.dir * 72}deg)`;
        later(() => ctx.sound.clack(), ms);
      });
    });
  }
  // うまく いかなかった：ボールの とおった あとを のこして、どこを なおすか 見えるように する
  function lose(why, dots) {
    fails++;
    const line = { fall: L.koroFall, stop: L.koroStop, loop: L.koroLoop }[why];
    ctx.sound.oops(); tell(line); ctx.speak(line);
    trail.replaceChildren(...dots.filter(([, y]) => y < H).map(([x, y]) => h('i', { style: `left:${x / W * 100}%;top:${y / H * 100}%` })));
    later(() => { running = false; draw(); if (!free && fails >= 2 && hints < stage.ans.length) lamp.classList.add('want'); later(hush, 1500); }, 1100);
  }
  function win() {
    bellEl?.classList.add('ring'); [0, 260, 520].forEach((ms) => later(() => ctx.sound.ding(), ms));
    later(() => ctx.sound.fanfare(), 750);
    const today = new Date().toDateString();
    let n = 0, done = false, got = world.got;
    if (free) {
      if (p.day?.d !== today) p.day = { d: today, n: 0 };
      if (p.day.n < FREE_DAY) { p.day.n++; n = 1; }
    } else {
      const fresh = !p.clear[stage.id], newStar = got && !p.star[stage.id];
      p.clear[stage.id] = 1; if (got) p.star[stage.id] = 1;
      done = fresh && cleared(p, stage.world) === stage.world.stages.length;
      n = (fresh ? CLEAR_STARS : 0) + (newStar ? STAR_STARS : 0) + (done ? WORLD_STARS : 0);
    }
    ctx.save(); ctx.celebrate(done ? 120 : 40);
    const next = free ? null : ALL[ALL.indexOf(stage) + 1];
    const again = () => { card.remove(); stop(); };
    const star = free ? null : h('div', { class: 'tk-winstar' }, got ? '⭐ ほしも とれた！' : 'ほしを とおる みちも あるかな？');
    const card = h('div', { class: 'tk-win' }, h('div', { class: 'tk-wincard' },
      h('div', { class: 'kr-winmon', html: monsterSVG(partnerOf(ctx.state).spec) }),
      h('div', { class: 'tk-winname' }, '🔔 ベルが なった！'), star,
      h('div', { class: 'result-actions' },
        h('button', { class: 'btn btn-sub', onClick: () => ctx.go('koro', { replace: true }) }, '🗺️ ばしょ'),
        h('button', { class: 'btn ' + (free ? 'btn-main' : 'btn-sub'), onClick: again }, free ? '🛠️ つづける' : '🔁 もういちど'),
        next && stageOpen(p, next) ? h('button', { class: 'btn btn-main', onClick: () => ctx.go('koro/' + next.id, { replace: true }) }, 'つぎへ ▶') : null)));
    later(() => {
      body.append(card);
      ctx.speak([free ? L.koroFreeWin : L.koroWin, !free && got ? L.koroStar : null, done ? L.koroWorld(stage.world.name) : null].filter(Boolean));
      if (n) later(() => ctx.addStars(n, card.querySelector('.tk-winname')), 900);
    }, 1500);
  }

  body.append(h('div', { class: 'kr-play' + (free ? ' free' : '') },
    h('div', { class: 'kr-scene' }, board, say),
    h('div', { class: 'kr-side' },
      h('div', { class: 'kr-label' }, free ? `🛠️ ${slot}` : `${stage.world.icon} ${stage.no + 1}`),
      h('div', { class: 'kr-tray' }, chips.map((c) => c.el)),
      h('div', { class: 'kr-btns' }, wipe, lamp), go)));
  draw();
  const size = new ResizeObserver(() => { if (!running) place(); }); size.observe(board);
  ctx.speak(free ? L.koroFree : stage.no === 0 ? L.koroLead(stage.world.lead) : stage.id === 'saka-3' ? L.koroTurn : L.koroGo);
  return () => {
    alive = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); size.disconnect();
    removeEventListener('pointermove', drag); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop);
  };
}

export default {
  id: 'koro',
  title: 'ころころ そうち',
  icon: '🎢',
  color: '#d9489b',
  wide: true,
  badge: (ctx) => `${Object.keys(ctx.progress('koro').clear || {}).length} / ${ALL.length}`,
  mount(body, ctx, [id = '']) {
    const s = ALL.find((q) => q.id === id), f = id.match(/^free-([123])$/);
    return s ? play(body, ctx, s) : f ? play(body, ctx, null, +f[1]) : menu(body, ctx);
  },
};

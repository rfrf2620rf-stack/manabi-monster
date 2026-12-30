// たからさがし：やじるしの カードを ならべて、あいぼうを たからばこまで つれていく（プログラミングの はじめの いっぽ）
//   takara              … ばしょと ステージを えらぶ
//   takara/kinzan-3     … あそぶ
// ステージは data/takara.js、きまりは core/takara-rules.js、絵は core/takara-art.js
import { L } from '../lines.js';
import { WORLDS, ALL, DIRS, isLoop, hasJump } from '../data/takara.js';
import { parse, run, solve, slotsOf } from '../core/takara-rules.js';
import { WALL, HOLE, GEM, KEY, DOOR, CHEST, CHEST_OPEN, SADO, arrow } from '../core/takara-art.js';
import { partnerOf } from '../core/partner.js';
import { monsterSVG } from '../core/monster-art.js';

const CLEAR_STARS = 2;   // はじめて クリア
const BEST_STARS = 1;    // はじめて いちばん みじかい みちで クリア
const WORLD_STARS = 3;   // ばしょを ぜんぶ クリア
const OPEN_AT = 4;       // まえの ばしょを なんめん クリアしたら つぎが ひらくか

const store = (ctx) => { const p = ctx.progress('takara'); p.clear ??= {}; p.best ??= {}; return p; };
const cleared = (p, w) => w.stages.filter((s) => p.clear[s.id]).length;
const worldOpen = (p, i) => i === 0 || cleared(p, WORLDS[i - 1]) >= OPEN_AT;
const stageOpen = (p, s) => worldOpen(p, WORLDS.indexOf(s.world)) && (s.no === 0 || p.clear[s.world.stages[s.no - 1].id]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ================= ステージを えらぶ =================
function menu(body, ctx) {
  const { h } = ctx, p = store(ctx);
  const next = ALL.find((s) => !p.clear[s.id] && stageOpen(p, s));
  const sections = WORLDS.map((w, wi) => {
    const open = worldOpen(p, wi), n = cleared(p, w);
    const isle = w.id === 'kinzan' || w.id === 'umi';
    return h('section', { class: 'tk-world' + (open ? '' : ' locked'), style: `--w:${w.color}` },
      isle ? h('div', { class: 'tk-isle', html: `<svg><path d="${SADO}"/></svg>` }) : null,
      h('h2', {}, h('i', {}, w.icon), w.name, h('span', {}, n === w.stages.length ? '👑' : `${n} / ${w.stages.length}`)),
      open ? null : h('p', { class: 'tk-lock' }, `🔒 まえの ばしょで あと ${OPEN_AT - cleared(p, WORLDS[wi - 1])}こ みつけると ひらくよ`),
      h('div', { class: 'tk-stages' }, w.stages.map((s) => {
        const ok = stageOpen(p, s), got = p.clear[s.id];
        return h('button', { class: `tk-stage${got ? ' got' : ''}${s === next ? ' next' : ''}`, disabled: !ok, 'aria-label': `${w.name} ${s.no + 1}`, onClick: () => ctx.go('takara/' + s.id) },
          got ? h('span', { class: 'tk-prize' }, s.emoji) : h('span', { class: 'tk-no' }, ok ? s.no + 1 : '🔒'),
          p.best[s.id] ? h('b', { class: 'tk-crown' }, '👑') : null);
      })));
  });
  const total = Object.keys(p.clear).length;
  body.append(h('div', { class: 'tk-menu' },
    h('div', { class: 'tk-total' }, h('span', { html: CHEST }), 'みつけた たから', h('b', {}, total), ` / ${ALL.length}`), sections));
  body.querySelectorAll('.tk-isle svg').forEach((v) => { const b = v.firstChild.getBBox(); v.setAttribute('viewBox', `${b.x} ${b.y} ${b.width} ${b.height}`); });
  body.querySelector('.tk-stage.next')?.closest('section').scrollIntoView({ block: 'center' });
  if (!total) ctx.speak(L.takaraHi);
}

// ================= あそぶ =================
function play(body, ctx, stage) {
  const { h } = ctx, p = store(ctx), w = stage.world;
  const m = parse(stage), best = solve(stage), slots = slotsOf(stage, best), loop = isLoop(stage), jump = hasJump(stage);
  let alive = true, prog = [], cur = 0, running = 0, fails = 0, bad = -1, hinted = false;
  let guide = stage.no === 0 && !p.clear[stage.id];   // ばしょの さいしょの 面は、つぎに おす カードを ひからせる
  body.classList.add('tk-body'); body.style.setProperty('--w', w.color);

  // ---------- ばめん ----------
  const pos = (x, y) => `left:${x / m.W * 100}%;top:${y / m.H * 100}%`;
  const board = h('div', { class: `tk-board ${w.id}`, style: `--c:${m.W};--r:${m.H}` });
  const items = new Map();
  for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
    const c = m.at(x, y), kind = c === '#' ? 'wall' : c === 'o' ? 'hole' : 'floor';
    board.append(h('div', { class: `tk-c ${kind}${(x + y) % 2 ? ' odd' : ''}`, style: pos(x, y), html: c === '#' ? WALL[w.id] : c === 'o' ? HOLE[w.id] : '' }));
    const art = { '*': GEM[w.id], k: KEY, D: DOOR, G: CHEST }[c];
    if (art) { const el = h('div', { class: 'tk-item ' + { '*': 'gem', k: 'gem', D: 'door', G: 'goal' }[c], style: pos(x, y), html: art }); items.set(x + ',' + y, el); }
  }
  const steps = h('div', { class: 'tk-steps' });
  const hero = h('div', { class: 'tk-hero', html: `<div class="tk-mon">${monsterSVG(partnerOf(ctx.state).spec)}</div>` });
  const mon = hero.firstChild;
  board.append(steps, ...items.values(), hero);
  const bag = h('div', { class: 'tk-bag' });
  const say = h('div', { class: 'tk-say' });

  const put = (x, y) => { hero.style.transform = `translate(${x * 100}%, ${y * 100}%)`; };
  function reset() {
    put(m.start.x, m.start.y); mon.getAnimations().forEach((a) => a.cancel());
    items.forEach((el) => { el.classList.remove('gone', 'open'); });
    showBag([], false);
  }
  const hasKey = stage.map.some((r) => r.includes('k'));
  function showBag(got, key) {
    bag.replaceChildren(...m.gems.map((_, i) => h('i', { class: i < got.length ? 'on' : '', html: GEM[w.id] })), ...(hasKey ? [h('i', { class: key ? 'on' : '', html: KEY })] : []));
  }
  function tell(text, ok) { say.textContent = text; say.className = 'tk-say on' + (ok ? ' ok' : ''); }
  const hush = () => { say.className = 'tk-say'; };

  // ---------- カード ----------
  const strip = h('div', { class: 'tk-strip' + (loop ? ' loop' : '') });
  const cardEl = (c, cls, onClick, label) => h('button', { class: `tk-card ${c.toLowerCase()}${c === c.toLowerCase() ? '' : ' jump'} ${cls}`, 'aria-label': label, onClick, html: arrow(c) });
  const nameOf = (c) => `${DIRS[c.toLowerCase()][2]}${c === c.toLowerCase() ? '' : 'に ジャンプ'}`;
  function draw() {
    const cells = [];
    prog.forEach((c, i) => {
      if (i === cur) cells.push(h('span', { class: 'tk-gap' }));
      cells.push(cardEl(c, i === bad ? 'bad' : '', () => removeAt(i), `${i + 1}: ${nameOf(c)}`));
    });
    for (let i = prog.length; i < slots; i++) cells.push(h('button', { class: 'tk-slot' + (i === prog.length && cur === prog.length ? ' now' : ''), 'aria-label': 'あいている ところ', onClick: () => { cur = prog.length; draw(); } }));
    strip.replaceChildren(...cells);
    const want = guide && !running && best.slice(0, prog.length).join() === prog.join() ? best[prog.length] || 'go' : null;
    pads.querySelectorAll('.tk-card').forEach((b) => b.classList.toggle('want', b.dataset.c === want));
    go.classList.toggle('want', want === 'go'); go.disabled = !running && !prog.length;
    go.replaceChildren(h('i', {}, running ? '■' : '▶'), running ? 'とめる' : 'スタート');
    body.classList.toggle('running', !!running);
    wipe.disabled = !prog.length || !!running;
  }
  function touch() { if (running) stop(); bad = -1; hush(); steps.replaceChildren(); }
  function add(c) {
    touch();
    if (prog.length >= slots) { ctx.sound.oops(); strip.animate([{ transform: 'none' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 260 }); ctx.speak(L.takaraFull); return; }
    prog.splice(cur, 0, c); cur = prog.length;
    ctx.sound.pop(); ctx.speak(c === c.toLowerCase() ? L.takaraDir(DIRS[c][2]) : L.takaraJump(DIRS[c.toLowerCase()][2]));
    draw(); strip.querySelector('.tk-slot.now, .tk-card:last-of-type')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  function removeAt(i) { touch(); prog.splice(i, 1); cur = i; draw(); }

  const pad = (up) => h('div', { class: 'tk-pad' + (up ? ' jump' : '') },
    h('span', { class: 'tk-padname' }, up ? 'ジャンプ' : 'あるく'),
    ['u', 'l', 'r', 'd'].map((d) => { const c = up ? d.toUpperCase() : d, b = cardEl(c, 'at-' + d, () => add(c), nameOf(c)); b.dataset.c = c; return b; }));
  const pads = h('div', { class: 'tk-pads' + (jump ? ' two' : '') }, pad(false), jump ? pad(true) : null);
  const go = h('button', { class: 'tk-go', onClick: () => (running ? (stop(), draw()) : start()) });
  const wipe = h('button', { class: 'tk-tool', 'aria-label': 'ぜんぶ けす', onClick: () => { touch(); prog = []; cur = 0; draw(); } }, '🗑️');
  const lamp = h('button', { class: 'tk-tool', 'aria-label': 'ヒント', onClick: () => hint() }, '💡');

  // ---------- うごかす ----------
  function stop() { running = 0; reset(); }
  let runId = 0;
  const move = (fx, fy, tx, ty, ms, easing = 'ease-in-out') => {
    const a = hero.animate([{ transform: `translate(${fx * 100}%, ${fy * 100}%)` }, { transform: `translate(${tx * 100}%, ${ty * 100}%)` }], { duration: ms, easing });
    put(tx, ty); return a.finished.catch(() => {});
  };
  async function start() {
    if (!prog.length) return;
    touch(); reset(); lamp.classList.remove('want');
    const id = running = ++runId, on = () => alive && running === id;
    ctx.speak(''); draw();
    const { log, end } = run(stage, prog);
    const cards = [...strip.querySelectorAll('.tk-card')];
    let x = m.start.x, y = m.start.y, lit = null;
    await wait(250);
    for (let k = 0; k < log.length; k++) {
      const e = log[k];
      if (!on()) return;
      lit?.classList.remove('lit'); lit = cards[e.i]; lit.classList.add('lit'); lit.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      const leap = e.card !== e.card.toLowerCase(), ms = (leap ? 520 : 380) * (k > 9 ? 0.7 : 1);
      if (e.ev === 'bonk' || e.ev === 'locked') {
        const [dx, dy] = DIRS[e.card.toLowerCase()];
        ctx.sound.stamp();
        await hero.animate([0, 0.32, 0].map((d) => ({ transform: `translate(${(x + dx * d) * 100}%, ${(y + dy * d) * 100}%)` })), { duration: 360 }).finished.catch(() => {});
        if (e.ev === 'locked') items.get(e.x + ',' + e.y)?.animate([{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }, { transform: 'none' }], { duration: 300 });
        break;
      }
      if (leap) { ctx.sound.pop(); mon.animate([{ transform: 'none' }, { transform: 'translateY(-70%) scale(1.12)' }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' }); } else { ctx.sound.tap(); mon.animate([{ transform: 'none' }, { transform: 'translateY(-14%)' }, { transform: 'none' }], { duration: ms }); }
      await move(x, y, e.x, e.y, ms, leap ? 'linear' : 'ease-in-out');
      if (!on()) return;
      x = e.x; y = e.y;
      const it = items.get(x + ',' + y);
      if (e.ev === 'splash') { ctx.sound.oops(); mon.animate([{ transform: 'none' }, { transform: 'translateY(30%) scale(.1) rotate(200deg)' }], { duration: 480, fill: 'forwards' }); await wait(500); break; }
      if (e.ev === 'gem' || e.ev === 'key') { ctx.sound.star(); it.classList.add('gone'); showBag(e.s.got, e.s.key); }
      if (it?.classList.contains('door')) it.classList.add('open');
      if (e.ev === 'closed') { ctx.sound.stamp(); it.animate([{ transform: 'none' }, { transform: 'rotate(-8deg)' }, { transform: 'rotate(8deg)' }, { transform: 'none' }], { duration: 300 }); }
    }
    if (!on()) return;
    lit?.classList.remove('lit');
    if (end === 'win') return win();
    // うまく いかなかった：どの カードで とまったかを 見せて、カードは のこしておく
    fails++;
    const last = log.at(-1), stuck = end === 'bonk' || end === 'locked' || end === 'splash';
    const line = { bonk: L.takaraBonk, locked: L.takaraLocked, splash: L.takaraSplash, short: L.takaraShort, left: L.takaraLeft, round: L.takaraRound }[end];
    tell(line); ctx.speak(line);
    if (stuck) { bad = last.i; cards[bad]?.classList.add('bad'); } else ctx.sound.oops();
    await wait(stuck ? 1300 : 1500);
    if (!on()) return;
    running = 0; mon.getAnimations().forEach((a) => a.cancel());
    if (end !== 'splash') await move(x, y, m.start.x, m.start.y, 350);
    if (!alive || running) return;
    if (fails >= 2 && !hinted) lamp.classList.add('want');
    if (hinted && fails >= 4) guide = true;
    reset(); draw();
  }
  // ヒント：みちの あしあとを 見せる（どの カードかは じぶんで かんがえる）
  function hint() {
    if (running) stop();
    hinted = true; fails = Math.max(fails, 2); lamp.classList.remove('want'); hush(); draw();
    steps.replaceChildren(...run(stage, best).log.map((e, i) => h('i', { style: `${pos(e.x, e.y)};--i:${i}` }, h('b', {}, i + 1))));
    ctx.speak(L.takaraHint);
  }

  function win() {
    const first = !p.clear[stage.id], short = prog.length <= best.length, crown = short && !p.best[stage.id];
    p.clear[stage.id] = 1; if (short) p.best[stage.id] = 1; ctx.save();
    const done = first && cleared(p, w) === w.stages.length;
    const it = items.get(m.goal.x + ',' + m.goal.y); it.innerHTML = CHEST_OPEN; it.classList.add('open');
    ctx.sound.fanfare(); ctx.celebrate(done ? 120 : 40);
    mon.animate([{ transform: 'none' }, { transform: 'translateY(-40%)' }, { transform: 'none' }], { duration: 420, iterations: 3 });
    const next = ALL[ALL.indexOf(stage) + 1];
    const star = h('div', { class: 'tk-winstar' }, short ? '👑 いちばん みじかい みち！' : `カード ${prog.length}まいで クリア！`);
    const box = h('div', { class: 'tk-win' }, h('div', { class: 'tk-wincard' },
      h('div', { class: 'tk-winprize' }, h('span', { class: 'tk-winchest', html: CHEST_OPEN }), h('span', { class: 'tk-winemoji' }, stage.emoji)),
      h('div', { class: 'tk-winname' }, stage.name), star,
      short ? null : h('div', { class: 'tk-winmore' }, `${best.length}まいでも いけるみたい。できるかな？`),
      h('div', { class: 'result-actions' },
        h('button', { class: 'btn btn-sub', onClick: () => ctx.go('takara', { replace: true }) }, '🗺️ ばしょ'),
        h('button', { class: 'btn btn-sub', onClick: () => { box.remove(); running = 0; it.innerHTML = CHEST; reset(); draw(); } }, '🔁 もういちど'),
        next && stageOpen(p, next) ? h('button', { class: 'btn btn-main', onClick: () => ctx.go('takara/' + next.id, { replace: true }) }, 'つぎへ ▶') : null)));
    setTimeout(() => {
      if (!alive) return;
      body.append(box);
      ctx.speak([L.takaraFound(stage.name), short ? L.takaraBest : null, done ? L.takaraWorld(w.name) : null].filter(Boolean));
      const n = (first ? CLEAR_STARS : 0) + (crown ? BEST_STARS : 0) + (done ? WORLD_STARS : 0);
      if (n) setTimeout(() => ctx.addStars(n, alive ? star : null), 900);
    }, 950);
  }

  body.append(h('div', { class: 'tk-play' + (jump ? ' two' : '') },
    h('div', { class: 'tk-scene' }, h('div', { class: 'tk-label' }, `${w.icon} ${stage.no + 1}`), bag, h('div', { class: 'tk-fit' }, board), say),
    pads,
    h('div', { class: 'tk-prog' }, wipe, lamp, h('div', { class: 'tk-stripbox' }, loop ? h('span', { class: 'tk-loopmark' }, '🔁 くりかえす') : null, strip), go)));
  reset(); draw();
  ctx.speak(stage.no === 0 ? L.takaraLead(w.lead) : loop ? L.takaraLoop : m.gems.length ? L.takaraAll : L.takaraGo);
  return () => { alive = false; running = 0; };
}

export default {
  id: 'takara',
  title: 'たからさがし',
  icon: '💎',
  color: '#8a5cd6',
  badge: (ctx) => `${Object.keys(ctx.progress('takara').clear || {}).length} / ${ALL.length}`,
  mount(body, ctx, [id]) {
    const s = ALL.find((q) => q.id === id);
    return s ? play(body, ctx, s) : menu(body, ctx);
  },
};

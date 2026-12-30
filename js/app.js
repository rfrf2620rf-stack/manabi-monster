// アプリの入口：画面の切りかえ（ルーター）、あいぼうえらび、ホーム画面
import { L } from './lines.js';
import { modules, hiddenModules } from './modules/index.js';
import { state, save, progress, daily } from './core/storage.js';
import { speak, stopSpeech, voiceInfo, voiceReady } from './core/speech.js';
import { CREDIT as ORDER_CREDIT } from './data/strokes.js';
import * as sound from './core/sound.js';
import { addStars, celebrate, onStars, toast } from './core/reward.js';
import { partnerOf, lineSpec } from './core/partner.js';
import { monsterSVG } from './core/monster-art.js';
import { PARTNERS } from './data/monsters.js';
import { h } from './core/dom.js';
import { pick } from './core/util.js';
import { APP_NAME, PARTNER_LINES } from './config.js';
import { initInstall } from './core/install.js';

const root = document.getElementById('app');
const allModules = [...modules, ...hiddenModules];
let cleanup = null;

const depth = () => history.state?.depth ?? 0;

// 各モジュールに渡す道具箱
const ctx = {
  state, save, progress, daily,
  speak, sound, addStars, celebrate, toast, h,
  // 画面を移る：ctx.go('math/add10')。replace: true なら「もどる」の履歴を残さない
  go(path, { replace = false } = {}) {
    const url = '#/' + path;
    if (replace) history.replaceState({ depth: depth() }, '', url);
    else history.pushState({ depth: depth() + 1 }, '', url);
    render();
  },
  back() {
    if (depth() > 0) history.back();
    else ctx.go('', { replace: true });
  },
};

function starPill() {
  return h('div', { class: 'star-pill', id: 'star-counter' }, '⭐', h('b', {}, state.stars));
}
onStars((n) => {
  const b = document.querySelector('#star-counter b');
  if (!b) return;
  b.textContent = n;
  b.parentElement.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300 });
  document.querySelector('.hero')?.refresh?.();
});

function render() {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  stopSpeech();
  root.replaceChildren();
  const [id = '', ...params] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const mod = allModules.find((m) => m.id === id);
  if (!state.partner && id !== 'parent') return renderStarter();
  if (!mod) return renderHome();

  const body = h('main', { class: 'screen-body' });
  root.append(
    h('div', { class: 'screen', style: `--theme:${mod.color}` },
      h('header', { class: 'topbar' },
        h('button', { class: 'btn-back', 'aria-label': 'もどる', onClick: () => ctx.back() }, '◀'),
        h('div', { class: 'topbar-title' }, h('span', { class: 'topbar-icon' }, mod.icon), mod.title),
        starPill()),
      body));
  const r = mod.mount(body, ctx, params);
  cleanup = typeof r === 'function' ? r : null;
}

// ===== さいしょ：あいぼうを えらぶ =====
function renderStarter() {
  let chosen = null;
  const decide = h('button', { class: 'btn btn-main decide', disabled: true, onClick: () => {
    if (!chosen) return;
    state.partner = { line: chosen.id };
    save();
    sound.fanfare();
    celebrate(100);
    const name = chosen.stages[0].name;
    speak(L.welcome(name));
    setTimeout(() => ctx.go('', { replace: true }), 1800);
  } }, 'この こに きめた！');

  const cards = PARTNERS.map((line, i) => {
    const spec = lineSpec(line, 1);
    const card = h('button', {
      class: 'starter-card', style: `--c:${line.base.c};--i:${i}`,
      onClick: () => {
        chosen = line;
        cards.forEach((c) => c.classList.toggle('picked', c === card));
        decide.disabled = false;
        speak(L.starterPick(line.type, spec.name));
        card.querySelector('.starter-mon').animate(
          [{ transform: 'translateY(0)' }, { transform: 'translateY(-30px)' }, { transform: 'translateY(0)' }],
          { duration: 450, easing: 'ease-out' });
      },
    },
    h('span', { class: 'starter-mon', html: monsterSVG(spec) }),
    h('span', { class: 'starter-name' }, spec.name),
    h('span', { class: 'starter-type' }, `${line.attack} ${line.type}`));
    return card;
  });

  root.append(
    h('div', { class: 'starter' },
      h('h1', { class: 'starter-title' }, 'あいぼうを えらぼう！'),
      h('p', { class: 'starter-lead' }, 'べんきょうすると あいぼうが レベルアップして しんかするよ'),
      h('div', { class: 'starter-row' }, cards),
      decide));
}

// ===== ホーム =====
function renderHome() {
  const p = partnerOf(state);
  const bubble = h('div', { class: 'bubble' });
  const mon = h('button', { class: 'hero-mon', 'aria-label': p.name });
  const name = h('div', { class: 'hero-name' });
  const fill = h('i');
  const next = h('div', { class: 'hero-next' });
  const hero = h('div', { class: 'hero' }, mon,
    h('div', { class: 'hero-info' }, name, h('div', { class: 'bar exp' }, fill), next, bubble));

  hero.refresh = () => {
    const q = partnerOf(state);
    mon.innerHTML = monsterSVG(q.spec);
    name.replaceChildren(q.name, h('span', { class: 'lv' }, `Lv ${q.lv}`));
    fill.style.width = `${(q.into / q.need) * 100}%`;
    next.textContent = `つぎの レベルまで ⭐ あと ${q.need - q.into}こ` + (q.nextEvolve ? `　／　Lv ${q.nextEvolve} で しんか！？` : '');
  };
  hero.refresh();
  const lines = () => {
    const q = partnerOf(state);
    return [...PARTNER_LINES, q.nextEvolve ? L.evolveHint(q.nextEvolve) : L.finalForm];
  };
  bubble.textContent = pick(lines());
  mon.addEventListener('click', () => {
    const line = pick(lines());
    bubble.textContent = line;
    speak(line);
    mon.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-28px) scale(1.05)' }, { transform: 'translateY(0)' }], { duration: 450, easing: 'ease-out' });
  });

  const credit = h('footer', { class: 'credit' });
  const logo = h('h1', { class: 'logo' },
    [...APP_NAME].map((c, i) => h('span', { style: `--i:${i}` }, c === ' ' ? ' ' : c)));

  root.append(
    h('div', { class: 'home' },
      h('header', { class: 'home-head' },
        logo,
        h('div', { class: 'home-head-right' },
          starPill(),
          h('button', { class: 'btn-parent', 'aria-label': 'おうちの かたへ', onClick: () => ctx.go('parent') }, '⚙️'))),
      hero,
      h('nav', { class: 'module-grid' },
        modules.map((m, i) =>
          h('button', {
            class: 'module-card' + (i === 0 ? ' main' : '') + (m.wide ? ' wide' : ''), style: `--theme:${m.color}; --i:${i}`,
            onClick: () => ctx.go(m.id),
          },
          h('span', { class: 'module-icon' }, m.icon),
          h('span', { class: 'module-title' }, m.title),
          m.sub ? h('span', { class: 'module-sub' }, m.sub) : null,
          (() => { const b = m.badge?.(ctx); return b ? h('span', { class: 'module-badge' }, b) : null; })()))),
      credit));
  credit.textContent = ORDER_CREDIT;
  voiceReady.then(() => { const c = voiceInfo().credit; if (c) credit.textContent = `音声：${c}　${ORDER_CREDIT}`; });
}

// ボタンを押したら「ポッ」（タブレットは指をはなしたときでないと音が出ないので click で鳴らす）
document.addEventListener('click', (e) => {
  if (e.target.closest('button:not(:disabled)')) sound.tap();
}, { capture: true, passive: true });

// 長押しメニューを出さない
document.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('popstate', render);
history.replaceState({ depth: 0 }, '', location.hash || '#/');
render();

initInstall();   // オフライン用の部品の登録と「アプリとして入れる」準備
navigator.storage?.persist?.().catch(() => {});

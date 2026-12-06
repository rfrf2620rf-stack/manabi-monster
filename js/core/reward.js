// ごほうび：⭐ が飛んでいく演出、紙ふぶき、レベルアップ・しんか・なかまになった
import { L } from '../lines.js';
import { state, save } from './storage.js';
import * as sound from './sound.js';
import { speak } from './speech.js';
import { h } from './dom.js';
import { partnerOf } from './partner.js';
import { monsterSVG } from './monster-art.js';

const fx = () => document.getElementById('fx');
const listeners = new Set();

export function onStars(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function centerOf(el) {
  if (!el || !el.isConnected) return [innerWidth / 2, innerHeight / 2];
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

// 絵文字を a から b へ飛ばす（⭐ やこうげきの演出に使う）
export function fly(emoji, from, to, { count = 1, size = 44, duration = 800, spread = 240, onEach } = {}) {
  const [x0, y0] = Array.isArray(from) ? from : centerOf(from);
  const [x1, y1] = Array.isArray(to) ? to : centerOf(to);
  for (let i = 0; i < count; i++) {
    const s = h('span', { class: 'fly', style: { fontSize: `${size}px` } }, emoji);
    fx().append(s);
    const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * spread;
    const my = Math.min(y0, y1) - 40 - Math.random() * spread * 0.5;
    s.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(0.4)`, opacity: 0 },
        { transform: `translate(${mx}px, ${my}px) scale(1.5)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.7)`, opacity: 0.9 },
      ],
      { duration, delay: i * 90, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' }
    ).onfinish = () => { s.remove(); onEach?.(i); };
  }
}

// ⭐ をふやす。from（要素）から ⭐ カウンターへ飛ばす。レベルアップも ここで判定。
export function addStars(n = 1, from = null) {
  if (n <= 0) return;
  const before = partnerOf(state);
  state.stars += n;
  save();
  const after = partnerOf(state);

  const shown = Math.min(n, 8);
  fly('⭐', from, document.getElementById('star-counter'), {
    count: shown,
    onEach: (i) => {
      sound.star();
      if (i === shown - 1) listeners.forEach((f) => f(state.stars));
    },
  });

  if (before && after && after.lv > before.lv) {
    setTimeout(() => {
      if (after.stage > before.stage) queueModal((close) => evolveModal(before, after, close));
      else queueModal((close) => levelUpModal(after, close));
    }, 1100);
  }
}

export function celebrate(count = 60) {
  const colors = ['#ff6b9a', '#ffd23f', '#3ccf8e', '#3fa7ff', '#9b6bff', '#ff9f43'];
  for (let i = 0; i < count; i++) {
    const p = h('i', { class: 'confetti', style: { background: colors[i % colors.length] } });
    fx().append(p);
    const x = Math.random() * innerWidth;
    const drift = (Math.random() - 0.5) * 200;
    p.animate(
      [
        { transform: `translate(${x}px, -20px) rotate(0deg)` },
        { transform: `translate(${x + drift}px, ${innerHeight + 40}px) rotate(${720 * Math.random()}deg)` },
      ],
      { duration: 1800 + Math.random() * 1400, delay: Math.random() * 400, easing: 'cubic-bezier(.2,.6,.4,1)' }
    ).onfinish = () => p.remove();
  }
}

// ===== 大きなお知らせ（順番に 1 つずつ出す）=====
const queue = [];
let showing = false;

export function queueModal(build) {
  queue.push(build);
  if (!showing) nextModal();
}
function nextModal() {
  const build = queue.shift();
  if (!build) { showing = false; return; }
  showing = true;
  const back = h('div', { class: 'modal-back' });
  const close = () => { back.remove(); setTimeout(nextModal, 250); };
  back.append(build(close));
  document.body.append(back);
}

function levelUpModal(p, close) {
  sound.fanfare();
  celebrate(50);
  speak([L.levelUpName(p.name), L.levelUpLv(p.lv)]);
  return h('div', { class: 'modal' },
    h('div', { class: 'modal-title' }, 'レベルアップ！'),
    h('div', { class: 'modal-mon jump', html: monsterSVG(p.spec) }),
    h('div', { class: 'modal-text' }, `${p.name}は `, h('b', {}, `Lv ${p.lv}`), ' に なった！'),
    h('button', { class: 'btn btn-main', onClick: close }, 'やったー！'));
}

function evolveModal(before, after, close) {
  const btn = h('button', { class: 'btn btn-main', style: { visibility: 'hidden' }, onClick: close }, 'すごーい！');
  const text = h('div', { class: 'modal-text' }, `おや？ ${before.name}の ようすが…！`);
  const title = h('div', { class: 'modal-title' }, '…！？');
  const stack = h('div', { class: 'modal-mon evolving' },
    h('div', { class: 'evo-old', html: monsterSVG(before.spec) }),
    h('div', { class: 'evo-new', html: monsterSVG(after.spec) }));
  speak(L.evolveStart(before.name));
  setTimeout(() => {
    stack.classList.replace('evolving', 'evolved');
    title.textContent = 'しんか した！';
    text.replaceChildren(`${before.name}は `, h('b', {}, after.name), ' に しんかした！');
    btn.style.visibility = '';
    sound.fanfare();
    celebrate(100);
    speak(L.evolveDone(before.name, after.name));
  }, 3200);
  return h('div', { class: 'modal' }, title, stack, text, btn);
}

export function showCapture(spec, name) {
  queueModal((close) => {
    sound.fanfare();
    speak(L.capture(name));
    return h('div', { class: 'modal' },
      h('div', { class: 'modal-title' }, 'なかまに なった！'),
      h('div', { class: 'modal-mon spin', html: monsterSVG(spec) }),
      h('div', { class: 'modal-text' }, h('b', {}, name), ' が ずかんに のったよ'),
      h('button', { class: 'btn btn-main', onClick: close }, 'やったー！'));
  });
}

export function toast(text, ms = 2000) {
  const t = h('div', { class: 'toast' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

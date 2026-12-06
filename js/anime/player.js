// アニメ動画の 再生画面。台本（clock-script.js の かたち）を 1 場面ずつ 再生する。
//   const stop = animePlayer(host, ctx, { script, onExit });
// ・しゃべりおわったら つぎの 場面へ（声が オフなら 文の 長さで まつ）
// ・画面を タップ／⏯ で 一時停止。もどると その場面の はじめから
// ・下の バーは 章ごとの 区切り。タップで その章へ
import { h } from '../core/dom.js';
import * as sound from '../core/sound.js';
import { stopSpeech } from '../core/speech.js';
import { partnerOf } from '../core/partner.js';
import { monsterSVG } from '../core/monster-art.js';
import { clockFace } from './clock-art.js';

const STICKY = ['scene', 'title', 'clock', 'hl', 'fives', 'day'];

// 「3じ」は赤、「15ふん」「はん」は青
function capHTML(text) {
  const esc = text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  if (/みじかい/.test(esc)) return `<b class="c-h">${esc}</b>`;
  if (/ながい/.test(esc)) return `<b class="c-m">${esc}</b>`;
  return esc
    .replace(/(\d+)じ/, '<b class="c-h">$1じ</b>')
    .replace(/(\d+)(ふん|ぷん)|はん/, (m) => `<b class="c-m">${m}</b>`);
}

export function animePlayer(host, ctx, { script, onExit }) {
  const chapters = script.map((s, i) => (s.ch ? { title: s.ch, start: i } : null)).filter(Boolean);
  chapters.forEach((c, k) => { c.end = k + 1 < chapters.length ? chapters[k + 1].start : script.length; });

  // ---------- 画面 ----------
  const clock = clockFace();
  const p = partnerOf(ctx.state);
  const titleEl = h('div', { class: 'an-title' });
  const capEl = h('div', { class: 'an-cap' });
  const dayEl = h('div', { class: 'an-day' });
  const thinkEl = h('div', { class: 'an-think' });
  const mascot = h('div', { class: 'an-mascot', html: p ? monsterSVG(p.spec, p.stage) : '' });
  const bigPlay = h('button', { class: 'an-bigplay', 'aria-label': 'さいせい' }, '▶');
  const endEl = h('div', { class: 'an-endmenu' },
    h('button', { class: 'btn btn-main', onClick: (e) => { e.stopPropagation(); runFrom(0); } }, '🔁 もういちど'),
    h('button', { class: 'btn btn-sub', onClick: (e) => { e.stopPropagation(); onExit?.(); } }, '📺 もどる'));
  const frame = h('div', { class: 'an-frame s-title' },
    h('div', { class: 'an-clock' }, clock.el), dayEl, titleEl, mascot, capEl, thinkEl, bigPlay, endEl);

  const playBtn = h('button', { class: 'an-ctl', 'aria-label': 'とめる' }, '⏸');
  const segs = chapters.map((c, k) => {
    const fill = h('i');
    const seg = h('button', { class: 'an-seg', style: { flex: c.end - c.start }, 'aria-label': c.title, onClick: () => runFrom(c.start) }, fill);
    seg.fill = fill;
    return seg;
  });
  const chapLabel = h('div', { class: 'an-chap' });
  const controls = h('div', { class: 'an-controls' },
    h('button', { class: 'an-ctl', 'aria-label': 'まえ', onClick: () => prevChapter() }, '⏮'),
    playBtn,
    h('button', { class: 'an-ctl', 'aria-label': 'つぎ', onClick: () => nextChapter() }, '⏭'),
    h('div', { class: 'an-progress' }, h('div', { class: 'an-segs' }, segs), chapLabel));
  host.append(h('div', { class: 'an-player' }, h('div', { class: 'an-stagebox' }, frame), controls));

  // ---------- 場面を つくる ----------
  let shown = {};
  function apply(st, { instant = false, dur } = {}) {
    let wait = 0;
    if (st.scene && st.scene !== shown.scene) {
      frame.classList.remove('s-' + shown.scene);
      frame.classList.add('s-' + st.scene);
      if (st.scene === 'end' && !instant) ctx.celebrate?.();
    }
    if ('title' in st) titleEl.textContent = st.title || '';
    if (st.clock) wait = clock.set(st.clock.h, st.clock.m, { dur: dur ?? 1200, instant });
    if ('hl' in st) clock.highlight(st.hl);
    if ('fives' in st) clock.fives(st.fives || 0);
    if ('day' in st && st.day !== shown.day) {
      dayEl.textContent = st.day || '';
      if (!instant && st.day) { dayEl.classList.remove('pop'); void dayEl.offsetWidth; dayEl.classList.add('pop'); }
    }
    shown = { ...shown, ...Object.fromEntries(STICKY.filter((k) => k in st).map((k) => [k, st[k]])) };
    return wait;
  }
  function setCap(text, animate) {
    capEl.classList.remove('show');
    if (!text) { capEl.innerHTML = ''; return; }
    capEl.innerHTML = capHTML(text);
    capEl.classList.toggle('long', text.length > 5);
    if (animate) { void capEl.offsetWidth; sound.pop(); }
    capEl.classList.add('show');
  }
  // i より まえの 場面を まとめて すぐに 出す
  function stateBefore(i) {
    const st = { scene: 'title', title: '', hl: null, fives: 0, day: null, clock: { h: 10, m: 10 } };
    for (let k = 0; k < i; k++) for (const key of STICKY) if (key in script[k]) st[key] = script[k][key];
    return st;
  }

  // ---------- 再生 ----------
  let idx = 0;
  let run = 0;
  let playing = false;
  let finished = false;
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  function progress() {
    const ci = chapters.findIndex((c) => idx >= c.start && idx < c.end);
    segs.forEach((s, k) => {
      const c = chapters[k];
      const r = finished || k < ci ? 1 : k > ci ? 0 : (idx - c.start) / (c.end - c.start);
      s.fill.style.width = `${r * 100}%`;
      s.classList.toggle('now', k === ci && !finished);
    });
    chapLabel.textContent = finished ? 'おしまい' : chapters[ci]?.title || '';
  }

  async function think(ms, my) {
    const n = Math.max(1, Math.round(ms / 1000));
    thinkEl.classList.add('show');
    for (let k = n; k > 0; k--) {
      if (my !== run) break;
      thinkEl.textContent = k;
      thinkEl.classList.remove('tick'); void thinkEl.offsetWidth; thinkEl.classList.add('tick');
      sound.tap();
      await sleep(ms / n);
    }
    thinkEl.classList.remove('show');
  }

  async function playStep(step, my) {
    const handMs = apply(step, { dur: step.dur });
    setCap(step.cap, true);
    mascot.classList.add('talk');
    const voice = ctx.state.settings.voice;
    const talk = voice ? ctx.speak(step.say) : sleep(600 + step.say.length * 120);
    await Promise.all([talk, sleep(handMs)]);
    mascot.classList.remove('talk');
    if (my !== run) return;
    if (step.think) await think(step.think, my);
    if (my !== run) return;
    await sleep(step.hold ?? 350);
  }

  async function runFrom(i) {
    const my = ++run;
    stopSpeech();
    finished = false;
    frame.classList.remove('finished', 'paused');
    thinkEl.classList.remove('show');
    playing = true;
    playBtn.textContent = '⏸';
    apply(stateBefore(i), { instant: true });
    setCap(i > 0 && !script[i].ch ? script[i - 1].cap : null, false);
    for (idx = i; idx < script.length; idx++) {
      progress();
      await playStep(script[idx], my);
      if (my !== run) return;
    }
    finished = true;
    playing = false;
    idx = script.length - 1;
    progress();
    frame.classList.add('finished');
    playBtn.textContent = '▶';
  }

  function pause() {
    if (!playing) return;
    run++;
    playing = false;
    stopSpeech();
    mascot.classList.remove('talk');
    thinkEl.classList.remove('show');
    frame.classList.add('paused');
    playBtn.textContent = '▶';
  }
  function toggle() {
    if (finished) return runFrom(0);
    if (playing) pause();
    else runFrom(idx);
  }
  function chapterAt(i) { return chapters.findLastIndex((c) => c.start <= i); }
  function prevChapter() {
    const k = chapterAt(idx);
    // 章の はじめの ほうなら 1 つ まえの 章へ
    runFrom(idx - chapters[k].start <= 1 && k > 0 ? chapters[k - 1].start : chapters[k].start);
  }
  function nextChapter() {
    const k = chapterAt(idx);
    if (k + 1 < chapters.length) runFrom(chapters[k + 1].start);
  }

  playBtn.addEventListener('click', toggle);
  frame.addEventListener('click', () => { if (!finished) toggle(); });
  const onHide = () => { if (document.hidden) pause(); };
  document.addEventListener('visibilitychange', onHide);

  runFrom(0);
  return () => {
    run++;
    stopSpeech();
    document.removeEventListener('visibilitychange', onHide);
  };
}

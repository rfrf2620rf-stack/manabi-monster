// どうが：おうちの人がえらんだ動画だけを見られる。1 日の時間制限つき。
import { L } from '../lines.js';
import DEFAULT_VIDEOS from '../data/videos.js';
import { ANIME } from '../anime/index.js';
import { animePlayer } from '../anime/player.js';

export function youtubeId(text = '') {
  const s = text.trim();
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(s) ? s : null;
}

export function allVideos(ctx) {
  return [...DEFAULT_VIDEOS, ...ctx.state.settings.videos]
    .map((v) => ({ ...v, yt: v.yt || (v.youtube ? youtubeId(v.youtube) : null) }))
    .filter((v) => v.yt || v.src || ANIME[v.anime]);
}

const thumbOf = (v) => v.thumb || (v.yt ? `https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg` : null);

function limitSec(ctx) {
  return (ctx.state.settings.videoMinutes || 0) * 60;
}
function leftSec(ctx) {
  const lim = limitSec(ctx);
  return lim ? Math.max(0, lim - (ctx.daily().videoSec || 0)) : Infinity;
}

function timeBar(ctx) {
  const { h } = ctx;
  const lim = limitSec(ctx);
  if (!lim) return null;
  const fill = h('i');
  const label = h('span');
  const bar = h('div', { class: 'time-bar' }, h('span', { class: 'time-icon' }, '⏳'), h('div', { class: 'bar' }, fill), label);
  bar.update = () => {
    const left = leftSec(ctx);
    fill.style.width = `${(left / lim) * 100}%`;
    label.textContent = `あと ${Math.ceil(left / 60)}ぷん`;
  };
  bar.update();
  return bar;
}

function doneScreen(body, ctx) {
  const { h } = ctx;
  body.replaceChildren(
    h('div', { class: 'empty' },
      h('div', { class: 'empty-icon' }, '🌙'),
      h('div', { class: 'empty-title' }, 'きょうの どうがは おしまい！'),
      h('div', { class: 'empty-sub' }, 'また あした みようね'),
      h('button', { class: 'btn btn-main', onClick: () => ctx.go('', { replace: true }) }, '🏠 ホームへ')));
  ctx.speak(L.videoDone);
}

function list(body, ctx) {
  const { h } = ctx;
  const vids = allVideos(ctx);
  if (leftSec(ctx) <= 0) return doneScreen(body, ctx);
  if (!vids.length) {
    body.append(
      h('div', { class: 'empty' },
        h('div', { class: 'empty-icon' }, '📺'),
        h('div', { class: 'empty-title' }, 'まだ どうがが ないよ'),
        h('div', { class: 'empty-sub' }, 'おうちの ひとに ⚙️ から いれて もらってね')));
    return;
  }
  body.append(
    h('div', { class: 'video-page' },
      timeBar(ctx),
      h('div', { class: 'video-grid' },
        vids.map((v, i) => {
          const t = thumbOf(v);
          return h('button', { class: 'video-card', onClick: () => ctx.go('videos/p/' + i) },
            v.anime ? h('div', { class: 'video-noimg anime-thumb' }, ANIME[v.anime].thumb(), h('span', { class: 'anime-badge' }, 'アニメ'))
              : t ? h('img', { src: t, alt: '', loading: 'lazy' }) : h('div', { class: 'video-noimg' }, v.emoji || '🎬'),
            h('div', { class: 'video-title' }, v.title || 'どうが'));
        }))));
}

function player(body, ctx, i) {
  const { h } = ctx;
  const v = allVideos(ctx)[i];
  if (!v) return ctx.go('videos', { replace: true });
  if (leftSec(ctx) <= 0) return doneScreen(body, ctx);

  const bar = timeBar(ctx);
  let stopAnime = null;
  if (v.anime) {
    const box = h('div', { class: 'player anime' });
    body.append(box);
    stopAnime = animePlayer(box, ctx, { script: ANIME[v.anime].script, onExit: () => ctx.back() });
    if (bar) box.append(bar);
  } else {
    const media = v.yt
      ? h('iframe', {
          src: `https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&rel=0&playsinline=1&modestbranding=1&iv_load_policy=3`,
          allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture',
          allowfullscreen: true,
          referrerpolicy: 'strict-origin-when-cross-origin',
          title: v.title || 'どうが',
        })
      : h('video', { src: v.src, controls: true, autoplay: true, playsinline: true });

    body.append(h('div', { class: 'player' }, h('div', { class: 'player-frame' }, media), bar));
  }

  // 画面がひらいている間を「見た時間」として数える
  const d = ctx.daily();
  d.videoSec ??= 0;
  const iv = setInterval(() => {
    if (document.hidden) return;
    d.videoSec++;
    if (d.videoSec % 5 === 0) ctx.save();
    bar?.update();
    if (leftSec(ctx) <= 0) {
      clearInterval(iv);
      ctx.save();
      stopAnime?.();
      doneScreen(body, ctx);
    }
  }, 1000);
  return () => { clearInterval(iv); stopAnime?.(); ctx.save(); };
}

export default {
  id: 'videos',
  title: 'どうが',
  icon: '📺',
  color: '#9b6bff',
  wide: true,
  badge: (ctx) => {
    const left = leftSec(ctx);
    return left === Infinity ? null : left > 0 ? `あと ${Math.ceil(left / 60)}ぷん` : 'また あした';
  },
  mount(body, ctx, [mode, arg]) {
    if (mode === 'p') return player(body, ctx, Number(arg));
    return list(body, ctx);
  },
};

// おうちの方の画面（かけ算の答えを入れると開く）
import { COUNTRIES } from '../data/countries.js';
import { PREFS } from '../data/japan.js';
import { ALL as TREASURES } from '../data/takara.js';
import { ALL as KORO } from '../data/koro.js';
import { allVideos, youtubeId } from './videos.js';
import DEFAULT_VIDEOS from '../data/videos.js';
import { LIST as HIRAGANA } from '../data/hiragana.js';
import { KANJI } from '../data/kanji.js';
import { resetProgress } from '../core/storage.js';
import { rand } from '../core/util.js';
import { voiceInfo, missing } from '../core/speech.js';
import { L } from '../lines.js';
import { partnerOf } from '../core/partner.js';
import { AREAS, WILD } from '../data/monsters.js';
import { CREDIT as ORDER_CREDIT } from '../data/strokes.js';
import { installInfo, offlineCount, promptInstall, onInstallChange } from '../core/install.js';

let unlockedUntil = 0;

function gate(body, ctx) {
  const { h } = ctx;
  const a = rand(6, 9);
  const b = rand(6, 9);
  let val = '';
  const show = h('div', { class: 'gate-input' }, '　');
  const press = (k) => {
    if (k === '←') val = val.slice(0, -1);
    else if (val.length < 3) val += k;
    show.textContent = val || '　';
    if (String(a * b) === val) {
      unlockedUntil = Date.now() + 10 * 60 * 1000;
      body.replaceChildren();
      settings(body, ctx);
    } else if (val.length >= String(a * b).length) {
      show.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 250 });
      setTimeout(() => { body.replaceChildren(); gate(body, ctx); }, 300);
    }
  };
  body.append(
    h('div', { class: 'gate' },
      h('p', { class: 'gate-lead' }, 'ここから先は おうちの方用です。答えを入れてください。'),
      h('div', { class: 'gate-q' }, `${a} × ${b} ＝`),
      show,
      h('div', { class: 'keypad' },
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '←'].map((k) =>
          k ? h('button', { class: 'key', onClick: () => press(k) }, k) : h('span')))));
}

function section(h, title, ...kids) {
  return h('section', { class: 'p-section' }, h('h2', {}, title), ...kids);
}

function settings(body, ctx) {
  const { h, state } = ctx;
  const s = state.settings;

  // 動画
  const listBox = h('div', { class: 'p-list' });
  const renderList = () => {
    listBox.replaceChildren(
      ...DEFAULT_VIDEOS.map((v) => h('div', { class: 'p-row' }, h('span', {}, v.title || '(無題)'), h('small', {}, 'data/videos.js に記載'))),
      ...s.videos.map((v, i) => h('div', { class: 'p-row' },
        h('span', {}, v.title || '(無題)'),
        h('a', { href: `https://www.youtube.com/watch?v=${v.yt}`, target: '_blank', rel: 'noopener' }, '確認'),
        h('button', { class: 'p-del', onClick: () => { s.videos.splice(i, 1); ctx.save(); renderList(); } }, '削除'))));
    if (!allVideos(ctx).length) listBox.append(h('p', { class: 'p-note' }, 'まだ登録がありません。'));
  };
  renderList();

  const title = h('input', { type: 'text', placeholder: 'タイトル（子どもに見える名前）' });
  const url = h('input', { type: 'url', placeholder: 'YouTube の URL' });
  const addBtn = h('button', {
    class: 'btn btn-main small',
    onClick: () => {
      const id = youtubeId(url.value);
      if (!id) return ctx.toast('YouTube の URL を確認してください');
      s.videos.push({ title: title.value.trim() || 'どうが', yt: id });
      ctx.save();
      title.value = '';
      url.value = '';
      renderList();
      ctx.toast('追加しました');
    },
  }, '追加');

  const minutes = h('select', { onChange: (e) => { s.videoMinutes = Number(e.target.value); ctx.save(); } },
    [10, 15, 20, 30, 45, 60, 0].map((m) => h('option', { value: m, selected: s.videoMinutes === m }, m ? `${m} 分` : '制限なし')));
  const watched = Math.floor((ctx.daily().videoSec || 0) / 60);

  const testOut = h('pre', { class: 'p-test' });
  const toggle = (key, label) => h('label', { class: 'p-check' },
    h('input', { type: 'checkbox', checked: s[key], onChange: (e) => { s[key] = e.target.checked; ctx.save(); } }), label);

  const math = ctx.progress('math');
  const mathPlays = Object.values(math).reduce((n, r) => n + (r.plays || 0), 0);

  // 📲 タブレットに入れる（ホーム画面に アイコンを 出す）
  const instBox = h('div');
  const saved = h('p', { class: 'p-note' }, 'ネットなしの用意：しらべています…');
  (async function count() {
    const n = await offlineCount();
    if (!n) { saved.textContent = 'ネットなしの用意：しらべられませんでした'; return; }
    saved.textContent = n.got >= n.all ? `✅ ネットなしの用意：できました（${n.all} ファイル）` : `⏳ ネットなしの用意：${n.got} / ${n.all} ファイル（アプリを開いている間に すすみます）`;
    if (n.got < n.all) setTimeout(() => saved.isConnected && count(), 3000);
  })();
  let offInstall = null;
  const renderInstall = () => {
    if (offInstall && !instBox.isConnected) { offInstall(); return; }   // 画面を はなれた
    const v = installInfo();
    const mark = (ok) => (ok ? '✅' : '❌');
    instBox.replaceChildren(
      h('pre', { class: 'p-test' }, [
        `${mark(v.secure)} 安全な接続：${v.secure ? 'はい' : 'いいえ（chrome://flags の設定が必要）'}`,
        `${mark(v.sw === 'OK')} オフライン用の部品：${v.sw}`,
        `${mark(v.ready || v.installed)} Chrome の判定：${v.installed ? 'アプリとして開いています' : v.ready ? '入れられます' : 'まだ「入れられる」と言ってきていません'}`,
      ].join('\n')),
      h('div', { class: 'p-inline' },
        h('button', {
          class: 'btn btn-main small', disabled: !v.ready,
          onClick: async () => { const ok = await promptInstall(); ctx.toast(ok ? 'ホーム画面に 入れたよ！' : 'やめました'); renderInstall(); },
        }, '📲 ホーム画面に入れる'),
        h('span', { class: 'p-note' }, v.ready ? 'ボタンを押すと Chrome の確認が出ます。' : 'ボタンが押せないときは、上の ❌ の行を教えてください。')));
  };
  renderInstall();
  offInstall = onInstallChange(renderInstall);

  body.append(
    h('div', { class: 'parent' },
      section(h, '📲 タブレットに入れる', instBox, saved),
      section(h, '📺 動画',
        h('p', { class: 'p-note' }, '登録した動画だけが「どうが」に並びます。YouTube はおすすめ動画が出にくい設定（youtube-nocookie・rel=0）で埋め込みますが、終わりに同じチャンネルの動画が出ることはあります。'),
        h('div', { class: 'p-form' }, title, url, addBtn),
        listBox),
      section(h, '⏳ 1日の動画時間',
        h('div', { class: 'p-inline' }, minutes, h('span', { class: 'p-note' }, `きょう見た時間：約 ${watched} 分`))),
      section(h, '🔈 音',
        toggle('voice', '読み上げ'),
        toggle('sound', '効果音'),
        h('div', { class: 'p-inline' },
          h('button', {
            class: 'btn btn-sub small',
            onClick: () => {
              ctx.sound.correct();
              setTimeout(() => ctx.speak(L.soundTest), 500);
              const v = voiceInfo();
              testOut.textContent = [
                v.voicevox ? `VOICEVOX の音声：${v.voicevox} 個（${v.speaker}）` : 'VOICEVOX の音声：なし（タブレットの読み上げを使います）',
                `タブレットの日本語の声：${v.ttsVoices ? v.ttsVoices + ' 個' : 'なし'}${v.ttsName ? '（' + v.ttsName + '）' : ''}`,
                `効果音の状態：${ctx.sound.audioState()}`,
                missing.size ? `音声ファイルがなかった言葉：${[...missing].slice(0, 5).join(' / ')}${missing.size > 5 ? ' ほか' : ''}` : '',
              ].filter(Boolean).join('\n');
            },
          }, '🔊 音のテスト'),
          h('span', { class: 'p-note' }, '鳴らないときは、タブレットの「メディアの音量」を上げてください。')),
        testOut),
      section(h, '✍️ 書きの判定',
        h('div', { class: 'p-inline' },
          h('select', { onChange: (e) => { s.writeLevel = e.target.value; ctx.save(); } },
            h('option', { value: 'normal', selected: s.writeLevel !== 'easy' }, 'ふつう（形と画数を見る）'),
            h('option', { value: 'easy', selected: s.writeLevel === 'easy' }, 'やさしい（形だけ・ゆるめ）')),
          h('span', { class: 'p-note' }, '「みないで書く」で、ちゃんと書けているのに通らないときは「やさしい」に。'))),
      section(h, 'ℹ️ クレジット',
        h('p', { class: 'p-note' }, (() => { const v = voiceInfo(); return v.credit ? `音声：${v.credit}` : '音声：VOICEVOX（音声ファイルを作ると、ここに話し手が出ます）'; })()),
        h('p', { class: 'p-note' }, ORDER_CREDIT)),
      section(h, '📊 記録',
        h('ul', { class: 'p-stats' },
          h('li', {}, (() => { const p = partnerOf(state); return p ? `あいぼう：${p.name}（Lv ${p.lv}）　⭐ ${state.stars}` : `⭐ ${state.stars}`; })()),
          h('li', {}, `ぼうけん：${AREAS.filter((a) => (state.adventure.cleared[a.id] || 0) >= a.foes.length).length} / ${AREAS.length} エリア クリア　／　ずかん ${Object.keys(state.zukan).length} / ${Object.keys(WILD).length}`),
          h('li', {}, `ひらがな なぞり：${Object.keys(ctx.progress('hiragana').done || {}).length} / ${HIRAGANA.length}`),
          h('li', {}, `たからさがし：${Object.keys(ctx.progress('takara').clear || {}).length} / ${TREASURES.length} 面 クリア（いちばん短い道 ${Object.keys(ctx.progress('takara').best || {}).length} 面）`),
          h('li', {}, `ころころ そうち：${Object.keys(ctx.progress('koro').clear || {}).length} / ${KORO.length} 面 クリア（ほし ${Object.keys(ctx.progress('koro').star || {}).length} こ）`),
          h('li', {}, `ちきゅうぎ：${Object.keys(ctx.progress('globe').found || {}).length} / ${COUNTRIES.length} の 国・地域を みつけた`),
          h('li', {}, (() => { const f = ctx.progress('japan').found || {}; return `にほんちず：${PREFS.filter((c) => f[c.code]).length} / ${PREFS.length} の 都道府県を みつけた${f.sado ? '（＋さどがしま）' : ''}`; })()),
          h('li', {}, `漢字 なぞり：${Object.keys(ctx.progress('kanji').done || {}).length} / ${KANJI.length}`),
          h('li', {}, `けいさん：${mathPlays} 回`))),
      section(h, '🗑 リセット',
        h('button', {
          class: 'btn btn-sub small',
          onClick: () => {
            if (confirm('⭐・あいぼう・冒険・図鑑・学習記録を消して最初からにします（動画リストと設定は残ります）。よろしいですか？')) {
              resetProgress();
              ctx.toast('記録を消しました');
              ctx.go('', { replace: true });
            }
          },
        }, '学習記録を消す'))));
}

export default {
  id: 'parent',
  title: 'おうちの方へ',
  icon: '⚙️',
  color: '#6c7a96',
  mount(body, ctx) {
    if (Date.now() < unlockedUntil) settings(body, ctx);
    else gate(body, ctx);
  },
};

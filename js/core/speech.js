// 読み上げ
//   1) voice/ に VOICEVOX で作った音声ファイルがあれば、それを鳴らす
//   2) なければ タブレットの読み上げ（Android の Google 音声合成）でしゃべる
//
// speak('はなまる！')                    … 1 つの文
// speak(['3！', 'せいかい！'])            … 音声ファイルを つないで鳴らす
import { state } from './storage.js';
import { audioCtx } from './sound.js';
import { voiceKey } from './voice-key.js';

const synth = window.speechSynthesis;
let voice = null;
let voiceCount = 0;

// ---------- VOICEVOX の音声ファイル ----------
let manifest = null;   // { speaker, files: { key: 'voice/xxx.mp3' } }
const buffers = new Map();
export const missing = new Set();   // ファイルがなかった言葉（作り足すときの めやす）

export const voiceReady = fetch('voice/manifest.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((m) => { manifest = m; })
  .catch(() => {});

function fileFor(text) {
  return manifest?.files?.[voiceKey(text)] || null;
}

async function bufferOf(url) {
  if (!buffers.has(url)) {
    buffers.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => audioCtx().decodeAudioData(b)));
  }
  return buffers.get(url);
}

let playing = [];
let token = 0;

function stopClips() {
  token++;
  for (const s of playing) { try { s.stop(); } catch { /* もう とまっている */ } }
  playing = [];
}

async function playClips(urls) {
  const my = ++token;
  const ac = audioCtx();
  let bufs;
  try { bufs = await Promise.all(urls.map(bufferOf)); } catch { return false; }
  if (my !== token) return 0;
  let t = ac.currentTime + 0.03;
  for (const b of bufs) {
    const s = ac.createBufferSource();
    s.buffer = b;
    s.connect(ac.destination);
    s.start(t);
    t += b.duration;
    playing.push(s);
  }
  return Math.max(0, t - ac.currentTime);   // しゃべりおわるまでの 秒
}

// speak() が かえす Promise を、しゃべりおわり（または とめたとき）に すすめる
let waiters = [];
function wake() { const w = waiters; waiters = []; w.forEach((f) => f()); }
function waitFor(sec) {
  return new Promise((res) => {
    const done = () => { clearTimeout(t); res(); };
    const t = setTimeout(() => { waiters = waiters.filter((f) => f !== done); res(); }, sec * 1000);
    waiters.push(done);
  });
}

// ---------- タブレットの読み上げ ----------
function pickVoice() {
  if (!synth) return;
  const ja = synth.getVoices().filter((v) => /^ja/i.test(v.lang.replace('_', '-')));
  voiceCount = ja.length;
  voice = ja.find((v) => /google/i.test(v.name)) || ja[0] || null;
}
if (synth) {
  pickVoice();
  synth.addEventListener?.('voiceschanged', pickVoice);
}

let timer = 0;
let curU = null;
function tts(text, { rate = 0.9, pitch = 1.1 } = {}) {
  if (!synth) return Promise.resolve();
  const busy = synth.speaking || synth.pending;
  if (busy) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  // おわりの しらせが こない 機種もあるので、文の長さで うちきる
  const end = waitFor(1.5 + text.length * 0.22);
  curU = u;
  u.onend = u.onerror = () => { if (curU === u) wake(); };
  u.lang = 'ja-JP';
  if (!voice) pickVoice();
  if (voice) u.voice = voice;
  u.rate = rate;
  u.pitch = pitch;
  if (synth.paused) synth.resume();
  // Android の Chrome は、とめた直後に話させると声が消えることがあるので、少し間をあける
  if (busy) timer = setTimeout(() => synth.speak(u), 120);
  else synth.speak(u);
  return end;
}

// ---------- 外から使うもの ----------
// しゃべりおわったら すすむ Promise を かえす（声が オフなら すぐ）
export function speak(input, opts) {
  if (!state.settings.voice || !input) return Promise.resolve();
  stopSpeech();
  const parts = (Array.isArray(input) ? input : [input]).filter(Boolean).map(String);
  if (!parts.length) return Promise.resolve();
  const files = parts.map(fileFor);
  if (files.every(Boolean)) {
    return playClips(files).then((sec) => (sec === false ? tts(parts.join(' '), opts) : sec ? waitFor(sec) : undefined));
  }
  if (manifest) parts.forEach((p, i) => { if (!files[i]) missing.add(p); });
  return tts(parts.join(' '), opts);
}

export function stopSpeech() {
  clearTimeout(timer);
  synth?.cancel();
  stopClips();
  wake();
}

// 音のテスト用
export function voiceInfo() {
  pickVoice();
  return {
    tts: !!synth,
    ttsVoices: voiceCount,
    ttsName: voice?.name || '',
    voicevox: manifest ? Object.keys(manifest.files || {}).length : 0,
    speaker: manifest?.speaker || '',
    credit: manifest?.credit || '',
  };
}

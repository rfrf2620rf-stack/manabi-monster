// VOICEVOX で アプリのセリフを まとめて 音声ファイルにする。
//
// つかいかた：
//   1) VOICEVOX を起動しておく（エンジンが http://127.0.0.1:50021 で待っている状態）
//   2) kids-study-app フォルダで:  node tools/make-voices.mjs
//      声を変える:               node tools/make-voices.mjs --speaker "春日部つむぎ" --style "ノーマル"
//      ぜんぶ作り直す:           node tools/make-voices.mjs --force
//
// できるもの：
//   voice/xxxxxxxx.mp3      セリフごとの音声
//   voice/manifest.json     アプリが読む一覧（セリフ → ファイル）
//   voice/readings.tsv      VOICEVOX がどう読んだか（読みまちがいの確認用）
// 必要なもの：Node.js、ffmpeg（PATH が通っていること）
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { allLines } from '../js/lines.js';
import { voiceKey, voiceHash } from '../js/core/voice-key.js';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const ENGINE = opt('--engine', 'http://127.0.0.1:50021');
const SPEAKER = opt('--speaker', 'ずんだもん');
const STYLE = opt('--style', 'ノーマル');
const SPEED = Number(opt('--speed', '0.95'));
const FORCE = args.includes('--force');
const JOBS = Number(opt('--jobs', '2'));

const OUT = 'voice';
mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, 'manifest.json');
const old = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;

async function api(path, init) {
  const r = await fetch(ENGINE + path, init);
  if (!r.ok) throw new Error(`${path} → ${r.status} ${await r.text()}`);
  return r;
}

// 話し手をさがす
let speakers;
try { speakers = await (await api('/speakers')).json(); } catch (e) {
  console.error('VOICEVOX のエンジンに つながりません。VOICEVOX を起動してから もう一度。\n', e.message);
  process.exit(1);
}
const sp = speakers.find((s) => s.name === SPEAKER);
const style = sp?.styles.find((s) => s.name === STYLE);
if (!style) {
  console.error(`話し手が見つかりません: ${SPEAKER}（${STYLE}）\nつかえる話し手:`);
  for (const s of speakers) console.error(`  ${s.name}: ${s.styles.map((t) => t.name).join(' / ')}`);
  process.exit(1);
}
const speakerLabel = `${SPEAKER}（${STYLE}）`;
const sameVoice = old && old.speaker === speakerLabel && old.speed === SPEED;
console.log(`話し手: ${speakerLabel}  id=${style.id}`);

const lines = allLines();
const files = {};
const reads = {};
const rows = [];
let made = 0, kept = 0, failed = 0;

async function makeOne(line) {
  const key = voiceKey(line.text);
  const file = `${OUT}/${voiceHash(line.text)}.mp3`;
  const read = line.kana ? `kana:${line.kana}` : (line.read || line.text);
  if (!FORCE && sameVoice && old.files?.[key] === file && (old.read?.[key] || line.text) === read && existsSync(file)) {
    files[key] = file;
    if (read !== line.text) reads[key] = read;
    rows.push([line.text, old.kana?.[key] || '']);
    kept++;
    return;
  }
  const q = await (await api(`/audio_query?speaker=${style.id}&text=${encodeURIComponent(line.read || line.text)}`, { method: 'POST' })).json();
  if (line.kana) {
    // かな表記で よみと アクセントを さしかえる
    q.accent_phrases = await (await api(`/accent_phrases?speaker=${style.id}&is_kana=true&text=${encodeURIComponent(line.kana)}`, { method: 'POST' })).json();
    q.kana = line.kana;
  }
  q.speedScale = SPEED;
  q.prePhonemeLength = 0.05;
  q.postPhonemeLength = 0.1;
  q.outputSamplingRate = 24000;
  const wav = Buffer.from(await (await api(`/synthesis?speaker=${style.id}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q),
  })).arrayBuffer());
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-b:a', '48k', file], { input: wav });
  files[key] = file;
  if (read !== line.text) reads[key] = read;
  rows.push([line.text, q.kana]);
  made++;
}

const queue = [...lines];
const kana = {};
async function worker() {
  while (queue.length) {
    const line = queue.shift();
    try {
      await makeOne(line);
    } catch (e) {
      failed++;
      console.error(`× ${line.text}: ${e.message}`);
    }
    const done = made + kept + failed;
    if (done % 25 === 0 || !queue.length) process.stdout.write(`\r${done} / ${lines.length}`);
  }
}
await Promise.all(Array.from({ length: JOBS }, worker));
for (const [text, k] of rows) kana[voiceKey(text)] = k;

writeFileSync(manifestPath, JSON.stringify({
  speaker: speakerLabel,
  speed: SPEED,
  credit: `VOICEVOX:${SPEAKER}`,
  files, read: reads, kana,
}, null, 1));
writeFileSync(join(OUT, 'readings.tsv'), 'セリフ\tVOICEVOX のよみ\n' + rows.sort().map((r) => r.join('\t')).join('\n'));
console.log(`\nできた: ${made}  そのまま: ${kept}  しっぱい: ${failed}`);
console.log(`クレジット表記: VOICEVOX:${SPEAKER}`);

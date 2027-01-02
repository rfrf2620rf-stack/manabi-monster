// 効果音（音声ファイルなしで、その場で合成）
import { state } from './storage.js';

let ac = null;
function audio() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state !== 'running') ac.resume().catch(() => {});
  return ac;
}

// タブレットは「指をはなした」ときにしか音を出す許可がおりないので、
// タップのたびに 音の部品を起こしておく（動き出したら やめる）
function unlock() {
  const a = audio();
  if (a.state === 'running') {
    document.removeEventListener('touchend', unlock, true);
    document.removeEventListener('click', unlock, true);
    return;
  }
  const b = a.createBuffer(1, 1, 22050);
  const s = a.createBufferSource();
  s.buffer = b;
  s.connect(a.destination);
  s.start(0);
}
document.addEventListener('touchend', unlock, true);
document.addEventListener('click', unlock, true);

export const audioState = () => (ac ? ac.state : 'まだ');
export const audioCtx = () => audio();

function tone(freq, start, dur, { type = 'sine', vol = 0.2 } = {}) {
  if (!state.settings.sound) return;
  const a = audio();
  const t = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const tap = () => tone(880, 0, 0.07, { type: 'triangle', vol: 0.06 });
export const pop = () => { tone(600, 0, 0.08, { vol: 0.15 }); tone(1200, 0.05, 0.1, { vol: 0.1 }); };
export const star = () => { tone(1319, 0, 0.12, { vol: 0.1 }); tone(1760, 0.07, 0.18, { vol: 0.08 }); };
export const correct = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.28, { type: 'triangle', vol: 0.18 }));
// まちがい音はこわくない、やさしい音に
export const oops = () => { tone(392, 0, 0.16, { vol: 0.12 }); tone(330, 0.14, 0.28, { vol: 0.12 }); };
export function fanfare() {
  const notes = [523, 523, 523, 659, 784, 659, 784, 1047];
  const times = [0, 0.12, 0.24, 0.4, 0.56, 0.72, 0.84, 1.0];
  notes.forEach((f, i) => tone(f, times[i], i === notes.length - 1 ? 0.8 : 0.16, { type: 'square', vol: 0.06 }));
}

// ちきゅうぎ：ビューン（かぜの音）と、スタンプの ポン！
export function whoosh(dur = 1.2) {
  if (!state.settings.sound) return;
  const a = audio();
  const t = a.currentTime;
  const b = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource();
  s.buffer = b;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.4;
  f.frequency.setValueAtTime(250, t);
  f.frequency.exponentialRampToValueAtTime(1500, t + dur * 0.35);
  f.frequency.exponentialRampToValueAtTime(220, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.16, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(a.destination);
  s.start(t);
}
export const stamp = () => { tone(150, 0, 0.14, { type: 'square', vol: 0.12 }); tone(90, 0.02, 0.2, { vol: 0.25 }); [1047, 1319, 1568].forEach((f, i) => tone(f, 0.12 + i * 0.07, 0.22, { type: 'triangle', vol: 0.12 })); };

// ころころ そうち：コツン・ビヨーン・カタ・チリーン
export const knock = (v = 3) => tone(200 + Math.random() * 60, 0, 0.07, { type: 'triangle', vol: Math.min(0.22, 0.03 * v) });
export function boing() { [260, 390, 585, 760].forEach((f, i) => tone(f, i * 0.045, 0.12, { type: 'triangle', vol: 0.16 })); }
export const clack = () => tone(950 + Math.random() * 250, 0, 0.045, { type: 'square', vol: 0.05 });
export const ding = () => { tone(1568, 0, 0.7, { vol: 0.16 }); tone(3136, 0, 0.4, { vol: 0.06 }); };

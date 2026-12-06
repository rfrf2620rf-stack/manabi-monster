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

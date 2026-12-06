// セリフと音声ファイルを むすびつける キー（アプリと tools/make-voices.mjs で共通）
// 空白のちがいでは 別の言葉に ならないようにする。
export function voiceKey(text) {
  return String(text).normalize('NFKC').replace(/\s+/g, '').trim();
}

// ファイル名用の みじかい ハッシュ（FNV-1a 32bit）
export function voiceHash(text) {
  let h = 0x811c9dc5;
  for (const ch of voiceKey(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

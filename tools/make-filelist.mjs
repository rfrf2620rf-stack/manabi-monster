// タブレットに丸ごと保存するファイルの一覧（files.json）を作る。
// アプリのファイルを足したり声を作り直したりしたら、公開の前に実行する：
//   node tools/make-filelist.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const DIRS = ['css', 'js', 'icons', 'voice', 'videos', 'flags'];
const SKIP = /\.(tsv|md)$/;

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const app = ['./', 'index.html', 'manifest.webmanifest'];
const voice = [];
for (const d of DIRS) {
  let files = [];
  try { files = walk(join(ROOT, d)); } catch { continue; }
  for (const f of files) {
    const rel = relative(ROOT, f).split(sep).join('/');
    if (SKIP.test(rel)) continue;
    (/\.(mp3|mp4|webp)$/.test(rel) ? voice : app).push(rel);
  }
}
writeFileSync(join(ROOT, 'files.json'), JSON.stringify({ app, media: voice.sort() }) + '\n');
console.log(`files.json: アプリ ${app.length} 件、声・動画・国旗 ${voice.length} 件`);

// sw.js が 1 文字も 変わらないと タブレットは 新しいファイルを しまいなおさないので、中身の しるしを 書いておく
const hash = createHash('sha256');
for (const f of [...app.slice(1), ...voice]) hash.update(f).update(readFileSync(join(ROOT, f)));
const SW = join(ROOT, 'sw.js');
const mark = `// ファイルの しるし（tools/make-filelist.mjs が 書く）：${hash.digest('hex').slice(0, 16)}`;
const sw = readFileSync(SW, 'utf8').replace(/^\/\/ ファイルの しるし.*\r?\n/, '');
writeFileSync(SW, mark + '\n' + sw);
console.log(mark.slice(3));

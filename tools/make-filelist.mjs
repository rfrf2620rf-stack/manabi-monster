// タブレットに丸ごと保存するファイルの一覧（files.json）を作る。
// アプリのファイルを足したり声を作り直したりしたら、公開の前に実行する：
//   node tools/make-filelist.mjs
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const DIRS = ['css', 'js', 'icons', 'voice', 'videos'];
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
    (rel.endsWith('.mp3') || rel.endsWith('.mp4') ? voice : app).push(rel);
  }
}
writeFileSync(join(ROOT, 'files.json'), JSON.stringify({ app, media: voice.sort() }) + '\n');
console.log(`files.json: アプリ ${app.length} 件、声・動画 ${voice.length} 件`);

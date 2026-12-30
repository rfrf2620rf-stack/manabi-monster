// ファイルの しるし（tools/make-filelist.mjs が 書く）：0393b389f4ad6626
// オフラインでも動くようにするための Service Worker。
// 「ネットにつながっていれば最新、つながらなければ前回の保存」を返す方式なので、
// アプリを書きかえても版番号を上げる必要はありません。
const CACHE = 'manabi-land-v1';
const NO_CACHE_HOSTS = ['www.youtube-nocookie.com', 'www.youtube.com', 'youtube.com'];

// 入れたときに アプリ本体だけ しまう（すぐ 使えるように）。声・国旗は 数が多いので、
// 画面から 'fill' と よばれるたびに、まだの分だけ 裏で しまう（とちゅうで 閉じても 次に つづきから）。
const readList = async () => (await fetch('files.json', { cache: 'no-store' })).json();
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    let app = ['./', 'index.html'];
    try { app = (await readList()).app; } catch {}
    await c.addAll(app.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

let filling = null;
// 安い タブレットで 操作が もたつかないよう、いちどに 3 つまで
async function fill() {
  const c = await caches.open(CACHE);
  const { media } = await readList();
  const have = new Set((await c.keys()).map((r) => r.url));
  const rest = media.filter((u) => !have.has(new URL(u, self.registration.scope).href));
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (rest.length) await c.add(rest.shift()).catch(() => {});   // 1 つ失敗しても 止めない
  }));
}
self.addEventListener('message', (e) => {
  if (e.data !== 'fill') return;
  filling ??= fill().catch(() => {}).finally(() => { filling = null; });
  e.waitUntil(filling);
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (NO_CACHE_HOSTS.includes(url.hostname)) return;
  // 動画ファイル（部分取得）はキャッシュしない
  if (req.headers.has('range') || req.destination === 'video' || req.destination === 'audio') return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.status === 200 || res.type === 'opaque') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: url.origin === location.origin }))
  );
});

// ファイルの しるし（tools/make-filelist.mjs が 書く）：2161495a94fa3145
// オフラインでも動くようにするための Service Worker。
// 「ネットにつながっていれば最新、つながらなければ前回の保存」を返す方式なので、
// アプリを書きかえても版番号を上げる必要はありません。
const CACHE = 'manabi-land-v1';
const NO_CACHE_HOSTS = ['www.youtube-nocookie.com', 'www.youtube.com', 'youtube.com'];

// 入れたときに files.json のファイルを全部しまっておく → ネットなしでも最初から全部動く。
// 声は 1 つ失敗しても止めない（その声はつながったときに取り直す）。
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    let list = { app: ['./', 'index.html'], media: [] };
    try { list = await (await fetch('files.json', { cache: 'no-store' })).json(); } catch {}
    await c.addAll(list.app.map((u) => new Request(u, { cache: 'reload' })));
    for (let i = 0; i < list.media.length; i += 20) {
      await Promise.all(list.media.slice(i, i + 20).map((u) =>
        caches.match(u).then((hit) => hit || c.add(u)).catch(() => {})));
    }
    await self.skipWaiting();
  })());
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

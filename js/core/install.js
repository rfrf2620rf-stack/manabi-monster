// タブレットに「アプリとして入れる」ための しらべものと ボタン。
//   ・安全な接続（https か、Chrome の設定で 安全と みなした アドレス）か
//   ・オフライン用の部品（Service Worker）が 登録できたか
//   ・Chrome が「入れられる」と 判断したか（beforeinstallprompt が 来たか）
let deferred = null;
let swState = 'まだ';
let installed = false;
const listeners = new Set();
const notify = () => listeners.forEach((f) => f());

export function initInstall() {
  addEventListener('beforeinstallprompt', (e) => { deferred = e; notify(); });
  addEventListener('appinstalled', () => { deferred = null; installed = true; notify(); });
  if (!('serviceWorker' in navigator)) swState = 'このブラウザでは使えない';
  else if (!window.isSecureContext) swState = '安全な接続ではないので使えない';
  else {
    navigator.serviceWorker.register('sw.js')
      .then(() => { swState = 'OK'; notify(); })
      .catch((e) => { swState = 'エラー：' + (e?.message || e); notify(); });
    // 声・国旗を 裏で しまってもらう（最初の画面を じゃましないよう 少し待つ。新しい版に 入れかわったときも）
    const fill = () => navigator.serviceWorker.ready.then((r) => r.active?.postMessage('fill')).catch(() => {});
    setTimeout(fill, 1500);
    navigator.serviceWorker.addEventListener('controllerchange', fill);
  }
}

// ネットなしで使うための ファイルが どれだけ しまえたか
export async function offlineCount() {
  try {
    const { app, media } = await (await fetch('files.json')).json();
    const have = new Set((await (await caches.open('manabi-land-v1')).keys()).map((r) => r.url));
    const all = [...app, ...media];
    return { all: all.length, got: all.filter((u) => have.has(new URL(u, document.baseURI).href)).length };
  } catch { return null; }
}

export function installInfo() {
  return {
    secure: window.isSecureContext,
    sw: swState,
    ready: !!deferred,
    installed: installed || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches,
  };
}

export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  e.prompt();
  const r = await e.userChoice.catch(() => null);
  notify();
  return r?.outcome === 'accepted';
}

export function onInstallChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

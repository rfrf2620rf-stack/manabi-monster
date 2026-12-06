// 進み具合の保存（タブレットの中＝localStorage に保存）
const KEY = 'manabi-land-v1';

const defaults = () => ({
  stars: 0,             // ⭐ の合計（= あいぼうの けいけんち）
  partner: null,        // { line: 'homura' } えらんだ あいぼう
  adventure: { cleared: {} },  // エリアごとに たおした数
  zukan: {},            // なかまに なった モンスター
  modules: {},          // 各モジュールが自由に使う保存場所
  daily: {},            // その日だけの記録（動画を見た時間など）
  settings: {
    voice: true,        // 読み上げ
    sound: true,        // 効果音
    videoMinutes: 20,   // 1日の動画時間（0 = 無制限）
    writeLevel: 'normal', // 書きの判定：normal / easy
    videos: [],         // おうちの人が追加した動画
  },
});

function load() {
  const d = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) return { ...d, ...s, settings: { ...d.settings, ...s.settings } };
  } catch { /* 読めないときは最初から */ }
  return d;
}

export const state = load();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 容量オーバーなど */ }
}

// モジュールごとの保存場所。ctx.progress('math').best = 5; ctx.save();
export function progress(id) {
  return (state.modules[id] ??= {});
}

// きょうの記録（日付がかわると空になる）
export function daily() {
  const d = new Date();
  const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  if (state.daily.date !== today) state.daily = { date: today };
  return state.daily;
}

// 学習記録だけ消す（設定と動画リストは残す）
export function resetProgress() {
  const keep = state.settings;
  const fresh = defaults();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh, { settings: keep });
  save();
}

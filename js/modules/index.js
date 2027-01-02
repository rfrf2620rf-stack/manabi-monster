// ホーム画面にならぶモジュールの一覧。
// 新しい学習を足すときは、_template.js をコピーして作り、ここに 1 行足すだけ。
import adventure from './adventure.js';
import math from './math.js';
import hiragana from './hiragana.js';
import kanji from './kanji.js';
import globe from './globe.js';
import japan from './japan.js';
import takara from './takara.js';
import koro from './koro.js';
import zukan from './zukan.js';
import videos from './videos.js';
import parent from './parent.js';

// さいしょの 1 つ（ぼうけん）は ホームで 大きく 出る
export const modules = [adventure, math, hiragana, kanji, takara, koro, globe, japan, zukan, videos];

// ホームには出さない画面（⚙️ から入る）
export const hiddenModules = [parent];

// アプリの中で 再生する アニメ動画の 一覧（data/videos.js で { anime: 'clock' } と 書くと 出る）
import { CLOCK_SCRIPT } from './clock-script.js';
import { clockThumb } from './clock-art.js';

export const ANIME = {
  clock: { title: 'とけいの よみかた', script: CLOCK_SCRIPT, thumb: clockThumb },
};

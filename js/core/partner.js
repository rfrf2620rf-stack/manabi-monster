// あいぼうの レベルと しんか。⭐ の合計がそのまま けいけんち になる。
import { PARTNERS } from '../data/monsters.js';

export const EVOLVE_AT = [5, 12];          // このレベルで しんか
export const needFor = (lv) => 4 + 2 * lv; // つぎのレベルまでに いる ⭐

export function levelInfo(exp) {
  let lv = 1;
  let rest = exp;
  while (rest >= needFor(lv)) { rest -= needFor(lv); lv++; }
  return { lv, into: rest, need: needFor(lv) };
}

export const stageOfLevel = (lv) => 1 + EVOLVE_AT.filter((l) => lv >= l).length;

export function lineSpec(line, stage) {
  return { ...line.base, ...line.stages[stage - 1], stage };
}

export function partnerOf(state, exp = state.stars) {
  const line = PARTNERS.find((p) => p.id === state.partner?.line);
  if (!line) return null;
  const info = levelInfo(exp);
  const stage = stageOfLevel(info.lv);
  const spec = lineSpec(line, stage);
  return { line, spec, stage, name: spec.name, attack: line.attack, nextEvolve: EVOLVE_AT.find((l) => l > info.lv), ...info };
}

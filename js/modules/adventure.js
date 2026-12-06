// ぼうけん：エリアを じゅんばんに すすみ、モンスターと べんきょうバトル
import { L } from '../lines.js';
import { AREAS, WILD, FOE_HP, BOSS_HP, WIN_BONUS } from '../data/monsters.js';
import { battle } from '../core/battle.js';
import { monsterSVG } from '../core/monster-art.js';
import { partnerOf } from '../core/partner.js';
import { questionFrom } from '../questions.js';
import { rand } from '../core/util.js';

const clearedOf = (ctx, area) => ctx.state.adventure.cleared[area.id] || 0;
const isUnlocked = (ctx, i) => i === 0 || clearedOf(ctx, AREAS[i - 1]) >= AREAS[i - 1].foes.length;

function map(body, ctx) {
  const { h } = ctx;
  const nextIdx = AREAS.findIndex((a, i) => isUnlocked(ctx, i) && clearedOf(ctx, a) < a.foes.length);
  ctx.speak(nextIdx >= 0 ? L.nextArea(AREAS[nextIdx].name) : L.allClear);

  body.append(
    h('div', { class: 'map' },
      AREAS.map((a, i) => {
        const open = isUnlocked(ctx, i);
        const n = clearedOf(ctx, a);
        const all = n >= a.foes.length;
        return h('button', {
          class: 'area-card' + (open ? '' : ' locked') + (i === nextIdx ? ' next' : '') + (all ? ' clear' : ''),
          style: `--a1:${a.bg[0]};--a2:${a.bg[1]};--i:${i}`,
          disabled: !open,
          onClick: () => ctx.go('adventure/' + i),
        },
        h('span', { class: 'area-no' }, i + 1),
        h('span', { class: 'area-icon' }, open ? a.icon : '🔒'),
        h('span', { class: 'area-name' }, a.name),
        h('span', { class: 'area-steps' },
          a.foes.map((id, k) => {
            const boss = k === a.foes.length - 1;
            if (k < n) return h('span', { class: 'step won', html: monsterSVG(WILD[id]) });
            return h('span', { class: 'step' + (k === n && open ? ' now' : '') }, boss ? '👑' : '？');
          })),
        all ? h('span', { class: 'area-clear' }, 'クリア！') : null,
        i === nextIdx ? h('span', { class: 'area-here', html: monsterSVG(partnerOf(ctx.state).spec) }) : null);
      })));
}

function fight(body, ctx, idx) {
  const area = AREAS[idx];
  if (!area || !isUnlocked(ctx, idx)) return ctx.go('adventure', { replace: true });
  const n = clearedOf(ctx, area);
  // まだの あいてが いれば つぎの あいて、ぜんぶ たおしていたら ランダムで もういちど
  const k = n < area.foes.length ? n : rand(0, area.foes.length - 1);
  const id = area.foes[k];
  const boss = k === area.foes.length - 1;
  const p = partnerOf(ctx.state);

  return battle(body, ctx, {
    foe: { spec: WILD[id], name: WILD[id].name },
    hp: boss ? BOSS_HP : FOE_HP,
    boss,
    partner: { spec: p.spec, name: p.name, lv: p.lv, attack: p.attack },
    bg: area.bg,
    bonus: WIN_BONUS,
    make: () => questionFrom(ctx, area.q),
    onWin: () => {
      const cleared = ctx.state.adventure.cleared;
      cleared[area.id] = Math.max(cleared[area.id] || 0, k + 1);
      const isNew = !ctx.state.zukan[id];
      ctx.state.zukan[id] = true;
      ctx.save();
      return isNew;
    },
    onExit: () => ctx.back(),
  });
}

export default {
  id: 'adventure',
  title: 'ぼうけん',
  icon: '🗺️',
  color: '#ff7a59',
  badge: (ctx) => {
    const done = AREAS.filter((a) => clearedOf(ctx, a) >= a.foes.length).length;
    return `エリア ${Math.min(done + 1, AREAS.length)}`;
  },
  mount(body, ctx, [arg]) {
    if (arg != null && arg !== '') return fight(body, ctx, Number(arg));
    return map(body, ctx);
  },
};

// ずかん：なかまに なった モンスターと、あいぼうの しんかの すがた
import { L } from '../lines.js';
import { WILD, AREAS } from '../data/monsters.js';
import { monsterSVG } from '../core/monster-art.js';
import { lineSpec, partnerOf } from '../core/partner.js';

function entries(ctx) {
  const p = partnerOf(ctx.state);
  const list = [];
  if (p) {
    p.line.stages.forEach((_, i) => {
      const spec = lineSpec(p.line, i + 1);
      list.push({ spec, name: spec.name, got: p.stage >= i + 1, partner: true });
    });
  }
  for (const a of AREAS) for (const id of a.foes) list.push({ spec: WILD[id], name: WILD[id].name, got: !!ctx.state.zukan[id] });
  return list;
}

export default {
  id: 'zukan',
  title: 'ずかん',
  icon: '📘',
  color: '#ff9f43',
  badge: (ctx) => `${Object.keys(ctx.state.zukan).length} / ${Object.keys(WILD).length}`,

  mount(body, ctx) {
    const { h } = ctx;
    const list = entries(ctx);
    const got = Object.keys(ctx.state.zukan).length;
    ctx.speak(got ? L.zukanCount(got) : L.zukanEmpty);
    body.append(
      h('div', { class: 'zukan' },
        list.map((e, i) =>
          h('button', {
            class: 'zukan-card' + (e.got ? '' : ' unknown') + (e.partner ? ' partner' : ''),
            disabled: !e.got,
            onClick: (ev) => {
              ctx.speak(e.name);
              ev.currentTarget.querySelector('.zukan-mon').animate(
                [{ transform: 'translateY(0)' }, { transform: 'translateY(-24px)' }, { transform: 'translateY(0)' }],
                { duration: 400, easing: 'ease-out' });
            },
          },
          h('span', { class: 'zukan-no' }, `No.${String(i + 1).padStart(2, '0')}`),
          h('span', { class: 'zukan-mon', html: monsterSVG(e.spec) }),
          h('span', { class: 'zukan-name' }, e.got ? e.name : '？？？')))));
  },
};

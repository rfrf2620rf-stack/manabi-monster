// モンスターの絵を部品の組み合わせで描く（SVG）。画像ファイルなしで何体でも作れる。
// 絵を差しかえたいときは、spec に img: 'images/xxx.png' を書けばその画像を使う。
//
// spec の例：{ c: '#ff9f43', shape: 'round', ear: 'flame', tail: 'flame', wing: true, mark: 'stripe', eye: 'big', mouth: 'fang', crown: true }
//   shape: round | pear | wide | bean
//   ear:   cat | bunny | horn | leaf | flame | fin | antenna | none
//   tail:  flame | leaf | fish | curl | none
//   eye:   big | sleepy | one
//   mouth: smile | fang | o
//   mark:  spots | stripe | none
// stage: 1（こども）〜 3（さいごの すがた）。数字が大きいほど大きく、しっぽや羽がつく。
const OUT = '#3b2f4a';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(amt < 0 ? x * (1 + amt) : x + (255 - x) * amt));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

const SHAPES = { round: [60, 55], pear: [50, 62], wide: [70, 48], bean: [56, 58] };

export function monsterSVG(sp, stage = sp.stage || 2) {
  if (sp.img) return `<img src="${sp.img}" alt="" draggable="false">`;
  const c = sp.c;
  const c2 = sp.c2 || shade(c, 0.6);
  const dk = shade(c, -0.22);
  const S = `stroke="${OUT}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
  let [rx, ry] = SHAPES[sp.shape] || SHAPES.round;
  if (stage === 1) { const m = (rx + ry) / 2; rx = rx * 0.5 + m * 0.5; ry = ry * 0.5 + m * 0.5; }
  const cx = 100, cy = 120;
  const top = cy - ry;
  const e = stage === 1 ? 0.65 : 1;
  const back = [];
  const front = [];

  // --- 羽（うしろ） ---
  if (stage === 3 || sp.wing === 'always') {
    if (sp.wing) {
      const wing = `<path d="M${cx - rx * 0.55},${cy - ry * 0.25} Q${cx - rx - 44},${cy - ry - 40} ${cx - rx - 36},${cy + 4} Q${cx - rx - 20},${cy - 8} ${cx - rx - 12},${cy + 16} Q${cx - rx * 0.9},${cy + 4} ${cx - rx * 0.7},${cy + ry * 0.2} Z" fill="${c2}" ${S}/>`;
      back.push(wing, `<g transform="translate(200 0) scale(-1 1)">${wing}</g>`);
    }
  }

  // --- しっぽ（うしろ） ---
  if (stage >= 2 && sp.tail && sp.tail !== 'none') {
    const sx = cx + rx * 0.7, sy = cy + ry * 0.45;
    const tx = cx + rx + 28, ty = cy - 6;
    const curve = `M${sx},${sy} Q${cx + rx + 30},${cy + ry * 0.6} ${tx},${ty}`;
    back.push(`<path d="${curve}" fill="none" stroke="${OUT}" stroke-width="20" stroke-linecap="round"/>`,
      `<path d="${curve}" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"/>`);
    if (sp.tail === 'flame') {
      back.push(`<path d="M${tx - 12},${ty + 4} Q${tx - 18},${ty - 22} ${tx},${ty - 42} Q${tx + 4},${ty - 24} ${tx + 12},${ty - 28} Q${tx + 24},${ty - 8} ${tx + 12},${ty + 6} Z" fill="#ff7b39" ${S}/>`,
        `<path d="M${tx - 5},${ty + 2} Q${tx - 8},${ty - 14} ${tx + 1},${ty - 26} Q${tx + 10},${ty - 10} ${tx + 6},${ty + 2} Z" fill="#ffd23f"/>`);
    } else if (sp.tail === 'leaf') {
      back.push(`<path d="M${tx},${ty} Q${tx - 4},${ty - 40} ${tx + 34},${ty - 40} Q${tx + 30},${ty - 4} ${tx},${ty} Z" fill="#7bd389" ${S}/>`,
        `<path d="M${tx + 2},${ty - 2} L${tx + 24},${ty - 30}" stroke="${shade('#7bd389', -0.3)}" stroke-width="3"/>`);
    } else if (sp.tail === 'fish') {
      back.push(`<path d="M${tx - 4},${ty + 4} Q${tx + 10},${ty - 34} ${tx + 34},${ty - 30} Q${tx + 18},${ty - 6} ${tx + 36},${ty + 18} Q${tx + 10},${ty + 22} ${tx - 4},${ty + 4} Z" fill="${c2}" ${S}/>`);
    } else if (sp.tail === 'curl') {
      back.push(`<circle cx="${tx + 6}" cy="${ty - 10}" r="13" fill="${c}" ${S}/>`, `<circle cx="${tx + 6}" cy="${ty - 10}" r="5" fill="${dk}"/>`);
    }
  }

  // --- 耳・つの・あたまの飾り（うしろ） ---
  const ear = sp.ear || 'none';
  if (ear === 'cat') {
    for (const s of [-1, 1]) {
      back.push(`<path d="M${cx + s * rx * 0.78},${top + ry * 0.5} L${cx + s * rx * 0.66},${top - 30 * e} L${cx + s * rx * 0.18},${top + ry * 0.12} Z" fill="${c}" ${S}/>`,
        `<path d="M${cx + s * rx * 0.66},${top + ry * 0.3} L${cx + s * rx * 0.62},${top - 14 * e} L${cx + s * rx * 0.36},${top + ry * 0.16} Z" fill="#ffb3c7"/>`);
    }
  } else if (ear === 'bunny') {
    for (const s of [-1, 1]) {
      const ex = cx + s * rx * 0.36, ey = top - 18 * e;
      back.push(`<ellipse cx="${ex}" cy="${ey}" rx="${13 * e}" ry="${38 * e}" transform="rotate(${s * 12} ${ex} ${ey})" fill="${c}" ${S}/>`,
        `<ellipse cx="${ex}" cy="${ey + 4}" rx="${6 * e}" ry="${26 * e}" transform="rotate(${s * 12} ${ex} ${ey})" fill="#ffb3c7"/>`);
    }
  } else if (ear === 'horn') {
    for (const s of [-1, 1]) {
      back.push(`<path d="M${cx + s * rx * 0.5},${top + 14} L${cx + s * rx * 0.62},${top - 28 * e} L${cx + s * rx * 0.18},${top + 8} Z" fill="#fff3c4" ${S}/>`);
    }
  } else if (ear === 'leaf') {
    back.push(`<path d="M${cx},${top + 6} L${cx},${top - 14 * e}" stroke="${OUT}" stroke-width="5"/>`,
      `<path d="M${cx},${top - 14 * e} Q${cx + 28 * e},${top - 48 * e} ${cx + 48 * e},${top - 24 * e} Q${cx + 24 * e},${top - 4 * e} ${cx},${top - 14 * e} Z" fill="#7bd389" ${S}/>`,
      `<path d="M${cx},${top - 12 * e} Q${cx - 18 * e},${top - 36 * e} ${cx - 32 * e},${top - 18 * e} Q${cx - 16 * e},${top - 4 * e} ${cx},${top - 12 * e} Z" fill="#a3e4a8" ${S}/>`);
  } else if (ear === 'flame') {
    back.push(`<path d="M${cx - 20 * e},${top + 12} Q${cx - 30 * e},${top - 24 * e} ${cx - 6 * e},${top - 50 * e} Q${cx - 2 * e},${top - 28 * e} ${cx + 10 * e},${top - 34 * e} Q${cx + 32 * e},${top - 10 * e} ${cx + 20 * e},${top + 12} Z" fill="#ff7b39" ${S}/>`,
      `<path d="M${cx - 10 * e},${top + 8} Q${cx - 14 * e},${top - 14 * e} ${cx},${top - 30 * e} Q${cx + 14 * e},${top - 10 * e} ${cx + 10 * e},${top + 8} Z" fill="#ffd23f"/>`);
  } else if (ear === 'fin') {
    back.push(`<path d="M${cx - 20},${top + 10} Q${cx - 6},${top - 40 * e} ${cx + 26 * e},${top - 28 * e} Q${cx + 12},${top - 8} ${cx + 20},${top + 10} Z" fill="${c2}" ${S}/>`);
  } else if (ear === 'antenna') {
    for (const s of [-1, 1]) {
      back.push(`<path d="M${cx + s * rx * 0.25},${top + 8} Q${cx + s * rx * 0.3},${top - 14 * e} ${cx + s * rx * 0.45},${top - 26 * e}" fill="none" stroke="${OUT}" stroke-width="4"/>`,
        `<circle cx="${cx + s * rx * 0.45}" cy="${top - 26 * e}" r="${8 * e}" fill="${c2}" ${S}/>`);
    }
  }

  // --- 足（からだの下） ---
  for (const s of [-1, 1]) back.push(`<ellipse cx="${cx + s * rx * 0.42}" cy="${cy + ry * 0.86}" rx="17" ry="11" fill="${dk}" ${S}/>`);

  // --- からだ ---
  const k1 = ry * 1.333, k2 = ry * 0.9 * 1.333;
  const body = `<path d="M${cx - rx},${cy} C${cx - rx},${cy - k1} ${cx + rx},${cy - k1} ${cx + rx},${cy} C${cx + rx},${cy + k2} ${cx - rx},${cy + k2} ${cx - rx},${cy} Z" fill="${c}" ${S}/>`;
  front.push(`<ellipse cx="${cx}" cy="${cy + ry * 0.32}" rx="${rx * 0.56}" ry="${ry * 0.48}" fill="${c2}"/>`);

  // もよう
  if (stage >= 2 && sp.mark === 'spots') {
    front.push(`<circle cx="${cx - rx * 0.62}" cy="${cy - ry * 0.38}" r="7" fill="${dk}" opacity=".5"/>`,
      `<circle cx="${cx + rx * 0.66}" cy="${cy - ry * 0.3}" r="5" fill="${dk}" opacity=".5"/>`,
      `<circle cx="${cx + rx * 0.5}" cy="${cy - ry * 0.6}" r="4" fill="${dk}" opacity=".5"/>`);
  }
  if (stage >= 2 && sp.mark === 'stripe') {
    for (const dx of [-14, 0, 14]) front.push(`<path d="M${cx + dx - 5},${top + 6} L${cx + dx},${top + 18} L${cx + dx + 5},${top + 6}" fill="none" stroke="${dk}" stroke-width="5"/>`);
  }

  // 手
  for (const s of [-1, 1]) {
    const ax = cx + s * rx * 0.9, ay = cy + ry * 0.2;
    front.push(`<ellipse cx="${ax}" cy="${ay}" rx="10" ry="15" transform="rotate(${s * -28} ${ax} ${ay})" fill="${c}" ${S}/>`);
  }

  // 目
  const er = Math.min(rx, ry) * (stage === 1 ? 0.24 : 0.2);
  const ey = cy - ry * 0.12;
  const eye = (x, r) => `<ellipse cx="${x}" cy="${ey}" rx="${r}" ry="${r * 1.12}" fill="#fff" stroke="${OUT}" stroke-width="3"/>` +
    `<circle cx="${x + r * 0.08}" cy="${ey + r * 0.18}" r="${r * 0.64}" fill="${OUT}"/>` +
    `<circle cx="${x - r * 0.16}" cy="${ey - r * 0.12}" r="${r * 0.26}" fill="#fff"/>` +
    `<circle cx="${x + r * 0.3}" cy="${ey + r * 0.42}" r="${r * 0.12}" fill="#fff"/>`;
  if (sp.eye === 'one') front.push(eye(cx, er * 1.6));
  else if (sp.eye === 'sleepy') {
    for (const s of [-1, 1]) front.push(`<path d="M${cx + s * rx * 0.36 - er},${ey + 2} Q${cx + s * rx * 0.36},${ey - er * 1.1} ${cx + s * rx * 0.36 + er},${ey + 2}" fill="none" stroke="${OUT}" stroke-width="5"/>`);
  } else for (const s of [-1, 1]) front.push(eye(cx + s * rx * 0.36, er));

  // ほっぺ
  for (const s of [-1, 1]) front.push(`<ellipse cx="${cx + s * rx * 0.64}" cy="${ey + er * 1.4}" rx="${er * 0.7}" ry="${er * 0.42}" fill="#ff8fab" opacity=".6"/>`);

  // 口
  const my = ey + er * 1.55;
  if (sp.mouth === 'o') front.push(`<ellipse cx="${cx}" cy="${my + 3}" rx="6" ry="7" fill="#7a2e3a" ${S} stroke-width="3"/>`);
  else {
    front.push(`<path d="M${cx - 9},${my} Q${cx},${my + 10} ${cx + 9},${my}" fill="none" stroke="${OUT}" stroke-width="3.5"/>`);
    if (sp.mouth === 'fang' || (stage === 3 && sp.mouth !== 'smile')) front.push(`<path d="M${cx + 2},${my + 3} L${cx + 5},${my + 10} L${cx + 8},${my + 2} Z" fill="#fff" stroke="${OUT}" stroke-width="2"/>`);
  }

  // かんむり
  if (sp.crown) {
    front.push(`<path d="M${cx - 24},${top + 6} L${cx - 24},${top - 18} L${cx - 12},${top - 6} L${cx},${top - 26} L${cx + 12},${top - 6} L${cx + 24},${top - 18} L${cx + 24},${top + 6} Z" fill="#ffd23f" ${S}/>`,
      `<circle cx="${cx}" cy="${top - 4}" r="4" fill="#ff5d8f"/>`);
  }

  // 羽やしっぽが わくから 大きく はみ出さないように ちぢめる（すこしなら はみ出してよい）
  const hasWing = stage === 3 && sp.wing;
  const hasTail = stage >= 2 && sp.tail && sp.tail !== 'none';
  const half = Math.max(rx + 6, hasWing ? rx + 48 : 0, hasTail ? rx + 66 : 0);
  const scale = Math.min([0, 0.74, 0.86, 1][stage] || 1, 112 / half);
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<ellipse cx="100" cy="190" rx="${rx * 0.9 * scale}" ry="7" fill="rgba(0,0,0,.13)"/>
<g transform="translate(100 190) scale(${scale}) translate(-100 -190)">${back.join('')}${body}${front.join('')}</g></svg>`;
}

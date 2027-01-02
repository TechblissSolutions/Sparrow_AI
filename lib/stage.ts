// A technology brand's LinkedIn post: its logo colours, a lit studio floor, and one solid 3D object per idea.
// Code draws it, so every word is exact and no picture has to be generated.
import sharp from 'sharp';
import type { Copy, Diagram } from './artwork';
import { clean, diagramOf, sheet, type Who } from './poster';

export type Theme = { primary: string; warm: string; tagline: string };

const W = 1080, H = 1350, S = 2, M = 72, WIDE = W - 2 * M;
const NIGHT = '#050a18', MIST = '#a9b8da', WHITE = '#ffffff';

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** k of colour a over colour b. */
const mix = (a: string, b: string, k: number) => `#${rgb(a).map((v, i) => Math.round(v * k + rgb(b)[i] * (1 - k)).toString(16).padStart(2, '0')).join('')}`;

type Stage = ReturnType<typeof stage>;
function stage(theme: Theme) {
  const s = sheet(NIGHT);
  let n = 0;
  const gradient = (stops: [number, string, number?][], [x1, y1, x2, y2] = [0, 0, 0, 1]) => {
    const id = `g${n++}`;
    s.raw(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`);
    return `url(#${id})`;
  };
  /** A soft pool of light. */
  const glow = (cx: number, cy: number, rx: number, ry: number, colour: string, strength: number) => {
    const id = `r${n++}`;
    s.raw(`<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${strength}"/><stop offset="0.45" stop-color="${colour}" stop-opacity="${strength * 0.38}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`);
  };
  /** The floor the object stands on: a horizon of light and lines running into it. */
  const floor = (y: number) => {
    glow(W / 2, y, 760, 300, theme.primary, 0.5);
    let lines = '';
    for (let i = -9; i <= 9; i++) lines += `M${W / 2 + i * 46} ${y} L${W / 2 + i * 260} ${H} `;
    for (let k = 1; k <= 8; k++) lines += `M0 ${y + (H - y) * (k / 8) ** 2} H${W} `;
    const id = `f${n++}`;
    s.raw(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y}" x2="0" y2="${H}"><stop offset="0" stop-color="${theme.primary}" stop-opacity="0"/><stop offset="1" stop-color="${theme.primary}" stop-opacity="0.4"/></linearGradient><path d="${lines}" stroke="url(#${id})" stroke-width="1.5" fill="none"/>`);
    s.raw(`<rect x="0" y="${y - 1}" width="${W}" height="2" fill="${gradient([[0, theme.primary, 0], [0.5, '#bfe0ff', 0.9], [1, theme.primary, 0]], [0, 0, 1, 0])}"/>`);
  };
  /** A solid block seen from slightly above: the front face, the top and the right side. */
  const block = (x: number, y: number, w: number, h: number, colour: string, d = 26, o: { lit?: boolean } = {}) => {
    const k = d * 0.62;
    if (o.lit) glow(x + w / 2, y + h / 2, w * 1.05, h * 0.9 + 70, colour, 0.55);
    s.raw(`<ellipse cx="${x + w / 2 + d / 2}" cy="${y + h + 8}" rx="${w * 0.66}" ry="16" fill="#000" opacity="0.5"/>`);
    s.raw(`<path d="M${x} ${y} L${x + d} ${y - k} H${x + w + d} L${x + w} ${y} Z" fill="${gradient([[0, mix(WHITE, colour, 0.5)], [1, mix(WHITE, colour, 0.22)]])}"/>`);
    s.raw(`<path d="M${x + w} ${y} L${x + w + d} ${y - k} V${y + h - k} L${x + w} ${y + h} Z" fill="${mix(colour, '#000000', 0.48)}"/>`);
    s.raw(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${gradient([[0, colour], [1, mix(colour, NIGHT, 0.42)]], [0, 0, 0.35, 1])}"/>`);
    s.raw(`<path d="M${x} ${y + h} V${y} H${x + w}" stroke="#fff" stroke-opacity="0.65" stroke-width="2" fill="none"/>`);
  };
  /** A pane of frosted glass with a bright edge. */
  const glass = (x: number, y: number, w: number, h: number, r = 22, edge = WHITE) => {
    s.raw(`<rect x="${x}" y="${y + 14}" width="${w}" height="${h}" rx="${r}" fill="#000" opacity="0.35"/>`);
    s.raw(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${gradient([[0, mix(theme.primary, '#17223f', 0.22), 0.96], [1, '#0b1228', 0.96]], [0, 0, 0.5, 1])}" stroke="${gradient([[0, edge, 0.6], [0.45, edge, 0.08], [1, theme.primary, 0.4]], [0, 0, 1, 1])}" stroke-width="2"/>`);
  };
  /** A glossy numbered bead. */
  const bead = async (cx: number, cy: number, r: number, colour: string, label: string) => {
    glow(cx, cy, r * 2.4, r * 2.4, colour, 0.5);
    const id = `b${n++}`;
    s.raw(`<radialGradient id="${id}" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="${mix(WHITE, colour, 0.65)}"/><stop offset="0.5" stop-color="${colour}"/><stop offset="1" stop-color="${mix(colour, '#000000', 0.55)}"/></radialGradient><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>`);
    await s.words(label, 'display', r * 0.95, cx - r, cy - r, r * 2, NIGHT, { align: 'centre', middle: true, height: r * 2 });
  };
  return { ...s, theme, gradient, glow, floor, block, glass, bead };
}

const centre = { align: 'centre', middle: true } as const;

/** The object for each kind of diagram, standing between `top` and 1200. */
const SCENES: Record<Exclude<Diagram['type'], 'system'>, (t: Stage, labels: string[], top: number) => Promise<void>> = {
  async stairs(t, labels, top) {
    const n = labels.length, d = 30, gap = 14, w = (WIDE - d - gap * (n - 1)) / n, base = 1180, tall = base - top - 150;
    t.floor(base - 50);
    for (const [i, label] of labels.entries()) {
      const h = tall * (0.3 + (0.7 * i) / Math.max(1, n - 1)), x = M + i * (w + gap), y = base - h, last = i === n - 1;
      t.block(x, y, w, h, last ? t.theme.warm : mix(t.theme.primary, '#14224a', 0.35 + (0.65 * i) / Math.max(1, n - 1)), d, { lit: last });
      await t.words(String(i + 1), 'display', n > 4 ? 76 : 104, x, base - 130, w, last ? NIGHT : WHITE, { align: 'centre' });
      await t.words(label, 'display', n > 3 ? 32 : 40, x + 4, y - 130, w - 8, last ? t.theme.warm : WHITE, { height: 100, align: 'centre', middle: true, leading: 0.98 });
    }
  },
  async funnel(t, labels, top) {
    const n = labels.length, gap = 30, h = Math.min(132, (1150 - top - gap * (n - 1)) / n), cx = W / 2;
    t.floor(1140);
    for (let i = n - 1; i >= 0; i--) {
      const y = top + 36 + i * (h + gap), rx = 440 - i * (220 / Math.max(1, n - 1)), low = rx - 34, ry = rx * 0.085, last = i === n - 1;
      const colour = last ? t.theme.warm : mix(t.theme.primary, '#14224a', 0.45 + (0.55 * i) / Math.max(1, n - 1));
      if (last) t.glow(cx, y + h / 2, rx * 1.5, h * 1.5, colour, 0.6);
      t.raw(`<path d="M${cx - rx} ${y} A${rx} ${ry} 0 0 0 ${cx + rx} ${y} L${cx + low} ${y + h} A${low} ${ry} 0 0 1 ${cx - low} ${y + h} Z" fill="${t.gradient([[0, mix(colour, '#000000', 0.55)], [0.32, colour], [0.5, mix(WHITE, colour, 0.18)], [1, mix(colour, '#000000', 0.5)]], [0, 0, 1, 0])}"/>`);
      t.raw(`<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${mix(WHITE, colour, 0.28)}" stroke="#fff" stroke-opacity="0.6" stroke-width="2"/>`);
      await t.words(labels[i], 'display', 50, cx - low + 20, y + ry * 0.6, 2 * low - 40, last ? NIGHT : WHITE, { ...centre, height: h - ry * 0.3 });
    }
  },
  async leak(t, [inflow, ...leaks], top) {
    t.floor(1130);
    t.block(M, top + 24, WIDE - 30, 120, t.theme.primary, 30, { lit: true });
    await t.words(inflow, 'display', 58, M + 30, top + 24, WIDE - 90, WHITE, { ...centre, height: 120 });
    const first = top + 200, step = Math.min(132, (1190 - first) / 3);
    t.raw(`<rect x="${M + 45}" y="${top + 144}" width="10" height="${first + 2 * step + 50 - top - 144}" rx="5" fill="${t.gradient([[0, t.theme.primary], [1, t.theme.warm]])}"/>`);
    for (let i = 0; i < 3; i++) {
      const y = first + i * step, x = M + 140;
      t.raw(`<path d="M${M + 50} ${y + 56} H${x}" stroke="${t.theme.warm}" stroke-width="5" stroke-dasharray="4 12" stroke-linecap="round"/>`);
      t.glass(x, y, WIDE - 140, step - 22, 22, t.theme.warm);
      await t.bead(M + 50, y + 56, 30, t.theme.warm, '!');
      await t.words(leaks[i] ?? '', 'display', 44, x + 36, y, WIDE - 210, WHITE, { height: step - 22, middle: true });
    }
  },
  async versus(t, [a, b, ...rest], top) {
    t.floor(1150);
    const w = 440, y = top + 20, h = 1180 - y;
    for (const side of [0, 1]) {
      const good = side === 1, x = good ? M + w + 56 : M, up = good ? 0 : 38;
      if (good) { t.glow(x + w / 2, y + h / 2, w, h * 0.7, t.theme.primary, 0.65); t.block(x, y, w - 26, h, mix(t.theme.primary, '#14224a', 0.85), 26); }
      else t.glass(x, y + up, w, h - up);
      await t.words(good ? b : a, 'display', 50, x + 30, y + up + 18, w - 86, good ? WHITE : MIST, { ...centre, height: 110, leading: 0.98 });
      for (let i = 0; i < 3; i++) {
        const row = y + up + 148 + i * ((h - up - 160) / 3), cy = row + 44;
        t.raw(`<rect x="${x + 28}" y="${row - 8}" width="${w - (good ? 82 : 56)}" height="1.5" fill="#fff" opacity="0.18"/>`);
        t.raw(good ? `<circle cx="${x + 56}" cy="${cy}" r="24" fill="${t.theme.warm}"/><path d="M${x + 45} ${cy} l8 9 l15 -17" stroke="${NIGHT}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
          : `<circle cx="${x + 56}" cy="${cy}" r="24" fill="#fff" opacity="0.08"/><path d="M${x + 47} ${cy - 9} l18 18 M${x + 65} ${cy - 9} l-18 18" stroke="${MIST}" stroke-width="5" stroke-linecap="round"/>`);
        await t.words(rest[side * 3 + i] ?? '', 'text', 36, x + 96, row, w - 150, good ? WHITE : MIST, { height: 90, middle: true, leading: 1 });
      }
    }
  },
  async matrix(t, [xAxis, yAxis, tl, tr, bl, br], top) {
    t.floor(1130);
    await t.words(`\u2191 ${yAxis}`, 'text', 30, M, top - 6, WIDE, MIST, { height: 40 });
    const w = 444, h = Math.min(270, (1112 - top - 72) / 2), y = top + 46;
    for (const [i, label] of [tl, tr, bl, br].entries()) {
      const x = M + (i % 2) * (w + 36), yy = y + Math.floor(i / 2) * (h + 30);
      if (i === 1) t.block(x, yy, w - 24, h, t.theme.warm, 24, { lit: true });
      else t.glass(x, yy, w, h, 14);
      await t.words(label, 'display', 52, x + 30, yy, w - 80, i === 1 ? NIGHT : i === 2 ? MIST : WHITE, { ...centre, height: h });
    }
    await t.words(`${xAxis} \u2192`, 'text', 30, M, y + 2 * h + 48, WIDE, MIST, { height: 40, align: 'centre' });
  },
  async equation(t, [result, t1, t2, b1, b2], top) {
    t.floor(1130);
    t.block(M, top + 30, WIDE - 30, 190, t.theme.warm, 30, { lit: true });
    await t.words(result, 'display', 80, M + 30, top + 30, WIDE - 90, NIGHT, { ...centre, height: 190 });
    t.raw(`<path d="M505 ${top + 252} h70 M505 ${top + 282} h70" stroke="#fff" stroke-width="10" stroke-linecap="round"/>`);
    const y = top + 320, h = Math.min(150, (1180 - y - 50) / 2);
    for (const [row, pair] of [[t1, t2], [b1, b2]].entries()) {
      const yy = y + row * (h + 52);
      for (const [i, label] of pair.entries()) {
        const x = M + i * 500;
        t.glass(x, yy, 436, h);
        await t.words(label, 'display', 46, x + 24, yy, 388, WHITE, { ...centre, height: h });
      }
      t.raw(`<path d="M${W / 2 - 14} ${yy + h / 2 - 14} l28 28 m0 -28 l-28 28" stroke="${t.theme.warm}" stroke-width="7" stroke-linecap="round"/>`);
    }
    t.raw(`<rect x="${M}" y="${y + h + 22}" width="${WIDE}" height="6" rx="3" fill="#fff"/>`);
  },
};

/** One colour per branch of the map: the mark, the strong label and the pale one. */
const BRANCHES = [['#2f9e5b', '#cdeed8', '#e6f6ec'], ['#e0567a', '#fbd3dd', '#fdeaef'], ['#e98a15', '#fde0b8', '#feefdb'], ['#6a5acd', '#ddd7fa', '#eeebfd'], ['#1e88c7', '#cbe7f8', '#e6f3fc'], ['#14958a', '#c6ebe7', '#e3f5f3']];
const INK = '#141b2d', SOFT = '#6b7285';

/** The cheat sheet: a white page, the subject mapped as a tree, and what each line does beside it. */
async function cheatsheet(copy: Copy, who: Who, theme: Theme, d: Diagram) {
  const t = sheet('#ffffff'), cards = d.cards!.slice(0, 6);
  const leaves = cards.map((c) => (c.rows ?? []).slice(0, 3));
  const count = cards.reduce((n, _, i) => n + 1 + leaves[i].length, 1);
  const keyword = d.keyword ?? '';

  let x = 56;
  if (who.brand) {
    const logo = await sharp(who.brand).resize({ width: 104 * S, height: 104 * S, fit: 'inside' }).png().toBuffer();
    const m = await sharp(logo).metadata();
    t.layers.push({ input: logo, left: x * S, top: Math.round(102 * S - (m.height ?? 0) / 2) });
    x += Math.round((m.width ?? 0) / S) + 26;
  }
  await t.words(clean(copy.headline, 60), 'display', 58, x, 48, W - 56 - x, INK, { height: 78, middle: true });
  await t.words(clean(d.muted, 60), 'text', 27, x, 132, W - 56 - x, SOFT, { height: 36 });
  t.raw(`<rect x="56" y="180" width="${W - 112}" height="3" rx="1.5" fill="${theme.primary}"/><rect x="56" y="180" width="150" height="3" rx="1.5" fill="${theme.warm}"/>`);

  const top = 206, bottom = keyword ? 1184 : 1214, step = (bottom - top) / count, pill = Math.min(34, step - 7);
  const size = Math.min(24, step * 0.56), PILL = 612, PW = W - 56 - PILL;
  const folder = (fx: number, cy: number, colour: string) => t.raw(`<path d="M${fx} ${cy - 10} q0 -3 3 -3 h8 l4 5 h12 q3 0 3 3 v14 q0 3 -3 3 h-24 q-3 0 -3 -3 z" fill="${colour}"/>`);
  const file = (fx: number, cy: number, colour: string) => t.raw(`<path d="M${fx + 2} ${cy - 13} h13 l7 7 v19 h-20 z" fill="${colour}" opacity="0.9"/><path d="M${fx + 6} ${cy - 2} h11 M${fx + 6} ${cy + 4} h11" stroke="#fff" stroke-width="2"/>`);
  /** A dotted leader to the label, and the label itself. */
  const label = async (from: number, cy: number, text: string, fill: string, strong: boolean) => {
    if (from < PILL - 24) t.raw(`<path d="M${from} ${cy} H${PILL - 12}" stroke="#c3c8d4" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/>`);
    t.raw(`<rect x="${PILL}" y="${cy - pill / 2}" width="${PW}" height="${pill}" rx="${pill / 2}" fill="${fill}"/>`);
    await t.words(text, strong ? 'display' : 'text', size * (strong ? 0.92 : 0.86), PILL + 18, cy - pill / 2, PW - 36, INK, { align: 'centre', middle: true, height: pill });
  };
  const name = async (nx: number, cy: number, text: string, strong: boolean) => {
    const face = strong ? 'display' : 'text', width = PILL - 40 - nx;
    await t.words(text, face, size * (strong ? 1.06 : 1), nx, cy - step / 2, width, INK, { height: step, middle: true });
    const last = t.layers[t.layers.length - 1], m = await sharp(last.input as Buffer).metadata();
    return nx + (m.width ?? 0) / S + 14;
  };

  let cy = top + step / 2;
  folder(58, cy, theme.primary);
  await label(await name(98, cy, who.company ?? who.name, true), cy, 'Start here', mix(theme.primary, '#ffffff', 0.16), true);
  const branchAt = cards.map((_, i) => top + step / 2 + step * (1 + leaves.slice(0, i).reduce((n, l) => n + 1 + l.length, 0)));
  const line = (path: string) => t.raw(`<path d="${path}" stroke="#aeb4c2" stroke-width="2" fill="none"/>`);
  line(`M72 ${cy + 18} V${branchAt[branchAt.length - 1]}`);
  for (const [i, card] of cards.entries()) {
    const [colour, strong, pale] = BRANCHES[i % BRANCHES.length];
    cy = branchAt[i];
    line(`M72 ${cy} H100`);
    folder(106, cy, colour);
    await label(await name(146, cy, card.title ?? '', true), cy, card.tag ?? '', strong, true);
    if (leaves[i].length) line(`M120 ${cy + 16} V${cy + step * leaves[i].length}`);
    for (const [j, row] of leaves[i].entries()) {
      const at = cy + step * (j + 1), [head, ...rest] = row.split(':');
      line(`M120 ${at} H148`);
      file(154, at, colour);
      const end = await name(190, at, head.trim(), false);
      if (rest.length) await label(end, at, rest.join(':').trim(), pale, false);
    }
  }

  await t.words(d.layer?.title ?? '', 'text', 25, 56, bottom + 14, W - 112, SOFT, { height: 34, align: 'centre' });
  if (keyword) await t.words(`Comment \u201C${keyword}\u201D and I\u2019ll send it.`, 'display', 44, 56, 1228, W - 112, mix(theme.warm, '#000000', 0.82), { height: 56, align: 'centre' });
  t.raw(`<rect x="56" y="1294" width="${W - 112}" height="1.5" fill="#dfe2ea"/>`);
  await t.words([who.company ?? who.name, who.site].filter(Boolean).join('    '), 'text', 22, 56, 1308, W - 112, SOFT, { height: 30, align: 'centre' });
  return t.finish();
}

/** A post with no diagram: a ring of light and up to three points on glass. */
async function points(t: Stage, list: string[], top: number) {
  t.floor(1150);
  const rows = list.slice(0, 3), h = 120, gap = 22, y = 1190 - rows.length * (h + gap);
  const cx = 780, cy = Math.max(top + 150, (top + y) / 2), r = Math.min(170, (y - top) / 2 - 10);
  if (r > 70) {
    t.glow(cx, cy, r * 2.6, r * 2.2, t.theme.warm, 0.42);
    t.raw(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${t.gradient([[0, t.theme.warm], [0.55, mix(WHITE, t.theme.warm, 0.3)], [1, t.theme.primary]], [0, 0, 1, 1])}" stroke-width="${r * 0.24}"/>`);
    t.raw(`<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.75}" ry="${r * 0.48}" fill="none" stroke="#bfe0ff" stroke-opacity="0.45" stroke-width="2" transform="rotate(-18 ${cx} ${cy})"/>`);
  }
  for (const [i, point] of rows.entries()) {
    const yy = y + i * (h + gap);
    t.glass(M, yy, WIDE, h);
    await t.bead(M + 66, yy + h / 2, 32, t.theme.warm, String(i + 1));
    await t.words(clean(point, 80), 'text', 36, M + 132, yy, WIDE - 160, WHITE, { height: h, middle: true, leading: 1.02 });
  }
}

/** The logo and name across the top, and who it is from along the bottom. */
async function frame(t: Stage, who: Who) {
  let x = M;
  if (who.brand) {
    const box = 84;
    const logo = await sharp(who.brand).resize({ width: (box - 16) * S, height: (box - 16) * S, fit: 'inside' }).png().toBuffer();
    const m = await sharp(logo).metadata();
    t.raw(`<rect x="${M}" y="56" width="${box}" height="${box}" rx="22" fill="#fff"/>`);
    t.layers.push({ input: logo, left: Math.round((M + box / 2) * S - (m.width ?? 0) / 2), top: Math.round((56 + box / 2) * S - (m.height ?? 0) / 2) });
    x += box + 24;
  }
  await t.words(who.company ?? who.name, 'display', 38, x, 62, 700, WHITE, { height: 46 });
  await t.words(t.theme.tagline, 'text', 24, x, 110, 700, t.theme.warm, { height: 30 });
  const from = who.photo || (who.company && who.name !== who.company) ? [who.name, who.title].filter(Boolean).join(', ') : '';
  t.raw(`<rect x="${M}" y="1250" width="${WIDE}" height="1.5" fill="#fff" opacity="0.18"/>`);
  await t.words(from || who.site, 'text', 28, M, 1274, from ? 640 : WIDE, WHITE, { height: 40, align: from ? 'left' : 'centre' });
  if (from) await t.words(who.site, 'text', 26, 760, 1276, 248, MIST, { height: 38 });
}

/** One finished 4:5 page. */
export async function drawStage(look: string, copy: Copy, who: Who, theme: Theme) {
  const d = look === 'sketch' || look === 'map' ? diagramOf(copy.diagram) : undefined;
  if (d?.type === 'system') return cheatsheet(copy, who, theme, d);
  const t = stage(theme);
  t.glow(980, 40, 820, 620, theme.primary, 0.42);
  t.glow(0, 1330, 520, 380, theme.warm, 0.2);
  t.raw(`<rect width="${W}" height="10" fill="${t.gradient([[0, theme.primary], [1, theme.warm]], [0, 0, 1, 0])}"/>`);

  // The headline in white, its answer in the warm colour beneath it.
  let first = clean(copy.headline, 90), second = clean(d?.muted || copy.subline, 90);
  if (look === 'hottake') [first, second] = [clean(copy.headline, 90), ''];
  let y = 196;
  if (look === 'hottake') {
    await t.words(clean(copy.subline, 40) || 'Unpopular opinion:', 'text', 42, M, y, WIDE, theme.warm, { height: 60 });
    y += 90;
    t.floor(1080);
    await t.words(first, 'display', 164, M, y, WIDE, WHITE, { height: 900, leading: 0.94, middle: true });
  } else {
    const big = d ? 100 : 124;
    y += await t.words(first, 'display', big, M, y, WIDE, WHITE, { height: d ? 214 : 330, leading: 0.94 }) + 22;
    if (second) y += await t.words(second, 'display', d ? 76 : 88, M, y, WIDE, theme.warm, { height: d ? 110 : 210, leading: 0.96 }) + 22;
    const top = Math.max(y + 24, d ? 470 : 560);
    if (d) {
      await SCENES[d.type as keyof typeof SCENES](t, d.labels, top);
      if (d.note) await t.words(d.note, 'text', 32, M, 1204, WIDE, second ? MIST : theme.warm, { height: 40, align: 'centre' });
    } else await points(t, copy.points ?? [], top);
  }
  await frame(t, who);

  // A fine grain keeps the gradients from banding and gives the page a printed feel.
  const grain = await sharp({ create: { width: W * S, height: H * S, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 11 } } }).greyscale().toColourspace('srgb').png().toBuffer();
  return sharp(await t.finish()).composite([{ input: grain, blend: 'soft-light' }]).png().toBuffer();
}

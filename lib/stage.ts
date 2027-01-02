// A technology brand's LinkedIn post: a clean white page in its logo colours, with one solid object per idea.
// Code draws it, so every word is exact and no picture has to be generated.
import sharp from 'sharp';
import type { Copy, Diagram } from './artwork';
import { CONTACT_ICONS } from './frame';
import { clean, diagramOf, sheet, type Who } from './poster';

export type Theme = { primary: string; warm: string; tagline: string };

const W = 1080, H = 1350, S = 2, M = 72, WIDE = W - 2 * M;
const NIGHT = '#050a18', WHITE = '#ffffff', INK = '#12395f', SOFT = '#46668a';

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** k of colour a over colour b. */
const mix = (a: string, b: string, k: number) => `#${rgb(a).map((v, i) => Math.round(v * k + rgb(b)[i] * (1 - k)).toString(16).padStart(2, '0')).join('')}`;

type Stage = ReturnType<typeof stage>;
/** The deeper shade a solid object takes, so it reads as dense coloured glass and not a pale tint. */
const solid = (colour: string) => (rgb(colour)[0] > rgb(colour)[2] ? mix(colour, '#ff6a00', 0.45) : mix(colour, '#0462d0', 0.45));
/** The light a crystal of this colour throws back: gold from the warm colours, cyan from the cool ones. */
const spark = (colour: string) => (rgb(colour)[0] > rgb(colour)[2] ? '#fcbc4c' : '#54acec');
/** A colour that is already strong stays exactly as the brand has it; a dull one is lifted to full strength. */
function vivid(hex: string, light: number) {
  const [r, g, b] = rgb(hex).map((v) => v / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d || (d / (1 - Math.abs(max + Math.min(r, g, b) - 1)) >= 0.85 && Math.abs(max + Math.min(r, g, b) - 0.9) <= 0.2)) return hex;
  const h = ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) + 6) % 6;
  const chroma = 1 - Math.abs(2 * light - 1), x = chroma * (1 - Math.abs((h % 2) - 1)), m = light - chroma / 2;
  const [cr, cg, cb] = [[chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x]][Math.floor(h)];
  return `#${[cr, cg, cb].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

function stage(theme: Theme) {
  const s = sheet(WHITE);
  /** The warm colour, dark enough to read on white. */
  const deep = theme.warm;
  let n = 0;
  const gradient = (stops: [number, string, number?][], [x1, y1, x2, y2] = [0, 0, 0, 1]) => {
    const id = `g${n++}`;
    s.raw(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`);
    return `url(#${id})`;
  };
  /** A soft pool of light. */
  const glow = (cx: number, cy: number, rx: number, ry: number, colour: string, strength: number) => {
    const id = `r${n++}`;
    s.raw(`<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${strength * 0.55}"/><stop offset="0.45" stop-color="${colour}" stop-opacity="${strength * 0.2}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`);
  };
  /** A four-pointed glint with its own small halo. */
  const sparkle = (x: number, y: number, r: number, colour = WHITE) => {
    glow(x, y, r * 1.9, r * 1.9, colour === WHITE ? theme.primary : colour, 0.9);
    const k = r * 0.14;
    s.raw(`<path d="M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z" fill="${colour}"/><circle cx="${x}" cy="${y}" r="${r * 0.16}" fill="#fff"/>`);
  };
  /** A lit rim: a bright line with its own blur around it. */
  const halo = (x: number, y: number, w: number, h: number, r: number, colour: string) => {
    const id = `h${n++}`;
    s.raw(`<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none" stroke="${colour}" stroke-width="9" opacity="0.9" filter="url(#${id})"/><rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" rx="${Math.max(2, r - 3)}" fill="none" stroke="${colour}" stroke-width="3" opacity="0.95"/>`);
  };
  /** The lit floor the objects stand on: rings of light and gold circuit lines running forward. */
  const floor = (cy: number) => {
    glow(W / 2, cy, 700, 170, theme.primary, 0.75);
    glow(W / 2, cy + 20, 420, 110, theme.warm, 0.8);
    for (const [rx, ry, o] of [[380, 52, 0.75], [470, 70, 0.5], [570, 94, 0.3]]) s.raw(`<ellipse cx="${W / 2}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${spark(theme.primary)}" stroke-width="4" opacity="${o}"/>`);
    for (const side of [-1, 1]) for (const [at, out] of [[60, 190], [190, 400], [330, 600]]) {
      const x = W / 2 + side * at, ex = W / 2 + side * out, d = `M${x} ${cy - 30} V${cy + 2} L${ex} ${cy + 52}`;
      s.raw(`<path d="${d}" fill="none" stroke="${theme.warm}" stroke-width="7" opacity="0.28"/><path d="${d}" fill="none" stroke="#fcbc4c" stroke-width="2.5" opacity="0.95"/><circle cx="${ex}" cy="${cy + 52}" r="6" fill="#fcbc4c"/>`);
    }
  };
  /** A soft coloured light under a piece of glass, as if it passed through. */
  const cast = (x: number, y: number, w: number, h: number, colour: string, opacity: number, blur = 16) => {
    const id = `s${n++}`;
    s.raw(`<filter id="${id}" x="-60%" y="-200%" width="220%" height="500%"><feGaussianBlur stdDeviation="${blur}"/></filter><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(h / 2, 30)}" fill="${colour}" opacity="${opacity}" filter="url(#${id})"/>`);
  };
  /** The shine on glass: a bright upper half, a streak of reflected light and a lit lower edge. */
  const gloss = (x: number, y: number, w: number, h: number, r: number) => {
    const top = Math.min(h * 0.42, 150);
    s.raw(`<rect x="${x + 6}" y="${y + 5}" width="${w - 12}" height="${top}" rx="${Math.max(2, r - 5)}" fill="${gradient([[0, WHITE, 0.36], [1, WHITE, 0]])}"/>`);
    const id = `c${n++}`;
    s.raw(`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath><g clip-path="url(#${id})"><path d="M${x + w * 0.56} ${y} h${w * 0.16} L${x + w * 0.3} ${y + h} h-${w * 0.16} Z" fill="#fff" opacity="0.1"/><path d="M${x + w * 0.76} ${y} h${w * 0.05} L${x + w * 0.5} ${y + h} h-${w * 0.05} Z" fill="#fff" opacity="0.14"/></g>`);
    s.raw(`<rect x="${x + r}" y="${y + h - 7}" width="${Math.max(0, w - 2 * r)}" height="3.5" rx="1.75" fill="#fff" opacity="0.55"/>`);
  };
  /** A thick block of coloured crystal: rounded, with depth behind it and light inside it. */
  const block = (x: number, y: number, w: number, h: number, colour: string, d = 26, o: { lit?: boolean } = {}) => {
    const k = d * 0.62, r = Math.min(22, h / 4, w / 4);
    if (o.lit) glow(x + w / 2, y + h / 2, w * 1.05, h * 0.9 + 70, colour, 0.55);
    cast(x + 10, y + h - 12, w + d - 20, 30, colour, 0.5);
    for (let i = d; i > 0; i -= 2) s.raw(`<rect x="${x + i}" y="${y - (k * i) / d}" width="${w}" height="${h}" rx="${r}" fill="${mix(colour, i > d - 4 ? WHITE : '#000000', i > d - 4 ? 0.45 : 0.84)}"/>`);
    const light = spark(colour);
    colour = solid(colour);
    s.raw(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${gradient([[0, mix(light, colour, 0.35)], [0.28, colour], [0.75, mix(colour, '#000000', 0.9)], [1, mix(light, colour, 0.45)]], [0, 0, 0.35, 1])}"/>`);
    gloss(x, y, w, h, r);
    halo(x, y, w, h, r, light);
    s.raw(`<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" rx="${r - 1}" fill="none" stroke="${gradient([[0, WHITE], [0.5, WHITE, 0.35], [1, WHITE, 0.9]], [0, 0, 1, 1])}" stroke-width="3.5"/>`);
    sparkle(x + w - r * 0.6, y + r * 0.6, Math.min(26, h / 4));
  };
  /** A pane of clear glass, faintly tinted, with a bright rim. */
  const panel = (x: number, y: number, w: number, h: number, r = 22, edge = theme.primary) => {
    cast(x + 14, y + h - 18, w - 28, 30, edge, 0.28, 13);
    s.raw(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${gradient([[0, WHITE], [0.5, mix(edge, WHITE, 0.1)], [1, mix(edge, WHITE, 0.24)]], [0, 0, 0.4, 1])}" stroke="${mix(edge, WHITE, 0.45)}" stroke-width="2.5"/>`);
    s.raw(`<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="${Math.max(2, r - 4)}" fill="none" stroke="#fff" stroke-width="3"/>`);
    s.raw(`<rect x="${x + 10}" y="${y + 8}" width="${w - 20}" height="${Math.min(h * 0.36, 90)}" rx="${Math.max(2, r - 8)}" fill="${gradient([[0, WHITE, 0.95], [1, WHITE, 0]])}"/>`);
  };
  /** A glossy numbered bead. */
  const bead = async (cx: number, cy: number, r: number, colour: string, label: string) => {
    glow(cx, cy, r * 2.4, r * 2.4, colour, 0.5);
    const id = `b${n++}`;
    s.raw(`<radialGradient id="${id}" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="${mix(WHITE, colour, 0.65)}"/><stop offset="0.5" stop-color="${colour}"/><stop offset="1" stop-color="${mix(colour, '#000000', 0.82)}"/></radialGradient><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})" stroke="#fff" stroke-opacity="0.8" stroke-width="2.5"/><ellipse cx="${cx}" cy="${cy - r * 0.48}" rx="${r * 0.56}" ry="${r * 0.3}" fill="#fff" opacity="0.5"/>`);
    await s.words(label, 'display', r * 0.95, cx - r, cy - r, r * 2, NIGHT, { align: 'centre', middle: true, height: r * 2 });
  };
  return { ...s, theme, deep, gradient, glow, cast, gloss, block, panel, bead, sparkle, halo, floor };
}

const centre = { align: 'centre', middle: true } as const;

/** The object for each kind of diagram, standing between `top` and 1200. */
const SCENES: Record<Exclude<Diagram['type'], 'system'>, (t: Stage, labels: string[], top: number) => Promise<void>> = {
  async stairs(t, labels, top) {
    const n = labels.length, d = 30, gap = 14, w = (WIDE - d - gap * (n - 1)) / n, base = 1076, tall = base - top - 150;
    for (const [i, label] of labels.entries()) {
      const h = tall * (0.44 + (0.56 * i) / Math.max(1, n - 1)), x = M + i * (w + gap), y = base - h, last = i === n - 1;
      t.block(x, y, w, h, last ? t.theme.warm : mix(t.theme.primary, spark(t.theme.primary), 1 - (0.15 * (n - 1 - i)) / Math.max(1, n - 1)), d, { lit: last });
      await t.words(String(i + 1), 'display', n > 4 ? 76 : 104, x, base - 130, w, last ? NIGHT : WHITE, { align: 'centre' });
      await t.words(label, 'display', n > 3 ? 32 : 40, x + 4, y - 130, w - 8, last ? t.deep : INK, { height: 100, align: 'centre', middle: true, leading: 0.98 });
    }
  },
  async funnel(t, labels, top) {
    const n = labels.length, gap = 30, h = Math.min(132, (1008 - top - gap * (n - 1)) / n), cx = W / 2;
    for (let i = n - 1; i >= 0; i--) {
      const y = top + 36 + i * (h + gap), rx = 440 - i * (220 / Math.max(1, n - 1)), low = rx - 34, ry = rx * 0.085, last = i === n - 1;
      const colour = last ? solid(t.theme.warm) : mix(t.theme.primary, '#046cd4', 1 - (0.6 * i) / Math.max(1, n - 1));
      if (last) t.glow(cx, y + h / 2, rx * 1.5, h * 1.5, colour, 0.6);
      t.raw(`<path d="M${cx - rx} ${y} A${rx} ${ry} 0 0 0 ${cx + rx} ${y} L${cx + low} ${y + h} A${low} ${ry} 0 0 1 ${cx - low} ${y + h} Z" fill="${t.gradient([[0, mix(colour, '#000000', 0.82)], [0.32, colour], [0.5, mix(WHITE, colour, 0.22)], [1, mix(colour, '#000000', 0.8)]], [0, 0, 1, 0])}"/>`);
      t.raw(`<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${mix(WHITE, colour, 0.28)}" stroke="#fff" stroke-opacity="0.6" stroke-width="2"/>`);
      for (const [at, wide, o] of [[-0.74, 16, 0.5], [-0.66, 6, 0.35], [0.7, 10, 0.3]]) t.raw(`<path d="M${cx + rx * at} ${y + ry * 1.2} L${cx + low * at} ${y + h - 2}" stroke="#fff" stroke-width="${wide}" stroke-linecap="round" opacity="${o}"/>`);
      t.raw(`<ellipse cx="${cx}" cy="${y}" rx="${rx * 0.86}" ry="${ry * 0.6}" fill="${mix(colour, WHITE, 0.75)}" opacity="0.65"/><path d="M${cx - low} ${y + h} A${low} ${ry} 0 0 0 ${cx + low} ${y + h}" stroke="#fff" stroke-width="3" opacity="0.7" fill="none"/>`);
      const light = spark(colour);
      t.raw(`<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${light}" stroke-width="5"/><path d="M${cx - low} ${y + h} A${low} ${ry} 0 0 0 ${cx + low} ${y + h}" fill="none" stroke="${light}" stroke-width="5"/>`);
      t.sparkle(cx + rx * 0.9, y + 2, 24);
      await t.words(labels[i], 'display', 50, cx - low + 20, y + ry * 0.6, 2 * low - 40, last ? NIGHT : WHITE, { ...centre, height: h - ry * 0.3 });
    }
  },
  async leak(t, [inflow, ...leaks], top) {
    t.block(M, top + 24, WIDE - 30, 120, t.theme.primary, 30, { lit: true });
    await t.words(inflow, 'display', 58, M + 30, top + 24, WIDE - 90, WHITE, { ...centre, height: 120 });
    const first = top + 200, step = Math.min(132, (1090 - first) / 3);
    t.raw(`<rect x="${M + 45}" y="${top + 144}" width="10" height="${first + 2 * step + 50 - top - 144}" rx="5" fill="${t.gradient([[0, t.theme.primary], [1, t.theme.warm]])}"/>`);
    for (let i = 0; i < 3; i++) {
      const y = first + i * step, x = M + 140, mid = y + (step - 22) / 2;
      t.raw(`<path d="M${M + 50} ${mid} H${x}" stroke="${t.theme.warm}" stroke-width="5" stroke-dasharray="4 12" stroke-linecap="round"/>`);
      t.panel(x, y, WIDE - 140, step - 22, 22, t.theme.warm);
      await t.bead(M + 50, mid, 30, t.theme.warm, '!');
      await t.words(leaks[i] ?? '', 'display', 44, x + 36, y, WIDE - 210, INK, { height: step - 22, middle: true });
    }
  },
  async versus(t, [a, b, ...rest], top) {
    const w = 440, y = top + 20, h = 1076 - y;
    for (const side of [0, 1]) {
      const good = side === 1, x = good ? M + w + 56 : M, up = good ? 0 : 38;
      if (good) { t.glow(x + w / 2, y + h / 2, w, h * 0.7, t.theme.primary, 0.65); t.block(x, y, w - 26, h, t.theme.primary, 26); }
      else t.panel(x, y + up, w, h - up);
      await t.words(good ? b : a, 'display', 50, x + 30, y + up + 18, w - 86, good ? WHITE : SOFT, { ...centre, height: 110, leading: 0.98 });
      for (let i = 0; i < 3; i++) {
        const row = y + up + 148 + i * ((h - up - 160) / 3), cy = row + 44;
        t.raw(`<rect x="${x + 28}" y="${row - 8}" width="${w - (good ? 82 : 56)}" height="1.5" fill="${good ? WHITE : INK}" opacity="0.18"/>`);
        t.raw(good ? `<circle cx="${x + 56}" cy="${cy}" r="24" fill="${t.theme.warm}"/><path d="M${x + 45} ${cy} l8 9 l15 -17" stroke="${NIGHT}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
          : `<circle cx="${x + 56}" cy="${cy}" r="24" fill="${INK}" opacity="0.07"/><path d="M${x + 47} ${cy - 9} l18 18 M${x + 65} ${cy - 9} l-18 18" stroke="${SOFT}" stroke-width="5" stroke-linecap="round"/>`);
        await t.words(rest[side * 3 + i] ?? '', 'text', 36, x + 96, row, w - 150, good ? WHITE : SOFT, { height: 90, middle: true, leading: 1 });
      }
    }
  },
  async matrix(t, [xAxis, yAxis, tl, tr, bl, br], top) {
    await t.words(`\u2191 ${yAxis}`, 'text', 30, M, top - 6, WIDE, SOFT, { height: 40 });
    const w = 444, h = Math.min(270, (1020 - top - 72) / 2), y = top + 46;
    for (const [i, label] of [tl, tr, bl, br].entries()) {
      const x = M + (i % 2) * (w + 36), yy = y + Math.floor(i / 2) * (h + 30);
      if (i === 1) t.block(x, yy, w - 24, h, t.theme.warm, 24, { lit: true });
      else t.panel(x, yy, w, h, 14);
      await t.words(label, 'display', 52, x + 30, yy, w - 80, i === 1 ? NIGHT : i === 2 ? SOFT : INK, { ...centre, height: h });
    }
    await t.words(`${xAxis} \u2192`, 'text', 30, M, y + 2 * h + 48, WIDE, SOFT, { height: 40, align: 'centre' });
  },
  async equation(t, [result, t1, t2, b1, b2], top) {
    t.block(M, top + 30, WIDE - 30, 190, t.theme.warm, 30, { lit: true });
    await t.words(result, 'display', 80, M + 30, top + 30, WIDE - 90, NIGHT, { ...centre, height: 190 });
    t.raw(`<path d="M505 ${top + 252} h70 M505 ${top + 282} h70" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>`);
    const y = top + 320, h = Math.min(150, (1076 - y - 50) / 2);
    for (const [row, pair] of [[t1, t2], [b1, b2]].entries()) {
      const yy = y + row * (h + 52);
      for (const [i, label] of pair.entries()) {
        const x = M + i * 500;
        t.panel(x, yy, 436, h);
        await t.words(label, 'display', 46, x + 24, yy, 388, INK, { ...centre, height: h });
      }
      t.raw(`<path d="M${W / 2 - 14} ${yy + h / 2 - 14} l28 28 m0 -28 l-28 28" stroke="${t.theme.warm}" stroke-width="7" stroke-linecap="round"/>`);
    }
    t.raw(`<rect x="${M}" y="${y + h + 22}" width="${WIDE}" height="6" rx="3" fill="${INK}"/>`);
  },
};

/** One colour per branch of the map: the mark, the strong label and the pale one. */
const BRANCHES = [['#2f9e5b', '#cdeed8', '#e6f6ec'], ['#e0567a', '#fbd3dd', '#fdeaef'], ['#e98a15', '#fde0b8', '#feefdb'], ['#6a5acd', '#ddd7fa', '#eeebfd'], ['#1e88c7', '#cbe7f8', '#e6f3fc'], ['#14958a', '#c6ebe7', '#e3f5f3']];

/** The cheat sheet: a white page, the subject mapped as a tree, and what each line does beside it. */
async function cheatsheet(copy: Copy, who: Who, theme: Theme, d: Diagram) {
  const t = sheet(WHITE), cards = d.cards!.slice(0, 6);
  const leaves = cards.map((c) => (c.rows ?? []).slice(0, 3));
  const count = cards.reduce((n, _, i) => n + 1 + leaves[i].length, 1);
  const keyword = d.keyword ?? '';

  let x = 56;
  if (who.brand) {
    const logo = await sharp(who.brand).resize({ width: 250 * S, height: 104 * S, fit: 'inside' }).png().toBuffer();
    const m = await sharp(logo).metadata();
    t.layers.push({ input: logo, left: x * S, top: Math.round(102 * S - (m.height ?? 0) / 2) });
    x += Math.round((m.width ?? 0) / S) + 26;
  }
  await t.words(clean(copy.headline, 60), 'display', 58, x, 48, W - 56 - x, theme.primary, { height: 78, middle: true });
  await t.words(clean(d.muted, 60), 'text', 27, x, 132, W - 56 - x, SOFT, { height: 36 });
  t.raw(`<rect x="56" y="180" width="${W - 112}" height="3" rx="1.5" fill="${theme.primary}"/><rect x="56" y="180" width="150" height="3" rx="1.5" fill="${theme.warm}"/>`);

  const top = 206, bottom = keyword ? 1044 : 1084, step = (bottom - top) / count, pill = Math.min(34, step - 7);
  const size = Math.min(24, step * 0.62), PILL = 612, PW = W - 56 - PILL;
  const badge = async (bx: number, cy: number, r: number, colour: string, text: string) => {
    t.raw(`<circle cx="${bx}" cy="${cy + 3}" r="${r}" fill="${colour}" opacity="0.35"/><circle cx="${bx}" cy="${cy}" r="${r}" fill="${colour}"/><ellipse cx="${bx}" cy="${cy - r * 0.48}" rx="${r * 0.65}" ry="${r * 0.36}" fill="#fff" opacity="0.45"/>`);
    await t.words(text, 'display', r * 1.15, bx - r, cy - r, r * 2, WHITE, { ...centre, height: r * 2 });
  };
  /** A dotted leader to the label, and the label itself. */
  const label = async (from: number, cy: number, text: string, fill: string, strong: boolean) => {
    if (from < PILL - 24) t.raw(`<path d="M${from} ${cy} H${PILL - 12}" stroke="#c3c8d4" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/>`);
    t.raw(`<rect x="${PILL + 3}" y="${cy - pill / 2 + 4}" width="${PW - 6}" height="${pill}" rx="${pill / 2}" fill="${fill}" opacity="0.5"/><rect x="${PILL}" y="${cy - pill / 2}" width="${PW}" height="${pill}" rx="${pill / 2}" fill="${fill}"/><rect x="${PILL + 10}" y="${cy - pill / 2 + 2}" width="${PW - 20}" height="${pill * 0.4}" rx="${pill * 0.2}" fill="#fff" opacity="${strong ? 0.6 : 0.5}"/><rect x="${PILL + 1}" y="${cy - pill / 2 + 1}" width="${PW - 2}" height="${pill - 2}" rx="${pill / 2}" fill="none" stroke="#fff" stroke-width="1.5"/>`);
    await t.words(text, strong ? 'display' : 'text', size * (strong ? 0.92 : 0.86), PILL + 18, cy - pill / 2, PW - 36, INK, { align: 'centre', middle: true, height: pill });
  };
  const name = async (nx: number, cy: number, text: string, strong: boolean) => {
    const face = strong ? 'display' : 'text', width = PILL - 40 - nx;
    await t.words(text, face, size * (strong ? 1.06 : 1), nx, cy - step / 2, width, INK, { height: step, middle: true });
    const last = t.layers[t.layers.length - 1], m = await sharp(last.input as Buffer).metadata();
    return nx + (m.width ?? 0) / S + 14;
  };

  let cy = top + step / 2;
  t.raw(`<circle cx="72" cy="${cy}" r="13" fill="${theme.primary}"/><circle cx="72" cy="${cy}" r="5" fill="${theme.warm}"/>`);
  await label(await name(98, cy, who.company ?? who.name, true), cy, 'Start here', mix(theme.primary, '#ffffff', 0.16), true);
  const branchAt = cards.map((_, i) => top + step / 2 + step * (1 + leaves.slice(0, i).reduce((n, l) => n + 1 + l.length, 0)));
  const line = (path: string) => t.raw(`<path d="${path}" stroke="#aeb4c2" stroke-width="2" fill="none"/>`);
  line(`M72 ${cy + 18} V${branchAt[branchAt.length - 1]}`);
  for (const [i, card] of cards.entries()) {
    const [colour, strong, pale] = BRANCHES[i % BRANCHES.length];
    cy = branchAt[i];
    line(`M72 ${cy} H100`);
    await badge(120, cy, 16, colour, String(i + 1));
    await label(await name(146, cy, card.title ?? '', true), cy, card.tag ?? '', strong, true);
    if (leaves[i].length) line(`M120 ${cy + 16} V${cy + step * leaves[i].length}`);
    for (const [j, row] of leaves[i].entries()) {
      const at = cy + step * (j + 1), [head, ...rest] = row.split(':');
      line(`M120 ${at} H148`);
      t.raw(`<circle cx="164" cy="${at}" r="6" fill="${colour}"/>`);
      const end = await name(190, at, head.trim(), false);
      if (rest.length) await label(end, at, rest.join(':').trim(), pale, false);
    }
  }

  await t.words(d.layer?.title ?? '', 'text', 25, 56, bottom + 8, W - 112, SOFT, { height: 34, align: 'centre' });
  if (keyword) await t.words(`Comment \u201C${keyword}\u201D and I\u2019ll send it.`, 'display', 44, 56, bottom + 40, W - 112, theme.warm, { height: 56, align: 'centre' });
  await brandFooter(t, who, theme);
  return t.finish();
}

/** A post with no diagram: a ring of light and up to three points on glass. */
async function points(t: Stage, list: string[], top: number) {
  const rows = list.slice(0, 3), h = 108, gap = 16, y = 1106 - rows.length * (h + gap);
  const cx = 780, cy = (top + y) / 2, r = Math.min(170, (y - top) / 2 - 24);
  if (r > 70) {
    t.glow(cx, cy, r * 2.6, r * 2.2, t.theme.warm, 0.42);
    t.raw(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${t.gradient([[0, t.theme.warm], [0.55, mix(WHITE, t.theme.warm, 0.3)], [1, t.theme.primary]], [0, 0, 1, 1])}" stroke-width="${r * 0.24}"/>`);
    t.raw(`<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.75}" ry="${r * 0.48}" fill="none" stroke="${t.theme.primary}" stroke-opacity="0.35" stroke-width="2" transform="rotate(-18 ${cx} ${cy})"/>`);
  }
  for (const [i, point] of rows.entries()) {
    const yy = y + i * (h + gap);
    t.panel(M, yy, WIDE, h);
    await t.bead(M + 66, yy + h / 2, 32, t.theme.warm, String(i + 1));
    await t.words(clean(point, 80), 'text', 36, M + 132, yy, WIDE - 160, INK, { height: h, middle: true, leading: 1.02 });
  }
}

/** The brand's footer, the same on every post: its partner icons on white, then the contact bar in its own colours. */
async function brandFooter(t: Pick<Stage, 'raw' | 'words' | 'layers'>, who: Who, theme: Theme) {
  t.raw(`<rect x="0" y="1128" width="${W}" height="${H - 1128}" fill="${WHITE}"/><linearGradient id="bar" x1="0" x2="1"><stop offset="0" stop-color="${theme.primary}"/><stop offset="0.6" stop-color="${mix(theme.primary, '#000000', 0.85)}"/><stop offset="1" stop-color="${theme.primary}"/></linearGradient><rect x="0" y="1250" width="${W}" height="100" fill="url(#bar)"/><rect x="0" y="1246" width="${W}" height="6" fill="${theme.warm}"/>`);
  /** A picture centred in a box, as large as it fits. */
  const place = async (file: Buffer, cx: number, cy: number, width: number, height: number) => {
    // Multiplied, so a logo saved on white sits on the page without a white box.
    const png = await sharp(file).trim().resize({ width: width * S, height: height * S, fit: 'inside' }).png().toBuffer();
    const m = await sharp(png).metadata();
    t.layers.push({ input: png, blend: 'multiply', left: Math.round(cx * S - (m.width ?? 0) / 2), top: Math.round(cy * S - (m.height ?? 0) / 2) });
  };
  if (who.strip) await place(who.strip, W / 2, 1188, 960, 108);
  else {
    const marks = (who.marks ?? []).slice(0, 8), gap = 78;
    for (const [i, mark] of marks.entries()) await place(mark, W / 2 + (i - (marks.length - 1) / 2) * gap, 1168, 48, 48);
    await t.words((who.services ?? []).slice(0, 4).join('    |    '), 'display', 26, M, marks.length ? 1204 : 1172, WIDE, INK, { height: 36, align: 'centre' });
  }

  // Each contact with its own icon, spread evenly across the bar.
  const list = (who.contacts?.length ? who.contacts : [who.site]).filter(Boolean).slice(0, 3);
  const slot = (W - 60) / Math.max(1, list.length), cy = 1301;
  for (const [i, value] of list.entries()) {
    const mark = CONTACT_ICONS[value.includes('@') ? 'email' : /^\+?[\d\s()-]+$/.test(value) ? 'phone' : 'web'];
    await t.words(value, 'display', 29, 30 + i * slot + 46, cy - 24, slot - 56, WHITE, { height: 48, middle: true });
    const text = t.layers.pop()!, m = await sharp(text.input as Buffer).metadata();
    const width = (m.width ?? 0) / S, x = 30 + i * slot + (slot - width - 42) / 2;
    t.layers.push({ ...text, left: Math.round((x + 42) * S) });
    t.raw(`<g transform="translate(${x},${cy - 16}) scale(1.33)" fill="none" stroke="${WHITE}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${mark}</g>`);
    if (i) t.raw(`<rect x="${30 + i * slot}" y="${cy - 22}" width="3" height="44" rx="1.5" fill="${theme.warm}"/>`);
  }
}

/** The logo and name across the top, and the brand's footer along the bottom. */
async function frame(t: Stage, who: Who) {
  let x = M;
  if (who.brand) {
    const full = await sharp(who.brand).trim().png().toBuffer(), shape = await sharp(full).metadata();
    if ((shape.width ?? 1) / (shape.height ?? 1) > 2) {
      const wide = await sharp(full).resize({ width: 420 * S, height: 128 * S, fit: 'inside' }).png().toBuffer();
      const m = await sharp(wide).metadata();
      t.layers.push({ input: wide, blend: 'multiply', left: Math.round((W * S - (m.width ?? 0)) / 2), top: Math.round(104 * S - (m.height ?? 0) / 2) });
      return brandFooter(t, who, t.theme);
    }
    const logo = await sharp(who.brand).trim().resize({ width: 260 * S, height: 116 * S, fit: 'inside' }).png().toBuffer();
    const m = await sharp(logo).metadata();
    t.layers.push({ input: logo, left: M * S, top: Math.round(100 * S - (m.height ?? 0) / 2) });
    x += Math.round((m.width ?? 0) / S) + 26;
  }
  await t.words(who.company ?? who.name, 'display', 46, x, 56, W - M - x, INK, { height: 56 });
  const from = who.photo || (who.company && who.name !== who.company) ? [who.name, who.title].filter(Boolean).join(', ') : '';
  await t.words(from || t.theme.tagline, 'text', 27, x, 116, W - M - x, t.deep, { height: 34 });
  await brandFooter(t, who, t.theme);
}

/** One finished 4:5 page. */
export async function drawStage(look: string, copy: Copy, who: Who, theme: Theme) {
  const d = look === 'sketch' || look === 'map' ? diagramOf(copy.diagram) : undefined;
  theme = { ...theme, primary: vivid(theme.primary, 0.46), warm: vivid(theme.warm, 0.5) };
  if (d?.type === 'system') return cheatsheet(copy, who, theme, d);
  const t = stage(theme);
  t.glow(980, 40, 820, 620, theme.primary, 0.42);
  t.glow(0, 1330, 520, 380, theme.warm, 0.35);
  t.glow(1000, 760, 420, 420, spark(theme.primary), 0.55);
  t.glow(60, 640, 380, 380, spark(theme.warm), 0.6);
  t.floor(1078);
  for (const [x, y, r, warm] of [[70, 110, 20, 1], [1048, 214, 17, 0], [962, 96, 13, 1], [34, 560, 15, 0], [1046, 640, 17, 1], [30, 950, 20, 1], [1046, 980, 22, 0], [1036, 420, 11, 0]]) t.sparkle(x, y, r, warm ? theme.warm : theme.primary);
  t.raw(`<rect width="${W}" height="10" fill="${t.gradient([[0, theme.primary], [1, theme.warm]], [0, 0, 1, 0])}"/>`);

  // As on the brand's own creatives: a big headline in the warm colour, the line under it in the primary.
  let first = clean(copy.headline, 90), second = clean(d?.muted || copy.subline, 90);
  if (look === 'hottake') [first, second] = [clean(copy.headline, 90), ''];
  let y = 196;
  if (look === 'hottake') {
    await t.words(clean(copy.subline, 40) || 'Unpopular opinion:', 'text', 42, M, y, WIDE, t.deep, { height: 60 });
    y += 90;
    await t.words(first, 'display', 164, M, y, WIDE, t.theme.warm, { height: 750, leading: 0.94, middle: true });
  } else {
    const big = d ? 100 : 108;
    y += await t.words(first, 'display', big, M, y, WIDE, t.theme.warm, { height: d ? 214 : 262, leading: 0.94 }) + 22;
    if (second) y += await t.words(second, 'display', d ? 70 : 72, M, y, WIDE, theme.primary, { height: d ? 110 : 160, leading: 0.96 }) + 22;
    const top = Math.max(y + 24, d ? 450 : 500);
    if (d) {
      await SCENES[d.type as keyof typeof SCENES](t, d.labels, top);
      if (d.note) {
        const text = clean(d.note, 70), wide = Math.min(WIDE, text.length * 17 + 60);
        t.raw(`<rect x="${(W - wide) / 2}" y="1082" width="${wide}" height="44" rx="22" fill="#fff" opacity="0.94"/>`);
        await t.words(text, 'text', 32, M, 1084, WIDE, INK, { height: 40, align: 'centre' });
      }
    } else await points(t, copy.points ?? [], top);
  }
  await frame(t, who);

  return t.finish();
}

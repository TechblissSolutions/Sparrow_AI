// Text-led LinkedIn posts: a blunt statement, a hand-drawn diagram or a hot take, signed by a person.
// Code draws everything, so every word is exact and no picture has to be generated.
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Copy, Diagram } from './artwork';

const font = (file: string) => join(process.cwd(), 'assets', 'fonts', file);
const FACES = {
  heavy: { family: 'Inter Ultra-Bold', file: font('Inter-ExtraBold.otf') },
  body: { family: 'Inter Medium', file: font('Inter-Medium.otf') },
  hand: { family: 'Caveat Bold', file: font('Caveat_700Bold.ttf') },
  // Scripts that Inter and Caveat do not cover.
  other: { family: 'Poppins Bold', file: font('Poppins_700Bold.ttf') },
};
type Face = keyof typeof FACES;
const W = 1080, H = 1350, S = 2, LEFT = 90, WIDTH = 900;
const INK = '#111214', GREY = '#5f636b', RED = '#d93a41', NIGHT = '#0d0e10';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (v: unknown, max: number) => { const t = String(v ?? '').replace(/[\u2010-\u2012\u2212]/g, '-').replace(/\s+/g, ' ').trim(); return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, ''); };

const NEEDS: Record<Diagram['type'], number> = { leak: 4, stairs: 3, versus: 8, matrix: 6, equation: 5, funnel: 3 };
/** The writer's diagram, or nothing when it is incomplete: a half-filled drawing looks broken. */
export function diagramOf(value: any): Diagram | undefined {
  const type = value?.type as Diagram['type'];
  if (!Object.hasOwn(NEEDS, type ?? '')) return;
  const labels = (Array.isArray(value.labels) ? value.labels : []).map((l: unknown) => clean(l, 34)).filter(Boolean);
  if (labels.length < NEEDS[type]) return;
  return { type, labels: labels.slice(0, type === 'stairs' ? 5 : type === 'funnel' ? 4 : NEEDS[type]), note: clean(value.note, 48) };
}

/** A readable brand colour for accents: pale brand colours would vanish on white. */
function accentOf(colour: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(colour ?? '');
  if (!m) return '#1d5cff';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  return l > 150 || l < 45 ? '#1d5cff' : colour;
}

function sheet(bg: string) {
  const layers: OverlayOptions[] = [];
  let lines = '';
  /** Words placed by their top edge. They shrink until they fit the box. Returns the height used. */
  async function words(value: string, face: Face, size: number, x: number, y: number, width: number, colour: string, o: { height?: number; align?: 'left' | 'centre' } = {}) {
    if (!value) return 0;
    const f = FACES[/^[\x20-\x7E\u2018\u2019\u201C\u201D\u2013\u2014\u20B9\u00D7]*$/.test(value) ? face : 'other'];
    const draw = async (s: number) => {
      const png = await sharp({ text: { text: `<span foreground="${colour}">${esc(value)}</span>`, font: `${f.family} ${Math.round(s * S)}`, fontfile: f.file, width: Math.round(width * S), align: o.align ?? 'left', rgba: true } }).png().toBuffer();
      const m = await sharp(png).metadata();
      return { png, w: (m.width ?? 1) / S, h: (m.height ?? 1) / S };
    };
    let s = size, t = await draw(s);
    while ((t.h > (o.height ?? H) || t.w > width + 2) && s > size * 0.4) { s *= 0.92; t = await draw(s); }
    const left = o.align === 'centre' ? x + (width - t.w) / 2 : x;
    layers.push({ input: t.png, left: Math.max(0, Math.round(left * S)), top: Math.max(0, Math.round(y * S)) });
    return t.h;
  }
  /** A slightly uneven stroke, as if drawn with a marker. */
  const path = (d: string, colour = INK, width = 7, fill = 'none') => { lines += `<path d="${d}" fill="${fill}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`; };
  const line = (x1: number, y1: number, x2: number, y2: number, colour = INK, width = 7) => {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, bow = Math.min(9, len * 0.02);
    path(`M${x1} ${y1} Q${(x1 + x2) / 2 - ((y2 - y1) / len) * bow} ${(y1 + y2) / 2 + ((x2 - x1) / len) * bow} ${x2} ${y2}`, colour, width);
  };
  const dot = (x: number, y: number, r: number, colour: string) => { lines += `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/>`; };
  async function finish() {
    const drawn = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * S}" height="${H * S}" viewBox="0 0 ${W} ${H}">${lines}</svg>`);
    return sharp({ create: { width: W * S, height: H * S, channels: 3, background: bg } }).composite([{ input: drawn }, ...layers]).png().toBuffer();
  }
  return { words, path, line, dot, layers, finish };
}
type Sheet = ReturnType<typeof sheet>;

type Who = { name: string; title: string; photo?: Buffer; logo?: Buffer; site: string };

/** The signature: the person's photo (or the logo) with name and title. */
async function signature(s: Sheet, who: Who, y: number, accent: string, dark: boolean) {
  const size = 104, px = size * S;
  const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><circle cx="${px / 2}" cy="${px / 2}" r="${px / 2}" fill="#fff"/></svg>`);
  const at = { left: LEFT * S, top: Math.round((y - size / 2) * S) };
  if (who.photo) s.layers.push({ input: await sharp(await sharp(who.photo).resize(px, px, { fit: 'cover' }).ensureAlpha().png().toBuffer()).composite([{ input: circle, blend: 'dest-in' }]).png().toBuffer(), ...at });
  else if (who.logo) {
    const inner = Math.round(px * 0.68);
    const logo = await sharp(who.logo).resize({ width: inner, height: inner, fit: 'inside' }).png().toBuffer();
    s.layers.push({ input: await sharp(circle).composite([{ input: logo, gravity: 'centre' }]).png().toBuffer(), ...at });
    if (!dark) s.path(`M${LEFT} ${y} a${size / 2} ${size / 2} 0 1 0 ${size} 0 a${size / 2} ${size / 2} 0 1 0 ${-size} 0`, '#e3e4e8', 2);
  } else {
    s.dot(LEFT + size / 2, y, size / 2, accent);
    await s.words(who.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(), 'heavy', 36, LEFT, y - 22, size, '#FFFFFF', { align: 'centre' });
  }
  const x = LEFT + size + 26;
  await s.words(who.name, 'heavy', 34, x, y - (who.title ? 40 : 20), 640, dark ? '#FFFFFF' : INK, { height: 44 });
  await s.words(who.title, 'body', 26, x, y + 10, 700, dark ? '#9a9ea6' : GREY, { height: 36 });
}

async function statement(s: Sheet, c: Copy, who: Who, accent: string) {
  await signature(s, who, 150, accent, false);
  let y = 320;
  y += await s.words(clean(c.headline, 90), 'heavy', 94, LEFT, y, WIDTH, INK, { height: 340 }) + 56;
  y += await s.words(clean(c.subline, 90), 'heavy', 80, LEFT, y, WIDTH, accent, { height: 260 }) + 80;
  for (const p of (c.points ?? []).slice(0, 3)) y += await s.words(clean(p, 80), 'body', 38, LEFT, y, WIDTH, GREY, { height: Math.max(30, 1230 - y) }) + 30;
  await s.words(who.site, 'body', 27, LEFT, 1262, WIDTH, GREY);
}

async function hottake(s: Sheet, c: Copy, who: Who, accent: string) {
  await signature(s, who, 150, accent, true);
  await s.words(clean(c.subline, 40) || 'Unpopular opinion:', 'body', 44, LEFT, 352, WIDTH, '#9a9ea6', { height: 110 });
  await s.words(clean(c.headline, 90), 'heavy', 132, LEFT, 470, WIDTH, '#FFFFFF', { height: 720 });
  await s.words(who.site, 'body', 27, LEFT, 1262, WIDTH, '#9a9ea6');
}

/** The diagrams, each drawn inside the area from y 340 to 1090. */
const DRAW: Record<Diagram['type'], (s: Sheet, labels: string[], accent: string) => Promise<void>> = {
  async leak(s, [inflow, ...leaks], accent) {
    s.path('M262 500 C420 475 660 482 822 502 M262 500 C420 532 665 526 822 502 M262 502 C292 660 312 840 338 984 C470 1012 610 1010 742 982 C770 835 794 660 822 504');
    s.line(540, 338, 539, 460, accent, 10); s.path('M508 428 L539 468 L572 426', accent, 10);
    await s.words(inflow, 'hand', 56, 580, 362, 420, accent, { height: 140 });
    for (const [i, [x, y, d, tx, ty]] of [[300, 755, -1, 55, 690], [773, 690, 1, 800, 580], [325, 900, -1, 55, 950]].entries()) {
      s.path(`M${x} ${y} q${48 * d} -4 ${66 * d} 62`, RED, 9);
      s.dot(x + 68 * d, y + 86, 7, RED); s.dot(x + 72 * d, y + 116, 7, RED);
      await s.words(leaks[i] ?? '', 'hand', 54, tx, ty, 210, RED, { height: 140, align: 'centre' });
    }
  },
  async stairs(s, labels, accent) {
    const n = labels.length, w = 900 / n, base = 1080;
    for (const [i, label] of labels.entries()) {
      const h = 110 + (i * 440) / Math.max(1, n - 1), x = LEFT + i * w, top = base - h, last = i === n - 1;
      const colour = last ? accent : INK;
      s.line(x, base, x, top, colour); s.line(x, top, x + w, top, colour); s.line(x + w, top, x + w, base, colour);
      await s.words(label, 'hand', n > 4 ? 42 : 52, x + 8, top - 138, w - 16, colour, { height: 126, align: 'centre' });
      await s.words(String(i + 1), 'heavy', 46, x, base - 80, w, colour, { align: 'centre' });
    }
    s.line(LEFT - 20, base, 1010, base);
  },
  async versus(s, [a, b, ...rest], accent) {
    s.line(540, 350, 540, 1080, INK, 6);
    await s.words(a, 'hand', 72, 70, 345, 440, RED, { height: 130, align: 'centre' });
    await s.words(b, 'hand', 72, 570, 345, 440, accent, { height: 130, align: 'centre' });
    for (let i = 0; i < 3; i++) {
      const y = 540 + i * 185;
      s.line(82, y + 8, 112, y + 38, RED, 8); s.line(112, y + 8, 82, y + 38, RED, 8);
      s.path(`M576 ${y + 24} l14 16 l28 -36`, accent, 8);
      await s.words(rest[i] ?? '', 'body', 38, 135, y, 370, INK, { height: 150 });
      await s.words(rest[i + 3] ?? '', 'body', 38, 640, y, 370, INK, { height: 150 });
    }
  },
  async matrix(s, [xAxis, yAxis, tl, tr, bl, br], accent) {
    s.line(150, 1030, 150, 350); s.path('M130 385 L150 345 L170 385');
    s.line(150, 1030, 995, 1030); s.path('M960 1010 L1000 1030 L960 1050');
    s.line(570, 380, 570, 1010, '#b9bcc3', 4); s.line(175, 690, 975, 690, '#b9bcc3', 4);
    s.path('M772 420 C900 412 985 470 975 535 C968 620 872 648 772 642 C660 638 590 600 594 530 C598 455 668 424 790 424', accent, 7);
    for (const [label, x, y, colour] of [[tl, 185, 460, INK], [tr, 600, 470, accent], [bl, 185, 800, RED], [br, 600, 800, INK]] as const) await s.words(label, 'hand', 60, x, y, 355, colour, { height: 160, align: 'centre' });
    await s.words(xAxis, 'body', 34, 150, 1055, 840, GREY, { height: 60, align: 'centre' });
    // The upright axis is named above the arrow, so it never has to be read sideways.
    await s.words(yAxis, 'body', 34, 100, 290, 500, GREY, { height: 46 });
  },
  async equation(s, [result, t1, t2, b1, b2], accent) {
    await s.words(result, 'heavy', 74, 90, 390, 900, accent, { height: 170, align: 'centre' });
    s.line(510, 600, 570, 600); s.line(510, 630, 570, 630);
    await s.words(`${t1}  ×  ${t2}`, 'hand', 76, 100, 690, 880, INK, { height: 150, align: 'centre' });
    s.line(150, 865, 930, 865, INK, 9);
    await s.words(`${b1}  ×  ${b2}`, 'hand', 76, 100, 905, 880, RED, { height: 150, align: 'centre' });
  },
  async funnel(s, labels, accent) {
    const n = labels.length, h = 690 / n;
    for (const [i, label] of labels.entries()) {
      const y = 360 + i * (h + 14), half = (k: number) => 440 - (k * 250) / n, a = half(i), b = half(i + 1), last = i === n - 1;
      s.path(`M${540 - a} ${y} Q540 ${y - 7} ${540 + a} ${y} L${540 + b} ${y + h} Q540 ${y + h + 7} ${540 - b} ${y + h} Z`, last ? accent : INK, 6);
      await s.words(label, 'hand', 66, 540 - b + 30, y + h / 2 - 40, 2 * b - 60, last ? accent : INK, { height: 100, align: 'centre' });
    }
  },
};

async function sketch(s: Sheet, c: Copy, who: Who, accent: string, d: Diagram) {
  await s.words(clean(c.headline, 90), 'heavy', 62, LEFT, 80, WIDTH, INK, { height: 180 });
  await DRAW[d.type](s, d.labels, accent);
  await s.words(d.note ?? '', 'hand', 58, LEFT, 1112, WIDTH, INK, { height: 72, align: 'centre' });
  await signature(s, who, 1255, accent, false);
}

/** One finished post at the asked shape. The layout is 4:5; other shapes centre it on the same background. */
export async function drawPoster(look: string, copy: Copy, who: Who, colour: string, aspect: string) {
  const accent = accentOf(colour), d = look === 'sketch' ? diagramOf(copy.diagram) : undefined;
  const dark = look === 'hottake', bg = dark ? NIGHT : d ? '#fbfaf6' : '#ffffff';
  const s = sheet(bg);
  if (dark) await hottake(s, copy, who, accent);
  else if (d) await sketch(s, copy, who, accent, d);
  else await statement(s, copy, who, accent);
  const [x, y] = aspect.split(':').map(Number);
  const ratio = x && y ? x / y : 0.8;
  const width = ratio >= 1 ? 2048 : Math.round(2048 * ratio), height = ratio >= 1 ? Math.round(2048 / ratio) : 2048;
  return sharp(await s.finish()).resize(width, height, { fit: 'contain', background: bg }).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toBuffer();
}

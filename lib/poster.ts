// Text-led LinkedIn posts: a blunt statement, a bold infographic or a hot take, signed by a person.
// Code draws everything, so every word is exact and no picture has to be generated.
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Copy, Diagram } from './artwork';

const font = (file: string) => join(process.cwd(), 'assets', 'fonts', file);
const FACES = {
  heavy: { family: 'Inter Ultra-Bold', file: font('Inter-ExtraBold.otf') },
  body: { family: 'Inter Medium', file: font('Inter-Medium.otf') },
  // Scripts that Inter does not cover.
  other: { family: 'Poppins Bold', file: font('Poppins_700Bold.ttf') },
};
type Face = keyof typeof FACES;
const W = 1080, H = 1350, S = 2, LEFT = 90, WIDTH = 900;
const INK = '#17181a', GREY = '#76736c', RED = '#d0483f', NIGHT = '#0d0e10', PAPER = '#f4f2ed', EDGE = '#dcd8ce';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (v: unknown, max: number) => { const t = String(v ?? '').replace(/[\u2010-\u2012\u2212]/g, '-').replace(/\s+/g, ' ').trim(); return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, ''); };

const NEEDS: Record<Exclude<Diagram['type'], 'system'>, number> = { leak: 4, stairs: 3, versus: 8, matrix: 6, equation: 5, funnel: 3 };
/** The writer's diagram, or nothing when it is incomplete: a half-filled drawing looks broken. */
export function diagramOf(value: any): Diagram | undefined {
  if (value?.type === 'system') return systemOf(value);
  const type = value?.type as keyof typeof NEEDS;
  if (!Object.hasOwn(NEEDS, type ?? '')) return;
  // The two sides of a comparison arrive named, so their lines can never cross over.
  const raw = type === 'versus' && value.left && value.right
    ? [value.left.title, value.right.title, ...[value.left, value.right].flatMap((side: any) => (Array.isArray(side.lines) && side.lines.length >= 3 ? side.lines.slice(0, 3) : []))]
    : type === 'versus' ? [] : value.labels;
  const labels = (Array.isArray(raw) ? raw : []).map((l: unknown) => clean(l, 34)).filter(Boolean);
  if (labels.length < NEEDS[type]) return;
  return { type, labels: labels.slice(0, type === 'stairs' ? 5 : type === 'funnel' ? 4 : NEEDS[type]), note: clean(value.note, 48) };
}

/** A map of how the work fits together: cards of real parts, joined into one layer. */
function systemOf(value: any): Diagram | undefined {
  const list = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v : []).map((x) => clean(x, max)).filter(Boolean).slice(0, n);
  const cards = (Array.isArray(value.cards) ? value.cards : []).map((c: any) => ({ title: clean(c?.title, 22), tag: clean(c?.tag, 14), rows: list(c?.rows, 4, 28) }))
    .filter((c: any) => c.title && c.rows.length >= 2).slice(0, 6);
  if (cards.length < 4) return;
  return { type: 'system', labels: [], cards: cards.slice(0, cards.length - (cards.length % 2)), muted: clean(value.muted, 30), layer: { title: clean(value.layer?.title, 30), steps: list(value.layer?.steps, 5, 14) } };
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
  async function words(value: string, face: Face, size: number, x: number, y: number, width: number, colour: string, o: { height?: number; align?: 'left' | 'centre'; middle?: boolean } = {}) {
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
    const top = o.middle && o.height ? y + (o.height - t.h) / 2 : y;
    layers.push({ input: t.png, left: Math.max(0, Math.round(left * S)), top: Math.max(0, Math.round(top * S)) });
    return t.h;
  }
  const rect = (x: number, y: number, w: number, h: number, fill: string, r = 24) => { lines += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`; };
  /** A white card with a thin edge and a soft shadow. */
  const card = (x: number, y: number, w: number, h: number, r = 14) => {
    lines += `<rect x="${x}" y="${y + 7}" width="${w}" height="${h}" rx="${r}" fill="#000" opacity="0.05"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff" stroke="${EDGE}" stroke-width="1.5"/>`;
  };
  const path = (d: string, fill: string) => { lines += `<path d="${d}" fill="${fill}"/>`; };
  const line = (x1: number, y1: number, x2: number, y2: number, colour = INK, width = 6) => { lines += `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`; };
  const dot = (x: number, y: number, r: number, colour: string) => { lines += `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/>`; };
  async function finish() {
    const grid = bg === PAPER ? `<pattern id="g" width="54" height="54" patternUnits="userSpaceOnUse"><path d="M54 0H0V54" fill="none" stroke="#e9e6df" stroke-width="1.5"/></pattern><rect width="${W}" height="${H}" fill="url(#g)"/>` : '';
    const drawn = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * S}" height="${H * S}" viewBox="0 0 ${W} ${H}">${grid}${lines}</svg>`);
    return sharp({ create: { width: W * S, height: H * S, channels: 3, background: bg } }).composite([{ input: drawn }, ...layers]).png().toBuffer();
  }
  return { words, card, rect, path, line, dot, layers, finish };
}
type Sheet = ReturnType<typeof sheet>;

type Who = { name: string; title: string; photo?: Buffer; logo?: Buffer; brand?: Buffer; marks?: Buffer[]; site: string };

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
  } else {
    s.dot(LEFT + size / 2, y, size / 2, accent);
    await s.words(who.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(), 'heavy', 36, LEFT, y - 22, size, '#FFFFFF', { align: 'centre' });
  }
  const x = LEFT + size + 26;
  await s.words(who.name, 'heavy', 34, x, y - (who.title ? 40 : 20), 640, dark ? '#FFFFFF' : INK, { height: 44 });
  await s.words(who.title, 'body', 26, x, y + 10, 700, dark ? '#9a9ea6' : GREY, { height: 36 });
}

/** Signature bottom left and the company mark bottom right. */
async function footer(s: Sheet, who: Who, accent: string) {
  const y = 1288, size = 68, px = size * S;
  const face = who.photo ?? who.logo ?? who.brand;
  if (face) {
    const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><circle cx="${px / 2}" cy="${px / 2}" r="${px / 2}" fill="#fff"/></svg>`);
    const inner = who.photo ? px : Math.round(px * 0.72);
    const pic = await sharp(face).resize(inner, inner, { fit: who.photo ? 'cover' : 'inside' }).ensureAlpha().png().toBuffer();
    s.layers.push({ input: await sharp(circle).composite([{ input: pic, blend: who.photo ? 'in' : 'over', gravity: 'centre' }]).png().toBuffer(), left: 60 * S, top: (y - size / 2) * S });
  }
  const x = face ? 146 : 60;
  await s.words(who.name, 'heavy', 28, x, y - 30, 500, INK, { height: 34 });
  await s.words(who.site, 'body', 22, x, y + 8, 500, GREY, { height: 28 });
  // The company mark only when a person signs, so the logo is not shown twice.
  if (who.photo && who.brand) {
    const mark = await sharp(who.brand).resize({ width: 220 * S, height: 64 * S, fit: 'inside' }).png().toBuffer();
    const m = await sharp(mark).metadata();
    s.layers.push({ input: mark, left: 1020 * S - (m.width ?? 0), top: y * S - Math.round((m.height ?? 0) / 2) });
  }
}

async function statement(s: Sheet, c: Copy, who: Who, accent: string) {
  await footer(s, who, accent);
  let y = 150;
  y += await s.words(clean(c.headline, 90), 'heavy', 112, LEFT, y, WIDTH, INK, { height: 400 }) + 48;
  y += await s.words(clean(c.subline, 90), 'heavy', 86, LEFT, y, WIDTH, accent, { height: 280 }) + 72;
  y = Math.max(y, 800);
  for (const p of (c.points ?? []).slice(0, 3)) {
    s.card(60, y, 960, 112);
    s.rect(96, y + 43, 26, 26, accent, 6);
    await s.words(clean(p, 80), 'body', 36, 150, y, 840, INK, { height: 112, middle: true });
    y += 132;
  }
}

async function hottake(s: Sheet, c: Copy, who: Who, accent: string) {
  await signature(s, who, 150, accent, true);
  await s.words(clean(c.subline, 40) || 'Unpopular opinion:', 'body', 44, LEFT, 352, WIDTH, '#9a9ea6', { height: 110 });
  await s.words(clean(c.headline, 90), 'heavy', 132, LEFT, 470, WIDTH, '#FFFFFF', { height: 720 });
  await s.words(who.site, 'body', 27, LEFT, 1262, WIDTH, '#9a9ea6');
}

const PALE = '#f1f2f5', ROSE = '#fdebec';
/** A blend of a brand colour with white: 1 is the colour itself. */
const tint = (hex: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k).toString(16).padStart(2, '0')).join('')}`;
const mid = { align: 'centre', middle: true } as const;

/** The diagrams, each drawn inside the area from y 440 to 1100 as solid, high-contrast blocks. */
const DRAW: Record<Exclude<Diagram['type'], 'system'>, (s: Sheet, labels: string[], accent: string) => Promise<void>> = {
  async leak(s, [inflow, ...leaks], accent) {
    s.rect(LEFT, 440, WIDTH, 170, accent);
    await s.words(inflow, 'heavy', 60, 130, 440, 820, '#FFFFFF', { ...mid, height: 170 });
    s.path('M505 626 H575 V652 H602 L540 706 L478 652 H505 Z', RED);
    for (let i = 0; i < 3; i++) {
      const y = 724 + i * 128;
      s.rect(LEFT, y, WIDTH, 112, ROSE, 20);
      s.dot(150, y + 56, 27, RED); s.line(136, y + 56, 164, y + 56, '#FFFFFF', 8);
      await s.words(leaks[i] ?? '', 'heavy', 46, 205, y, 755, INK, { height: 112, middle: true });
    }
  },
  async stairs(s, labels, accent) {
    const n = labels.length, gap = 14, w = (WIDTH - gap * (n - 1)) / n, base = 1100;
    for (const [i, label] of labels.entries()) {
      const h = 190 + (i * 320) / Math.max(1, n - 1), x = LEFT + i * (w + gap), top = base - h, k = 0.12 + (0.88 * i) / Math.max(1, n - 1);
      s.rect(x, top, w, h, i === n - 1 ? accent : tint(accent, k), 18);
      await s.words(String(i + 1), 'heavy', n > 4 ? 64 : 86, x, base - 130, w, k > 0.5 ? '#FFFFFF' : INK, { align: 'centre' });
      await s.words(label, 'heavy', n > 3 ? 32 : 40, x + 4, top - 150, w - 8, i === n - 1 ? accent : INK, { height: 132, align: 'centre' });
    }
  },
  async versus(s, [a, b, ...rest], accent) {
    for (const [side, x] of [[0, LEFT], [1, 552]] as const) {
      const good = side === 1;
      s.rect(x, 440, 438, 660, good ? accent : ROSE, 28);
      await s.words(side ? b : a, 'heavy', 48, x + 28, 465, 382, good ? '#FFFFFF' : RED, { ...mid, height: 130 });
      s.line(x + 40, 610, x + 398, 610, good ? '#FFFFFF' : RED, 4);
      for (let i = 0; i < 3; i++) {
        const y = 640 + i * 148;
        if (good) { s.line(x + 34, y + 70, x + 47, y + 84, '#FFFFFF', 8); s.line(x + 47, y + 84, x + 74, y + 52, '#FFFFFF', 8); }
        else { s.line(x + 38, y + 54, x + 68, y + 84, RED, 8); s.line(x + 68, y + 54, x + 38, y + 84, RED, 8); }
        await s.words(rest[side * 3 + i] ?? '', 'heavy', 38, x + 100, y, 312, good ? '#FFFFFF' : INK, { height: 138, middle: true });
      }
    }
  },
  async matrix(s, [xAxis, yAxis, tl, tr, bl, br], accent) {
    // The upright axis is named above the grid, so it never has to be read sideways.
    await s.words(`\u2191 ${yAxis}`, 'body', 32, LEFT, 418, WIDTH, GREY, { height: 44 });
    for (const [label, x, y, bg, colour] of [[tl, LEFT, 476, PALE, INK], [tr, 547, 476, accent, '#FFFFFF'], [bl, LEFT, 771, ROSE, RED], [br, 547, 771, PALE, INK]] as const) {
      s.rect(x, y, 443, 281, bg);
      await s.words(label, 'heavy', 50, x + 30, y, 383, colour, { ...mid, height: 281 });
    }
    await s.words(`${xAxis} \u2192`, 'body', 32, LEFT, 1070, WIDTH, GREY, { height: 44, align: 'centre' });
  },
  async equation(s, [result, t1, t2, b1, b2], accent) {
    s.rect(LEFT, 440, WIDTH, 210, accent);
    await s.words(result, 'heavy', 72, 130, 440, 820, '#FFFFFF', { ...mid, height: 210 });
    s.line(510, 688, 570, 688, INK, 10); s.line(510, 716, 570, 716, INK, 10);
    s.rect(LEFT, 754, WIDTH, 150, PALE);
    await s.words(`${t1}  \u00d7  ${t2}`, 'heavy', 52, 120, 754, 840, INK, { ...mid, height: 150 });
    s.line(140, 928, 940, 928, INK, 10);
    s.rect(LEFT, 952, WIDTH, 150, ROSE);
    await s.words(`${b1}  \u00d7  ${b2}`, 'heavy', 52, 120, 952, 840, RED, { ...mid, height: 150 });
  },
  async funnel(s, labels, accent) {
    const n = labels.length, gap = 12, h = (660 - gap * (n - 1)) / n;
    for (const [i, label] of labels.entries()) {
      const y = 440 + i * (h + gap), half = (k: number) => 450 - (k * 230) / n, a = half(i), b = half(i + 1), k = 0.4 + (0.6 * i) / Math.max(1, n - 1);
      s.path(`M${540 - a} ${y} H${540 + a} L${540 + b} ${y + h} H${540 - b} Z`, i === n - 1 ? accent : tint(accent, k));
      await s.words(label, 'heavy', 48, 540 - b + 24, y, 2 * b - 48, k > 0.55 ? '#FFFFFF' : INK, { ...mid, height: h });
    }
  },
};

/** A large calm headline whose last words fade to grey. */
async function headline(s: Sheet, text: string, muted: string, at = 58) {
  const words = clean(text, 90);
  let dark = words, light = clean(muted, 30);
  if (!light) { const parts = words.split(' '), cut = Math.max(1, parts.length - Math.min(2, Math.floor(parts.length / 3))); dark = parts.slice(0, cut).join(' '); light = parts.slice(cut).join(' '); }
  const used = await s.words(dark, 'heavy', 68, 60, at, 960, INK, { height: light ? 150 : 210 });
  await s.words(light, 'heavy', 68, 60, at + used + 12, 960, '#8d897f', { height: 76 });
}

/** The map: cards down both sides, joined to a spine that feeds one shared layer. */
async function system(s: Sheet, c: Copy, who: Who, accent: string, d: Diagram) {
  await headline(s, c.headline ?? '', d.muted ?? '');
  const cards = d.cards!, rows = cards.length / 2, top = 268, bottom = 1048, gap = 26, h = (bottom - top - gap * (rows - 1)) / rows;
  s.line(540, top + 20, 540, 1090, accent, 5);
  for (const [i, card] of cards.entries()) {
    const right = i % 2, x = right ? 590 : 60, y = top + Math.floor(i / 2) * (h + gap), mid = y + h / 2;
    s.line(right ? 540 : 490, mid, right ? 590 : 540, mid, '#b9b4a8', 3);
    s.dot(540, mid, 9, accent);
    s.card(x, y, 430, h);
    s.rect(x, y + 20, 7, 34, accent, 3);
    await s.words(card.title!, 'heavy', 29, x + 28, y + 18, card.tag ? 250 : 380, INK, { height: 38 });
    if (card.tag) await s.words(card.tag, 'body', 20, x + 285, y + 26, 125, GREY, { height: 26, align: 'centre' });
    s.line(x + 24, y + 72, x + 406, y + 72, EDGE, 2);
    const list = card.rows!, row = Math.min(62, (h - 90) / list.length);
    for (const [j, label] of list.entries()) {
      const ry = y + 82 + j * row;
      s.rect(x + 28, ry + row / 2 - 8, 16, 16, tint(accent, 1 - j * 0.2), 4);
      await s.words(label, 'body', 24, x + 62, ry, 344, INK, { height: row, middle: true });
    }
  }
  const layer = d.layer!, steps = layer.steps ?? [];
  s.card(60, 1090, 960, 134);
  await s.words(layer.title ?? '', 'heavy', 27, 90, 1104, 640, INK, { height: 34 });
  // The logos the brand already shows in its footer, so only tools it has chosen appear.
  for (const [i, mark] of (who.marks ?? []).slice(0, 6).entries()) {
    const icon = await sharp(mark).resize(30 * S, 30 * S, { fit: 'inside' }).png().toBuffer();
    s.layers.push({ input: icon, left: (984 - i * 44 - 30) * S, top: 1105 * S });
  }
  const w = steps.length ? (900 - 18 * (steps.length - 1)) / steps.length : 0;
  for (const [i, step] of steps.entries()) {
    const x = 90 + i * (w + 18), last = i === steps.length - 1;
    s.rect(x, 1154, w, 50, last ? accent : PAPER, 10);
    if (i) s.line(x - 14, 1179, x - 4, 1179, accent, 4);
    await s.words(step, 'body', 22, x + 6, 1154, w - 12, last ? '#FFFFFF' : INK, { ...mid, height: 50 });
  }
  await footer(s, who, accent);
}

async function sketch(s: Sheet, c: Copy, who: Who, accent: string, d: Diagram) {
  await headline(s, c.headline ?? '', d.muted ?? '', 170);
  await DRAW[d.type as Exclude<Diagram['type'], 'system'>](s, d.labels, accent);
  if (d.note) await s.words(d.note, 'body', 34, 60, 1134, 960, GREY, { ...mid, height: 80 });
  await footer(s, who, accent);
}

/** One finished post at the asked shape. The layout is 4:5; other shapes centre it on the same background. */
export async function drawPoster(look: string, copy: Copy, who: Who, colour: string, aspect: string) {
  const accent = accentOf(colour), found = look === 'sketch' || look === 'map' ? diagramOf(copy.diagram) : undefined, d = found;
  const dark = look === 'hottake', bg = dark ? NIGHT : PAPER;
  const s = sheet(bg);
  if (dark) await hottake(s, copy, who, accent);
  else if (d?.type === 'system') await system(s, copy, who, accent, d);
  else if (d) await sketch(s, copy, who, accent, d);
  else await statement(s, copy, who, accent);
  const [x, y] = aspect.split(':').map(Number);
  const ratio = x && y ? x / y : 0.8;
  const width = ratio >= 1 ? 2048 : Math.round(2048 * ratio), height = ratio >= 1 ? Math.round(2048 / ratio) : 2048;
  return sharp(await s.finish()).resize(width, height, { fit: 'contain', background: bg }).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toBuffer();
}

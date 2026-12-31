// The brand frame drawn on every design: headline area on top, a slim footer below.
// Only the words and the hero picture change from post to post. Code draws the rest, so it is always exact.
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Copy } from './artwork';
import type { Palette } from './guide';

const font = (file: string) => join(process.cwd(), 'assets', 'fonts', file);
// Normal-width faces: very wide display fonts looked stretched on the finished designs.
const FACES = {
  title: { family: 'Poppins Bold', file: font('Poppins_700Bold.ttf') },
  strong: { family: 'Poppins SemiBold', file: font('Poppins_600SemiBold.ttf') },
  body: { family: 'DM Sans Medium', file: font('dm-sans-latin-500-normal.ttf') },
  label: { family: 'DM Sans Bold', file: font('dm-sans-latin-700-normal.ttf') },
  // For Hindi and other scripts, which DM Sans does not cover.
  other: { family: 'Poppins Bold', file: font('Poppins_700Bold.ttf') },
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// AI text often carries special hyphens and spaces that the brand fonts cannot draw.
const clean = (v: unknown, max: number) => { const t = String(v ?? '').replace(/[\u2010-\u2012\u2212]/g, '-').replace(/\u00AD/g, '').replace(/\s+/g, ' ').trim(); return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, ''); };
const SMALL = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
/** A headline typed all in small letters gets title capitals. One that already has any capital is left as written. */
export const headlineCase = (value: string) => (/\p{Lu}/u.test(value) ? value
  : value.split(' ').map((w, i) => (i && SMALL.has(w) ? w : w.replace(/\p{L}/u, (c) => c.toUpperCase()))).join(' '));
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const to = rgb(b); return `#${rgb(a).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
const svg = (w: number, h: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="${Math.round(h)}">${body}</svg>`);

async function text(value: string, face: keyof typeof FACES, size: number, width: number, colour = '#FFFFFF') {
  const f = FACES[/^[\x20-\x7E\u2018\u2019\u201C\u201D\u2013\u2014]*$/.test(value) ? face : 'other'];
  const png = await sharp({ text: { text: `<span foreground="${colour}"${face === 'title' ? ' line_height="0.88"' : ''}>${esc(value)}</span>`, font: `${f.family} ${Math.round(size)}`, fontfile: f.file, width: Math.round(width), align: 'centre', rgba: true } }).png().toBuffer();
  const m = await sharp(png).metadata();
  return { png, w: m.width ?? 1, h: m.height ?? 1 };
}

/** Text that shrinks until it fits the space. */
async function fitted(value: string, face: keyof typeof FACES, size: number, width: number, height: number, colour?: string) {
  let s = size, t = await text(value, face, s, width, colour);
  while ((t.h > height || t.w > width) && s > size * 0.45) { s *= 0.92; t = await text(value, face, s, width, colour); }
  // Wrapped text is narrowed while it keeps the same number of lines, so no line is left with one or two words.
  if (t.h > s * 1.7) {
    for (let w = width * 0.94; w > width * 0.5; w *= 0.94) {
      const narrow = await text(value, face, s, w, colour);
      if (narrow.h > t.h * 1.05 || narrow.w > w * 1.02) break;
      t = narrow;
    }
  }
  return t;
}

const CONTACT_ICONS: Record<string, string> = {
  phone: '<path d="M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  place: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.500"/>',
};
/** What the footer lists, in order. The business name stands in when nothing else is known. */
export function contactLine(client: any): [string, string][] {
  const c = client.brand?.contact ?? {};
  const site = String(client.website ?? '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/.*$/, '');
  const items = ([['phone', c.phone], ['email', c.email], ['web', site], ['place', c.address]] as [string, unknown][])
    .map(([k, v]) => [k, clean(v, 50)] as [string, string]).filter(([, v]) => v);
  return items.length ? items : [['web', String(client.name ?? '')]];
}

/** Where the logo goes inside the frame. */
export const frameLogoBox = (W: number, H: number) => { const u = Math.min(W, H * 0.8) / 1080; return { width: Math.round(440 * u), height: Math.round(132 * u), top: Math.round(32 * u) }; };

export async function frameLayers(client: any, copy: Copy, detailed: boolean, W: number, H: number, palette: Palette | undefined, tone: 'light' | 'dark' = 'dark'): Promise<OverlayOptions[]> {
  const u = Math.min(W, H * 0.8) / 1080;
  const dark = palette?.dark ?? '#140A1C', primary = palette?.primary ?? '#7C1FA0', accent = palette?.accent ?? '#FBB614';
  const headline = headlineCase(clean(copy.headline, 60)), subline = clean(copy.subline, 70);
  // One line under the headline is enough.
  const support = subline || copy.off_offer ? '' : clean(copy.support || client.brand?.about, 70), cta = detailed && !copy.festival ? clean(copy.cta, 30) : '';
  const layers: OverlayOptions[] = [];
  const centre = (w: number) => Math.round((W - w) / 2);
  const width = W * 0.9;

  // A fade at the top, so the logo and headline always read. It is light for a dark logo and dark for a light one.
  const light = tone === 'light';
  const top = light ? '#FAF8F4' : dark;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(primary.slice(i, i + 2), 16));
  const ink = 0.299 * r + 0.587 * g + 0.114 * b < 120 ? primary : dark;
  const fade = Math.round(H * 0.4);
  layers.push({ input: svg(W, fade, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}" stop-opacity="0.96"/><stop offset="0.7" stop-color="${top}" stop-opacity="0.82"/><stop offset="1" stop-color="${top}" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${fade}" fill="url(#g)"/>`), left: 0, top: 0 });

  const box = frameLogoBox(W, H);
  let y = box.top + box.height + Math.round(44 * u);
  if (headline) {
    // The headline takes a gold gradient made from the accent colour.
    const mask = await fitted(headline, 'title', 76 * u, width, (headline.length <= 22 ? 125 : 215) * u);
    // On a dark header: a gold gradient from the accent. On a light one: the brand's own dark colour.
    const stops = light ? [ink, ink, ink] : [accent, '#FFD978', accent];
    const fill = svg(mask.w, mask.h, `<defs><linearGradient id="h"><stop offset="0" stop-color="${stops[0]}"/><stop offset="0.5" stop-color="${stops[1]}"/><stop offset="1" stop-color="${stops[2]}"/></linearGradient></defs><rect width="${mask.w}" height="${mask.h}" fill="url(#h)"/>`);
    layers.push({ input: await sharp(fill).composite([{ input: mask.png, blend: 'dest-in' }]).png().toBuffer(), left: centre(mask.w), top: y });
    y += mask.h + Math.round(34 * u);
  }
  const list = copy.festival ? undefined : copy.list;
  const rows = list ? (copy.points ?? []).map((p) => clean(p, 60)).filter(Boolean).slice(0, list === 'versus' ? 2 : 5) : [];
  for (const [value, face, size, colour] of [[subline, 'strong', 32, light ? '#1D2233' : '#FFFFFF'], [rows.length ? '' : support, 'body', 27, light ? '#3C4256' : '#E4E0EC']] as const) {
    if (!value) continue;
    const t = await fitted(value, face, size * u, width, 90 * u, colour);
    layers.push({ input: t.png, left: centre(t.w), top: y });
    y += t.h + Math.round(24 * u);
  }
  if (rows.length) {
    // The list is printed by code on solid cards, so every word is exact and readable on any picture.
    const floor = H - Math.round(240 * u), gap = Math.round(16 * u), cardW = Math.round(W * 0.84), left = centre(cardW);
    const rowH = Math.min(Math.round((list === 'versus' ? 190 : 104) * u), Math.floor((floor - y - gap * (rows.length - 1)) / rows.length));
    for (const [i, row] of rows.entries()) {
      const wrong = list === 'versus' && i === 0, badge = Math.round(Math.min(rowH * 0.62, 62 * u)), pad = Math.round(24 * u);
      const mark = list === 'number' ? '' : wrong
        ? '<path d="M7 7l10 10M17 7L7 17"/>'
        : '<path d="M5 12.5l4.5 4.5L19 7"/>';
      layers.push({ input: svg(cardW, rowH, `<rect width="${cardW}" height="${rowH}" rx="${22 * u}" fill="#FFFFFF" fill-opacity="0.96"/><rect x="${pad}" y="${(rowH - badge) / 2}" width="${badge}" height="${badge}" rx="${badge / 2}" fill="${wrong ? '#C0334D' : primary}"/>${mark ? `<g transform="translate(${pad + badge * 0.2},${(rowH - badge) / 2 + badge * 0.2}) scale(${(badge * 0.6) / 24})" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${mark}</g>` : ''}`), left, top: y });
      if (list === 'number') { const n = await fitted(String(i + 1), 'title', 30 * u, badge, badge); layers.push({ input: n.png, left: left + pad + Math.round((badge - n.w) / 2), top: y + Math.round((rowH - n.h) / 2) }); }
      const room = cardW - badge - pad * 3;
      const t = await fitted(row, 'strong', 32 * u, room, rowH - Math.round(20 * u), '#161222');
      layers.push({ input: t.png, left: left + badge + pad * 2, top: y + Math.round((rowH - t.h) / 2) });
      y += rowH + gap;
    }
  }
  if (cta && !rows.length) {
    const t = await fitted(cta, 'label', 24 * u, width * 0.6, 50 * u);
    const w = t.w + Math.round(56 * u), h = t.h + Math.round(24 * u);
    layers.push({ input: svg(w, h, `<rect width="${w}" height="${h}" rx="${h / 2}" fill="${primary}"/>`), left: centre(w), top: y }, { input: t.png, left: centre(t.w), top: y + Math.round(12 * u) });
  }

  layers.push(...(await footerLayers(client, W, H, palette)));
  return layers;
}

/** The footer of a brand: the same on every one of its designs, built only from saved brand details, never from the post. */
export async function footerLayers(client: any, W: number, H: number, palette: Palette | undefined): Promise<OverlayOptions[]> {
  const u = Math.min(W, H * 0.8) / 1080;
  const dark = palette?.dark ?? '#140A1C', primary = palette?.primary ?? '#7C1FA0', accent = palette?.accent ?? '#FBB614';
  const layers: OverlayOptions[] = [];
  const centre = (w: number) => Math.round((W - w) / 2);
  const [pr, pg, pb] = rgb(primary), [ar, ag, ab] = rgb(accent);
  const base = 0.299 * pr + 0.587 * pg + 0.114 * pb > 110 ? mix(primary, '#000000', 0.55) : primary;
  const shine = mix(accent, '#FFFFFF', 0.45), deep = mix(accent, '#000000', 0.12);
  const onAccent = 0.299 * ar + 0.587 * ag + 0.114 * ab > 120 ? mix(base, '#000000', 0.35) : '#FFFFFF';
  const gold = (id: string, x2: number, y2: number) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${deep}"/><stop offset="0.5" stop-color="${shine}"/><stop offset="1" stop-color="${deep}"/></linearGradient>`;
  // A slim footer: one curve, the button and the contact line, so the artwork gets the canvas.
  const low = 22 * u, footTop = Math.round(34 * u), height = footTop + Math.round(168 * u), top = H - height;
  const curve = (y: number) => `M0 ${y + low}Q${W / 2} ${y - low} ${W} ${y + low}`;
  const line = (d: string, width: number, opacity = 1) => `<path d="${d}" fill="none" stroke="url(#g)" stroke-width="${width}" stroke-opacity="${opacity}"/>`;
  layers.push({
    input: svg(W, height, `<defs>${gold('g', 1, 0)}<linearGradient id="f"><stop offset="0" stop-color="${base}"/><stop offset="0.5" stop-color="${mix(base, '#FFFFFF', 0.1)}"/><stop offset="1" stop-color="${base}"/></linearGradient></defs><path d="${curve(footTop)}V${height}H0Z" fill="url(#f)"/>${line(curve(footTop - 9 * u), 1.5 * u, 0.55)}${line(curve(footTop), 4 * u)}`),
    left: 0, top,
  });

  // Call to action: a solid button in the accent colour.
  const action = await fitted(clean(client.brand?.contact?.cta, 48) || 'Get in touch today', 'title', 28 * u, W * 0.7, 44 * u, onAccent);
  const pillH = Math.round(56 * u), pillW = action.w + Math.round(112 * u), pillTop = H - Math.round(150 * u);
  const ax = pillW - Math.round(44 * u), ay = pillH / 2;
  layers.push({ input: svg(pillW, pillH, `<defs>${gold('p', 1, 0)}</defs><rect width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="url(#p)"/><path d="M${ax - 10 * u} ${ay}h${22 * u}m${-9 * u} ${-8 * u}l${9 * u} ${8 * u}l${-9 * u} ${8 * u}" fill="none" stroke="${onAccent}" stroke-width="${3.4 * u}" stroke-linecap="round" stroke-linejoin="round"/>`), left: centre(pillW), top: pillTop });
  layers.push({ input: action.png, left: centre(pillW) + Math.round(36 * u), top: pillTop + Math.round((pillH - action.h) / 2) });

  // Contact details, each with its icon on a solid badge.
  const items = contactLine(client);
  let size = 27 * u, parts: { kind: string; value: string; t: Awaited<ReturnType<typeof text>> }[] = [], total = 0;
  const badge = () => Math.round(size * 1.6), pad = () => Math.round(size * 0.45), gap = () => Math.round(size * 1.3);
  for (;;) {
    parts = [];
    for (const [kind, value] of items) parts.push({ kind, value, t: await text(value, 'label', size, W * 2) });
    total = parts.reduce((n, p) => n + badge() + pad() + p.t.w, 0) + gap() * Math.max(0, parts.length - 1);
    if (total <= W * 0.95 || size < 12 * u) break;
    size *= 0.94;
  }
  let x = centre(total);
  const mid = H - Math.round(48 * u);
  for (const [i, p] of parts.entries()) {
    const side = badge(), glyph = side * 0.58;
    layers.push({ input: svg(side, side, `<circle cx="${side / 2}" cy="${side / 2}" r="${side / 2}" fill="${accent}"/><g transform="translate(${(side - glyph) / 2},${(side - glyph) / 2}) scale(${glyph / 24})" fill="none" stroke="${onAccent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${CONTACT_ICONS[p.kind]}</g>`), left: x, top: mid - Math.round(side / 2) });
    // Words with tails (g, p, y) are set a little lower, so all entries share one baseline.
    const tail = /[gjpqy@,]/.test(p.value) ? size * 0.1 : 0;
    layers.push({ input: p.t.png, left: x + side + pad(), top: mid - Math.round(p.t.h / 2 - tail) });
    x += side + pad() + p.t.w + gap();
    if (i < parts.length - 1) layers.push({ input: svg(Math.max(1, 2 * u), 34 * u, `<rect width="100%" height="100%" fill="${accent}" fill-opacity="0.45"/>`), left: x - Math.round(gap() / 2), top: mid - Math.round(17 * u) });
  }
  return layers;
}

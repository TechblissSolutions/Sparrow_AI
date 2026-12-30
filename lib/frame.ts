// The brand frame drawn on every design: headline area on top, services strip and footer below.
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

/** The services shown in the strip: the ones typed in Settings, else what the business analysis found. */
export function frameServices(client: any): string[] {
  const typed = client.brand?.services;
  // Offerings are only used as they are when they are already short: a cut-off name is worse than none.
  const list = Array.isArray(typed) && typed.length ? typed : (client.profile?.offerings ?? []).filter((s: unknown) => String(s).length <= 22);
  return list.map((s: unknown) => clean(s, 26)).filter(Boolean).slice(0, 5);
}

const ICONS: [RegExp, string][] = [
  [/legal|\blaw\b|title|registry|compliance/i, '<path d="M12 4v16M7 20h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>'],
  [/invest|finance|loan|return|wealth/i, '<path d="M4 20h16M6 17v-4M11 17V9M16 17v-6M5 9l5-4 4 3 6-5"/>'],
  [/factor|manufactur|industr|plant/i, '<path d="M3 21V10l6 4v-4l6 4V4h4l2 17z"/><path d="M7 18h2M12 18h2"/>'],
  [/warehouse|storage|logistic/i, '<path d="M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10"/>'],
  [/consult|advis|legal/i, '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'],
  [/deal|transparen|invest|finance/i, '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'],
  [/commercial|office|space|shop/i, '<path d="M5 21V3h14v18zM9 7h2M13 7h2M9 11h2M13 11h2M10 21v-5h4v5"/>'],
  [/crm|customer|contact|lead/i, '<circle cx="12" cy="7" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/>'],
  [/funnel|sales|pipeline/i, '<path d="M3 4h18l-7 8v7l-4-2v-5z"/>'],
  [/mail|sms|message|whatsapp|chat/i, '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'],
  [/automat|ai\b|agent|workflow/i, '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'],
  [/book|calendar|appointment|schedul/i, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>'],
  [/cloud|workspace|host/i, '<path d="M7 19h11a4 4 0 0 0 0-8 6 6 0 0 0-11.500-1.500A4.800 4.800 0 0 0 7 19z"/>'],
  [/secur|cyber|protect/i, '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>'],
  [/seo|search/i, '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>'],
  [/web|site/i, '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'],
  [/market|ads?\b|social|brand|campaign/i, '<path d="M3 10v4h4l9 5V5l-9 5zM19 9a4 4 0 0 1 0 6"/>'],
  [/property|real estate|plot|warehouse|factory|interior/i, '<path d="M3 21V10l9-7 9 7v11zM9 21v-7h6v7"/>'],
];
const icon = (name: string) => ICONS.find(([re]) => re.test(name))?.[1] ?? '<path d="M12 3l2.800 5.700 6.200.9-4.500 4.400 1.100 6.200L12 17.300 6.400 20.200l1.100-6.200L3 9.600l6.200-.9z"/>';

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
  const headline = headlineCase(clean(copy.headline, 70)), subline = clean(copy.subline, 80);
  const support = clean(copy.support || client.brand?.about, 90), cta = detailed && !copy.festival ? clean(copy.cta, 30) : '';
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
  for (const [value, face, size, colour] of [[subline, 'strong', 32, light ? '#1D2233' : '#FFFFFF'], [support, 'body', 27, light ? '#3C4256' : '#E4E0EC']] as const) {
    if (!value) continue;
    const t = await fitted(value, face, size * u, width, 90 * u, colour);
    layers.push({ input: t.png, left: centre(t.w), top: y });
    y += t.h + Math.round(24 * u);
  }
  if (cta) {
    const t = await fitted(cta, 'label', 24 * u, width * 0.6, 50 * u);
    const w = t.w + Math.round(56 * u), h = t.h + Math.round(24 * u);
    layers.push({ input: svg(w, h, `<rect width="${w}" height="${h}" rx="${h / 2}" fill="${primary}"/>`), left: centre(w), top: y }, { input: t.png, left: centre(t.w), top: y + Math.round(12 * u) });
  }

  // The bottom of every design: services strip, then a call to action and the contact details. Sizes are fixed per brand.
  const [pr, pg, pb] = rgb(primary), [ar, ag, ab] = rgb(accent);
  const base = 0.299 * pr + 0.587 * pg + 0.114 * pb > 110 ? mix(primary, '#000000', 0.55) : primary;
  const shine = mix(accent, '#FFFFFF', 0.45), deep = mix(accent, '#000000', 0.12);
  const onAccent = 0.299 * ar + 0.587 * ag + 0.114 * ab > 120 ? mix(base, '#000000', 0.35) : '#FFFFFF';
  const gold = (id: string, x2: number, y2: number) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${deep}"/><stop offset="0.5" stop-color="${shine}"/><stop offset="1" stop-color="${deep}"/></linearGradient>`;
  const footH = Math.round(160 * u), lineH = Math.max(3, Math.round(5 * u)), footTop = H - footH;
  layers.push({ input: svg(W, footH, `<defs><linearGradient id="f"><stop offset="0" stop-color="${mix(base, '#000000', 0.3)}"/><stop offset="0.5" stop-color="${mix(base, '#FFFFFF', 0.07)}"/><stop offset="1" stop-color="${mix(base, '#000000', 0.3)}"/></linearGradient></defs><rect width="${W}" height="${footH}" fill="url(#f)"/>`), left: 0, top: footTop });
  layers.push({ input: svg(W, lineH, `<defs>${gold('l', 1, 0)}</defs><rect width="${W}" height="${lineH}" fill="url(#l)"/>`), left: 0, top: footTop - lineH });

  // Call to action: a solid button in the accent colour.
  const action = await fitted(clean(client.brand?.contact?.cta, 48) || 'Get in touch today', 'title', 29 * u, W * 0.75, 46 * u, onAccent);
  const pillH = Math.round(58 * u), pillW = action.w + Math.round(116 * u), pillTop = footTop + Math.round(16 * u);
  const ax = pillW - Math.round(46 * u), ay = pillH / 2;
  layers.push({ input: svg(pillW, pillH, `<defs>${gold('p', 1, 0)}</defs><rect width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="url(#p)"/><path d="M${ax - 10 * u} ${ay}h${22 * u}m${-9 * u} ${-8 * u}l${9 * u} ${8 * u}l${-9 * u} ${8 * u}" fill="none" stroke="${onAccent}" stroke-width="${3.4 * u}" stroke-linecap="round" stroke-linejoin="round"/>`), left: centre(pillW), top: pillTop });
  layers.push({ input: action.png, left: centre(pillW) + Math.round(38 * u), top: pillTop + Math.round((pillH - action.h) / 2) });

  // Contact details, each with its icon on a solid badge.
  const items = contactLine(client);
  let size = 27 * u, parts: { kind: string; t: Awaited<ReturnType<typeof text>> }[] = [], total = 0;
  const badge = () => Math.round(size * 1.6), pad = () => Math.round(size * 0.45), gap = () => Math.round(size * 1.3);
  for (;;) {
    parts = [];
    for (const [kind, value] of items) parts.push({ kind, t: await text(value, 'label', size, W * 2) });
    total = parts.reduce((n, p) => n + badge() + pad() + p.t.w, 0) + gap() * Math.max(0, parts.length - 1);
    if (total <= W * 0.95 || size < 12 * u) break;
    size *= 0.94;
  }
  let x = centre(total);
  const mid = footTop + Math.round(116 * u);
  for (const [i, p] of parts.entries()) {
    const side = badge(), glyph = side * 0.58;
    layers.push({ input: svg(side, side, `<circle cx="${side / 2}" cy="${side / 2}" r="${side / 2}" fill="${accent}"/><g transform="translate(${(side - glyph) / 2},${(side - glyph) / 2}) scale(${glyph / 24})" fill="none" stroke="${onAccent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${CONTACT_ICONS[p.kind]}</g>`), left: x, top: mid - Math.round(side / 2) });
    // Words with tails (g, p, y) are set a little lower, so all entries share one baseline.
    const tail = /[gjpqy@,]/.test(items[i][1]) ? size * 0.1 : 0;
    layers.push({ input: p.t.png, left: x + side + pad(), top: mid - Math.round(p.t.h / 2 - tail) });
    x += side + pad() + p.t.w + gap();
    if (i < parts.length - 1) layers.push({ input: svg(Math.max(1, 2 * u), 34 * u, `<rect width="100%" height="100%" fill="${accent}" fill-opacity="0.45"/>`), left: x - Math.round(gap() / 2), top: mid - Math.round(17 * u) });
  }

  // Services strip: what the company offers, each icon in a ringed medallion.
  const services = frameServices(client);
  if (services.length) {
    const stripH = Math.round(160 * u), top = footTop - lineH - stripH, cell = (W * 0.94) / services.length, x0 = W * 0.03;
    const marks = services.map((s, i) => {
      const cx = x0 + cell * (i + 0.5), cy = 50 * u, r = 34 * u, size = 38 * u;
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${accent}" fill-opacity="0.12" stroke="url(#r)" stroke-width="${2.4 * u}"/><g transform="translate(${cx - size / 2},${cy - size / 2}) scale(${size / 24})" fill="none" stroke="${shine}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon(s)}</g>${i ? `<rect x="${x0 + cell * i}" y="${24 * u}" width="${Math.max(1, 2 * u)}" height="${stripH - 48 * u}" fill="url(#v)"/>` : ''}`;
    }).join('');
    layers.push({ input: svg(W, stripH, `<defs>${gold('r', 1, 1)}<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(dark, base, 0.35)}"/><stop offset="1" stop-color="${dark}"/></linearGradient><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${accent}" stop-opacity="0"/><stop offset="0.5" stop-color="${accent}" stop-opacity="0.55"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${stripH}" fill="url(#s)"/>${marks}`), left: 0, top });
    layers.push({ input: svg(W, Math.max(2, 3 * u), `<defs>${gold('t', 1, 0)}</defs><rect width="100%" height="100%" fill="url(#t)"/>`), left: 0, top });
    for (const [i, s] of services.entries()) {
      const t = await fitted(s, 'label', 23 * u, cell * 0.92, 60 * u);
      layers.push({ input: t.png, left: Math.round(x0 + cell * (i + 0.5) - t.w / 2), top: top + Math.round(94 * u + Math.max(0, (60 * u - t.h) / 2)) });
    }
  }
  return layers;
}

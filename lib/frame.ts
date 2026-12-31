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
  serif: { family: 'Lora Bold', file: font('Lora_700Bold.ttf') },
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
  const png = await sharp({ text: { text: `<span foreground="${colour}"${face === 'title' || face === 'serif' ? ' line_height="0.88"' : ''}>${esc(value)}</span>`, font: `${f.family} ${Math.round(size)}`, fontfile: f.file, width: Math.round(width), align: 'centre', rgba: true } }).png().toBuffer();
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
  return list.map((s: unknown) => clean(s, 26)).filter(Boolean).slice(0, 6);
}

const ICONS: [RegExp, string][] = [
  [/communicat|collaborat/i, '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10.500h.010M12 10.500h.010M16 10.500h.010"/>'],
  [/enterprise/i, '<path d="M4 21V5l8-2v18M12 8l8 2v11M3 21h18M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2"/>'],
  [/laptop|refurb/i, '<rect x="5" y="5" width="14" height="10" rx="1.500"/><path d="M3 19h18l-2-4H5z"/>'],
  [/desktop|computer/i, '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 21h8M12 16v5"/>'],
  [/accessor|peripheral|mouse/i, '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/>'],
  [/bulk|wholesale|order|packag/i, '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>'],
  [/power|\bups\b|battery/i, '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'],
  [/cold/i, '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10M9 3.500l3 2.500 3-2.500M9 20.500l3-2.500 3 2.500"/>'],
  [/parcel/i, '<path d="M12 4l9 5-9 5-9-5zM3 14l9 5 9-5"/>'],
  [/\bplots?\b/i, '<path d="M4 4h16v16H4zM12 4v16M4 12h16"/>'],
  [/\bland\b/i, '<path d="M12 3v11M12 3l7 3-7 3M12 12l9 4.500L12 21l-9-4.500z"/>'],
  [/cloud|workspace|host/i, '<path d="M7 19h11a4 4 0 0 0 0-8 6 6 0 0 0-11.500-1.500A4.800 4.800 0 0 0 7 19z"/>'],
  [/secur|cyber|protect/i, '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>'],
  [/telephon|voice|\bcall|communicat/i, '<path d="M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>'],
  [/\bIT\b|[Mm]anaged|[Ee]nterprise|[Ss]upport/, '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 21h8M12 16v5"/>'],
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

/** A line that is too long ends at a full phrase, never halfway through a sentence. */
export const whole = (v: unknown, max = 110) => {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), stop = Math.max(...['.', ',', ';', ':'].map((c) => cut.lastIndexOf(c)));
  return (stop > 30 ? cut.slice(0, stop) : cut.replace(/\s+\S*$/, '').replace(/(\s+(and|or|the|a|an|to|for|with|of|in|this|that|your|our|coming))+$/i, '')).replace(/[,;:]$/, '');
};

/** Where the logo goes inside the frame. */
export const frameLogoBox = (W: number, H: number) => { const u = Math.min(W, H * 0.8) / 1080; return { width: Math.round(440 * u), height: Math.round(132 * u), top: Math.round(32 * u) }; };

export async function frameLayers(client: any, copy: Copy, detailed: boolean, W: number, H: number, palette: Palette | undefined, tone: 'light' | 'dark' = 'dark'): Promise<OverlayOptions[]> {
  const u = Math.min(W, H * 0.8) / 1080;
  const dark = palette?.dark ?? '#140A1C', primary = palette?.primary ?? '#7C1FA0', accent = palette?.accent ?? '#FBB614';
  const headline = headlineCase(clean(copy.headline, 60)), subline = whole(copy.subline);
  // One line under the headline is enough.
  const support = subline || copy.off_offer ? '' : whole(copy.support || client.brand?.about);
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
    const serif = !!copy.serif;
    const mask = await fitted(headline, serif ? 'serif' : 'title', (serif ? 92 : 76) * u, width, (headline.length <= 22 ? 125 : 215) * u);
    // On a dark header: a gold gradient from the accent. On a light one: the brand's own dark colour.
    const stops = light ? [ink, ink, ink] : serif ? [mix(primary, '#FFFFFF', 0.25), mix(accent, '#FFFFFF', 0.45), mix(primary, '#FFFFFF', 0.25)] : [accent, '#FFD978', accent];
    const fill = svg(mask.w, mask.h, `<defs><linearGradient id="h"><stop offset="0" stop-color="${stops[0]}"/><stop offset="0.5" stop-color="${stops[1]}"/><stop offset="1" stop-color="${stops[2]}"/></linearGradient></defs><rect width="${mask.w}" height="${mask.h}" fill="url(#h)"/>`);
    layers.push({ input: await sharp(fill).composite([{ input: mask.png, blend: 'dest-in' }]).png().toBuffer(), left: centre(mask.w), top: y });
    y += mask.h + Math.round(30 * u);
    if (serif) {
      const w = Math.round(260 * u), h = Math.round(14 * u), line = light ? ink : mix(accent, '#FFFFFF', 0.2);
      layers.push({ input: svg(w, h, `<g fill="${line}"><rect y="${h / 2 - u}" width="${w / 2 - h}" height="${2 * u}"/><rect x="${w / 2 + h}" y="${h / 2 - u}" width="${w / 2 - h}" height="${2 * u}"/><path d="M${w / 2} 0l${h / 2} ${h / 2}-${h / 2} ${h / 2}-${h / 2}-${h / 2}z"/></g>`), left: centre(w), top: y });
      y += h + Math.round(26 * u);
    }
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
    const floor = H - Math.round(340 * u), gap = Math.round(16 * u), cardW = Math.round(W * 0.84), left = centre(cardW);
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

  layers.push(...(await footerLayers(client, W, H, palette)));
  return layers;
}

/** The footer of a brand: the same on every one of its designs, built only from saved brand details, never from the post.
 *  A raised curve in the middle holds the contact details, and a slanted panel in each bottom corner holds the brand's
 *  own logos, or icons for its services when no logos have been uploaded. */
export async function footerLayers(client: any, W: number, H: number, palette: Palette | undefined): Promise<OverlayOptions[]> {
  const u = Math.min(W, H * 0.8) / 1080;
  const dark = palette?.dark ?? '#140A1C', primary = palette?.primary ?? '#7C1FA0', accent = palette?.accent ?? '#FBB614';
  const paper = mix(palette?.light ?? '#FFFFFF', '#FFFFFF', 0.4);
  const [pr, pg, pb] = rgb(primary);
  const lum = 0.299 * pr + 0.587 * pg + 0.114 * pb;
  // Copper, gold and orange brands get a deep shade of their own colour; blues, navies and purples stay as they are.
  const bar = pr > pg && pg > pb && pr - pb > 40 ? mix(primary, '#000000', 0.78) : lum > 150 ? mix(primary, '#000000', 0.45) : primary;
  // Icons and lines must stand out on light paper: a white or very pale accent is swapped for a deeper brand colour.
  const tooPale = (h: string) => { const [r, g, b] = rgb(h); return 0.299 * r + 0.587 * g + 0.114 * b > 185; };
  const mark = !tooPale(accent) ? accent : !tooPale(primary) ? primary : bar;

  const height = Math.round(330 * u), top = H - height;
  const wedge = Math.round(270 * u), lip = 66 * u, rim = 6 * u;
  const x0 = wedge - 46 * u, x1 = W - x0, rise = 246 * u, pull = (x1 - x0) * 0.2;
  const curve = `M${x0} ${height}C${x0 + pull} ${height - rise / 0.75} ${x1 - pull} ${height - rise / 0.75} ${x1} ${height}`;
  const side = (flip: boolean) => {
    const x = (v: number) => (flip ? W - v : v);
    return `<path d="M${x(0)} 0L${x(lip)} 0L${x(wedge)} ${height}L${x(0)} ${height}Z" fill="${paper}"/><path d="M${x(0)} ${rim / 2}L${x(lip)} ${rim / 2}L${x(wedge)} ${height}" fill="none" stroke="${mark}" stroke-width="${rim}" stroke-linejoin="round"/>`;
  };
  const layers: OverlayOptions[] = [{
    input: svg(W, height, `<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(bar, '#FFFFFF', 0.12)}"/><stop offset="1" stop-color="${bar}"/></linearGradient></defs><path d="${curve}Z" fill="url(#f)"/><path d="${curve}" fill="none" stroke="${mark}" stroke-width="${rim}"/>${side(false)}${side(true)}`),
    left: 0, top,
  }];

  // The corners. Items stack upwards from the bottom, and each is centred in the width the slant leaves at its height.
  const room = (fromBottom: number) => wedge - ((wedge - lip) * fromBottom) / height;
  const logos: Buffer[][] = [client.corners?.left ?? [], client.corners?.right ?? []];
  const own = logos.some((l) => l.length);
  const services = own ? [] : frameServices(client);
  const half = Math.ceil(services.length / 2);
  for (const [i, items] of (own ? logos : [services.slice(0, half), services.slice(half)]).entries()) {
    const list = items.slice(0, own ? 4 : 3) as (Buffer | string)[];
    const slot = Math.min(own ? 100 * u : 136 * u, (height - 24 * u) / Math.max(1, list.length));
    for (const [n, item] of list.entries()) {
      // The first item sits highest.
      const base = 12 * u + slot * (list.length - 1 - n), middle = base + slot / 2;
      const space = room(base + slot * (own ? 0.75 : 0.45)) - 26 * u;
      const cx = i ? W - 8 * u - space / 2 : 8 * u + space / 2;
      if (typeof item !== 'string') {
        const logo = await sharp(item).resize({ width: Math.round(Math.max(24, Math.min(space, 130 * u))), height: Math.round(slot * 0.66), fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
        layers.push({ input: logo.data, blend: 'multiply', left: Math.round(cx - logo.info.width / 2), top: Math.round(H - middle - logo.info.height / 2) });
        continue;
      }
      const size = Math.round(Math.min(52 * u, slot * 0.46));
      layers.push({ input: svg(size, size, `<g transform="scale(${size / 24})" fill="none" stroke="${mark}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon(item)}</g>`), left: Math.round(cx - size / 2), top: Math.round(H - base - slot + 4 * u) });
      const t = await fitted(item, 'label', 20 * u, Math.max(80 * u, space), slot - size - 6 * u, mix(dark, '#000000', 0.15));
      layers.push({ input: t.png, left: Math.round(cx - t.w / 2), top: Math.round(H - base - slot + size + 8 * u) });
    }
  }

  // Contact details inside the curve: website at the top where it is narrowest, the longer lines lower down.
  const got = Object.fromEntries(contactLine(client)) as Record<string, string>;
  const rows = ([['web', 30, 'label'], ['phone', 30, 'label'], ['email', 24, 'body'], ['place', 20, 'body']] as const).filter(([k]) => got[k]);
  const gap = 8 * u, badge = Math.round(28 * u), pad = Math.round(12 * u);
  const set = await Promise.all(rows.map(async ([kind, size, face], i) => {
    const widest = (x1 - x0) * (0.5 + 0.12 * i);
    return { kind, t: await fitted(got[kind], face, size * u, widest - badge - pad, 48 * u) };
  }));
  const block = set.reduce((n, r) => n + Math.max(r.t.h, badge) + gap, -gap);
  let y = H - Math.max(22 * u, (rise - block) * 0.32) - block;
  for (const r of set) {
    const h = Math.max(r.t.h, badge), left = Math.round((W - badge - pad - r.t.w) / 2);
    layers.push({ input: svg(badge, badge, `<g transform="scale(${badge / 24})" fill="none" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${CONTACT_ICONS[r.kind]}</g>`), left, top: Math.round(y + (h - badge) / 2) });
    layers.push({ input: r.t.png, left: left + badge + pad, top: Math.round(y + (h - r.t.h) / 2) });
    y += h + gap;
  }
  return layers;
}

/** The same details as text for the caption, where a website or email address can be clicked. A picture cannot. */
export function withContact(client: any, caption: string) {
  const got = Object.fromEntries(contactLine(client)) as Record<string, string>;
  const site = String(client.website ?? '').trim() ? `https://${String(client.website).replace(/^https?:\/\//i, '').replace(/\/$/, '')}` : '';
  const lines = [site && `Website: ${site}`, got.email && `Email: ${got.email}`, got.phone && `Call: ${got.phone}`].filter(Boolean);
  if (!lines.length || [site, got.email].some((v) => v && caption.includes(v))) return caption;
  return `${caption.trimEnd()}\n\n${lines.join('\n')}`;
}

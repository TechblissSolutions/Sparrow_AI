// Places the client's real logo file on a generated image. The AI never redraws it.
import sharp, { type OverlayOptions, type Sharp } from 'sharp';
import { db } from './db';
import type { Guide } from './guide';
import type { Copy } from './artwork';
import { frameLayers, frameLogoBox } from './frame';

export const LOGO_POSITIONS = ['auto', 'top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-right', 'none'];
const position = (brand: any): string => (LOGO_POSITIONS.includes(brand.logo_position) ? brand.logo_position : 'auto');
const contactItems = (brand: any) => (['address', 'phone', 'email'] as const).map((k) => ({ k, text: String(brand.contact?.[k] ?? '').trim() })).filter((x) => x.text);

export function logoNote(brand: any) {
  const p = position(brand);
  const logo = p !== 'none' && (brand.logo || brand.favicon);
  const [v, h] = p.split('-');
  const where = p === 'auto' ? 'Keep the top 20% of the canvas' : `Towards the ${v} ${h}, keep about 18% of the height`;
  return [
    logo ? `${where} as sky or background that continues naturally and stays empty (no text, no objects): a logo is added there later. It must not look like a separate area: no box, panel, patch or lighter rectangle.` : '',
    contactItems(brand).length ? 'Keep the bottom 9% free of text and important detail: a contact strip is added there. Do not write any contact details yourself.' : '',
    'Never draw any logo, emblem, badge, certification or partner mark, for this company or any other (no Google, Microsoft, Zoho or similar), even if the scene asks for one.',
  ].filter(Boolean).join('\n');
}

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Makes a solid white (or other single colour) logo background transparent, working inwards from the edges. */
export async function cutBackground(data: Buffer) {
  const { data: px, info } = await sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => [...px.subarray(i * 4, i * 4 + 4)]);
  const bg = corners[0];
  const near = (i: number, c: number[]) => Math.abs(px[i] - c[0]) + Math.abs(px[i + 1] - c[1]) + Math.abs(px[i + 2] - c[2]) < 48;
  // Only when all four corners are the same opaque colour; otherwise it is already transparent or is artwork.
  if (corners.every((c) => c[3] > 250 && near(0, c))) {
    const seen = new Uint8Array(w * h);
    const queue: number[] = [];
    for (let x = 0; x < w; x++) queue.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) queue.push(y * w, y * w + w - 1);
    while (queue.length) {
      const p = queue.pop()!;
      if (seen[p] || !near(p * 4, bg)) continue;
      seen[p] = 1; px[p * 4 + 3] = 0;
      if (p % w) queue.push(p - 1);
      if (p % w < w - 1) queue.push(p + 1);
      if (p >= w) queue.push(p - w);
      if (p < w * (h - 1)) queue.push(p + w);
    }
    // Small enclosed gaps (the inside of letters such as A or P) are cleared too; large inner areas are kept.
    for (let start = 0; start < w * h; start++) {
      if (seen[start] || !near(start * 4, bg)) continue;
      const area: number[] = [], todo = [start];
      while (todo.length) {
        const p = todo.pop()!;
        if (seen[p] || !near(p * 4, bg)) continue;
        seen[p] = 1; area.push(p);
        if (p % w) todo.push(p - 1);
        if (p % w < w - 1) todo.push(p + 1);
        if (p >= w) todo.push(p - w);
        if (p < w * (h - 1)) todo.push(p + w);
      }
      if (area.length < w * h * 0.02) for (const p of area) px[p * 4 + 3] = 0;
    }
    // Edge pixels that are part background become part transparent, so no hard or pale fringe is left.
    const clear = Uint8Array.from({ length: w * h }, (_, p) => (px[p * 4 + 3] === 0 ? 1 : 0));
    for (let p = 0; p < w * h; p++) {
      if (clear[p] || !((p % w && clear[p - 1]) || (p % w < w - 1 && clear[p + 1]) || (p >= w && clear[p - w]) || (p < w * (h - 1) && clear[p + w]))) continue;
      const d = Math.abs(px[p * 4] - bg[0]) + Math.abs(px[p * 4 + 1] - bg[1]) + Math.abs(px[p * 4 + 2] - bg[2]);
      if (d < 150) px[p * 4 + 3] = Math.round((255 * d) / 150);
    }
  }
  return sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

/** How much detail (text, edges) sits in an area: low means the logo will not cover anything. */
async function busyness(art: Buffer, left: number, top: number, width: number, height: number) {
  const region = await sharp(art).extract({ left, top, width, height }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const px = region.data, w = region.info.width, c = region.info.channels;
  let strong = 0;
  for (let i = c; i < px.length; i += c) if ((i / c) % w && Math.abs(px[i] - px[i - c]) > 28) strong++;
  return strong / (width * height);
}

async function logoLayers(art: Buffer, file: Buffer, p: string, W: number, H: number, guide?: Guide, frame?: { width: number; height: number; top: number }): Promise<OverlayOptions[]> {
  const side = Math.min(W, H);
  const trimmed = await sharp(await cutBackground(file)).trim().toBuffer();
  const meta = await sharp(trimmed).metadata();
  const cw = meta.width ?? 1, ch = meta.height ?? 1;
  const box = guide?.logo.mark_box;
  const hasMotto = !!guide?.logo.has_tagline && !!box;
  // Whole logo with its motto, or only the symbol and name? The motto stays only if it would still be readable at this size.
  const fullScale = frame ? Math.min(frame.width / cw, frame.height / ch) : Math.min((side * 0.4) / cw, (side * 0.16) / ch);
  const readable = !hasMotto || guide!.logo.tagline_ratio * ch * fullScale >= side * 0.012;
  const markOnly = hasMotto && (guide!.logo_use === 'mark' || (guide!.logo_use === 'auto' && !readable));
  let source = trimmed;
  if (markOnly && box) {
    const left = Math.min(cw - 1, Math.max(0, Math.round(box[0] * cw))), top = Math.min(ch - 1, Math.max(0, Math.round(box[1] * ch)));
    source = await sharp(trimmed).extract({ left, top, width: Math.max(1, Math.min(cw - left, Math.round(box[2] * cw))), height: Math.max(1, Math.min(ch - top, Math.round(box[3] * ch))) }).trim().toBuffer();
  }
  const logo = await sharp(source).resize(frame?.width ?? Math.round(side * (markOnly ? 0.3 : 0.4)), frame?.height ?? Math.round(side * (markOnly ? 0.14 : 0.16)), { fit: 'inside', kernel: 'lanczos3', withoutEnlargement: !frame }).sharpen(frame && fullScale > 1 ? { sigma: 0.8 } : { sigma: 0.3 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = logo.info;
  const margin = Math.round(side * 0.045);
  const spot = (where: string) => ({
    left: where.endsWith('left') ? margin : where.endsWith('center') ? Math.round((W - width) / 2) : W - width - margin,
    top: where.startsWith('top') ? margin : H - height - margin - Math.round(H * 0.08),
  });
  const score = (at: { left: number; top: number }) => busyness(art, at.left, at.top, width, height);
  let at: { left: number; top: number };
  if (frame) {
    at = { left: Math.round((W - width) / 2), top: frame.top };
  } else if (p === 'auto') {
    // The calmest spot wins; top left is preferred when several are equally calm.
    const order = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-right'];
    const scores = await Promise.all(order.map(async (o, i) => (await score(spot(o))) + i * 0.004));
    at = spot(order[scores.indexOf(Math.min(...scores))]);
  } else {
    at = spot(p);
    if ((await score(at)) > 0.03) {
      const best = await score(at);
      for (const other of ['top-left', 'top-center', 'top-right']) if ((await score(spot(other))) < best * 0.6) at = spot(other);
    }
  }

  const under = (await sharp(await sharp(art).extract({ ...at, width, height }).toBuffer()).removeAlpha().stats()).channels;
  const behind = frame ? 20 : lum(under[0].mean, under[1].mean, under[2].mean);
  // The logo's own colours are never changed, except a black, grey or white logo that would vanish: it is switched as a whole.
  const px = Buffer.from(logo.data);
  let solid = 0, neutral = 0, faint = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const [r, g, b] = px.subarray(i, i + 3);
    solid++;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 60) neutral++;
    if (Math.abs(lum(r, g, b) - behind) < 70) faint++;
  }
  const hard = solid > 0 && faint / solid > 0.25;
  if (hard && neutral / solid > 0.98) {
    for (let i = 0; i < px.length; i += 4) px.fill(behind < 140 ? 255 : 20, i, i + 3);
    return [{ input: await sharp(px, { raw: { width, height, channels: 4 } }).png().toBuffer(), ...at }];
  }
  const mark = await sharp(px, { raw: { width, height, channels: 4 } }).png().toBuffer();
  if (!hard) return [{ input: mark, ...at }];
  // On the frame's dark header a glow looks like blur: a dark logo sits on a clean light plate instead, colours untouched.
  if (frame && behind < 140) {
    const x = Math.round(height * 0.14), y = Math.round(height * 0.08);
    const plate = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width + 2 * x}" height="${height + 2 * y}"><rect width="100%" height="100%" rx="${Math.round(height * 0.16)}" fill="#FFFFFF"/></svg>`);
    return [{ input: plate, left: Math.max(0, at.left - x), top: Math.max(0, at.top - y) }, { input: mark, ...at }];
  }
  // Only when a coloured logo is hard to see: a faint shadow of its own shape, without any visible patch.
  const shade = Buffer.from(px);
  for (let i = 0; i < shade.length; i += 4) { shade.fill(behind < 140 ? 255 : 0, i, i + 3); shade[i + 3] = Math.round(shade[i + 3] * 0.55); }
  const halo = await sharp(shade, { raw: { width, height, channels: 4 } }).extend({ top: 12, bottom: 12, left: 12, right: 12, background: { r: 0, g: 0, b: 0, alpha: 0 } }).blur(5).png().toBuffer();
  return [{ input: halo, left: Math.max(0, at.left - 12), top: Math.max(0, at.top - 12) }, { input: mark, ...at }];
}

/** Whether the design should be light or dark behind the logo, from the logo's black, grey and white parts. */
export async function logoTone(client: any): Promise<'light' | 'dark'> {
  const id = client.brand.logo || client.brand.favicon;
  try {
    const [m] = id ? await db()`select data from media where id = ${id} and client_id = ${client.id}` : [];
    if (!m) return 'dark';
    const { data } = await sharp(await cutBackground(m.data)).resize(200, 200, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let dark = 0, light = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      const l = lum(data[i], data[i + 1], data[i + 2]);
      if (l < 110) dark++; else if (l > 190) light++;
    }
    return dark > light ? 'light' : 'dark';
  } catch { return 'dark'; }
}

const ICONS = {
  address: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.500a2.500 2.500 0 0 1 0 5z',
  phone: 'M6.6 10.8a15 15 0 0 0 6.600 6.600l2.200-2.200c.3-.3.700-.4 1-.2 1.100.4 2.300.6 3.600.6.600 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.500c.6 0 1 .4 1 1 0 1.3.200 2.500.6 3.600.1.300 0 .7-.2 1z',
  email: 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm9 7.500L4 7.500V17h16V7.500z',
};
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The contact strip is drawn by code, so numbers and addresses are always exact. */
function footer(brand: any, colour: string, W: number, H: number) {
  const items = contactItems(brand);
  if (!items.length) return null;
  const h = Math.round(Math.min(W, H) * 0.075);
  const gap = 1.6; // space between entries, in font sizes
  const chars = items.reduce((n, x) => n + x.text.length, 0);
  const size = Math.min(h * 0.34, (W * 0.94) / (chars * 0.56 + items.length * 1.5 + (items.length - 1) * gap));
  const widths = items.map((x) => x.text.length * size * 0.56 + size * 1.5);
  let x = (W - widths.reduce((a, b) => a + b, 0) - (items.length - 1) * gap * size) / 2;
  const parts = items.map((item, i) => {
    const out = `<g transform="translate(${x},${h / 2 - size * 0.6}) scale(${(size * 1.2) / 24})"><path d="${ICONS[item.k]}" fill="#FFFFFF"/></g>
      <text x="${x + size * 1.5}" y="${h / 2 + size * 0.35}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="#FFFFFF">${esc(item.text)}</text>
      ${i < items.length - 1 ? `<rect x="${x + widths[i] + (gap * size) / 2}" y="${h * 0.28}" width="1.5" height="${h * 0.44}" fill="#FFFFFF" fill-opacity="0.5"/>` : ''}`;
    x += widths[i] + gap * size;
    return out;
  });
  // The brand colour, darkened so white text stays readable.
  const dark = /^#[0-9a-f]{6}$/i.test(colour) ? `#${[1, 3, 5].map((i) => Math.round(parseInt(colour.slice(i, i + 2), 16) * 0.45).toString(16).padStart(2, '0')).join('')}` : '#0E0A14';
  return { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}"><rect width="${W}" height="${h}" fill="${dark}" fill-opacity="0.94"/><rect width="${W}" height="2" fill="${esc(colour || '#FFFFFF')}"/>${parts.join('')}</svg>`), left: 0, top: H - h };
}

/** Models often return about 1000 px. The logo, text and strip are drawn on a larger canvas so their edges stay crisp. */
export async function enlarge(img: { mime: string; data: Buffer }, target = Number(process.env.IMAGE_MIN_LONG_SIDE ?? 2048)) {
  const { width = 0, height = 0 } = await sharp(img.data).metadata();
  const long = Math.max(width, height);
  if (!long || long >= target) return img;
  const k = target / long;
  return { mime: 'image/png', data: await sharp(img.data).resize(Math.round(width * k), Math.round(height * k), { kernel: 'lanczos3' }).sharpen({ sigma: 0.8 }).png().toBuffer() };
}

/** High-quality JPEG, lowered a step at a time only if the file would be too large to serve. */
export async function encode(pipeline: Sharp) {
  const raw = await pipeline.png().toBuffer();
  let out = raw;
  for (const quality of [93, 88, 82, 76]) {
    out = await sharp(raw).jpeg({ quality, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
    if (out.length <= 3_600_000) break;
  }
  return out;
}

/** Adds the branding to a finished design: the full brand frame, or only logo and contact strip when the AI drew the words. */
export async function addBranding(client: any, img: { mime: string; data: Buffer }, colour: string, guide?: Guide, text?: { copy: Copy; detailed: boolean }) {
  // Mark only, but the logo file has no separable mark: the favicon is used instead.
  const id = guide?.logo_use === 'mark' && !guide.logo.mark_box && client.brand.favicon ? client.brand.favicon : client.brand.logo || client.brand.favicon;
  const p = position(client.brand);
  try {
    img = await enlarge(img);
    const { width: W = 0, height: H = 0 } = await sharp(img.data).metadata();
    const layers: OverlayOptions[] = [];
    if (text) {
      try { layers.push(...(await frameLayers(client, text.copy, text.detailed, W, H, guide?.palette))); }
      catch (e) { console.error('The brand frame could not be drawn:', (e as Error).message); }
    } else {
      const strip = footer(client.brand, colour, W, H);
      if (strip) layers.push(strip);
    }
    if (id && p !== 'none') {
      const [m] = await db()`select data from media where id = ${id} and client_id = ${client.id}`;
      if (m) try { layers.push(...(await logoLayers(img.data, m.data, p, W, H, guide, text ? frameLogoBox(W, H) : undefined))); }
      catch (e) { console.error('Logo could not be added to the image:', (e as Error).message); }
    }
    if (!layers.length) return img;
    return { mime: 'image/jpeg', data: await encode(sharp(img.data).composite(layers)) };
  } catch (e) {
    console.error('Branding could not be added to the image:', (e as Error).message);
    return img;
  }
}

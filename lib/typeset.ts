// Prints the headline, line and button onto the design in code, so the spelling is always exact, in any script.
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Copy } from './artwork';
import type { Palette } from './guide';
import type { Layout } from './looks';

const FONT = { Bold: join(process.cwd(), 'assets', 'fonts', 'Poppins_700Bold.ttf'), SemiBold: join(process.cwd(), 'assets', 'fonts', 'Poppins_600SemiBold.ttf') };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (v: unknown, max: number) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t.length <= max ? t : t.slice(0, max); };
/** Text colour that stays readable on a solid brand colour. */
const on = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#111111' : '#FFFFFF'; };

async function line(value: string, weight: 'Bold' | 'SemiBold', size: number, width: number, align: 'left' | 'centre', colour: string) {
  const png = await sharp({ text: { text: `<span foreground="${colour}">${esc(value)}</span>`, font: `Poppins ${weight} ${size}`, fontfile: FONT[weight], width: Math.round(width), align, rgba: true, spacing: Math.round(size * 0.1) } }).png().toBuffer();
  const m = await sharp(png).metadata();
  return { png, w: m.width ?? 1, h: m.height ?? 1 };
}

const svg = (w: number, h: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="${Math.round(h)}">${body}</svg>`);
const gradient = (id: string, from: string, to: string) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`;

/**
 * Layers for the lower part of the design: a backing that depends on the layout, then the headline, line, optional points and button.
 * `bottomGap` keeps clear of the contact strip.
 */
export async function typesetLayers(copy: Copy, detailed: boolean, W: number, H: number, palette: Palette | undefined, bottomGap: number, chosen: Layout = 'shade'): Promise<OverlayOptions[]> {
  const headline = clean(copy.headline, 80), subline = clean(copy.subline, 100);
  if (!headline) return [];
  const layout: Layout = copy.festival ? 'centred' : chosen;
  const side = Math.min(W, H), margin = Math.round(W * 0.07);
  const inset = layout === 'card' ? Math.round(side * 0.04) : 0;
  const x0 = margin + inset;
  const width = layout === 'side' ? Math.round(W * (H >= W ? 0.62 : 0.5)) : W - x0 * 2;
  const centred = layout === 'centred';
  const align = centred ? 'centre' : 'left';
  const dark = palette?.dark ?? '#0E0A14', light = palette?.light ?? '#F8F5FA', primary = palette?.primary ?? '#7C1FA0', secondary = palette?.secondary ?? '#D6417A', accent = palette?.accent ?? '#FBB614';
  const card = layout === 'card';
  const ink = card ? (on(dark) === '#FFFFFF' ? dark : '#111111') : '#FFFFFF';
  const headInk = layout === 'block' ? on(primary) : ink;
  const points = (detailed && !copy.festival && Array.isArray(copy.points) ? copy.points : []).map((p) => clean(p, 30)).filter(Boolean).slice(0, 3);
  const cta = detailed && !copy.festival ? clean(copy.cta, 30) : '';
  const bottom = H - bottomGap - Math.round(H * 0.045) - inset;

  // Everything shrinks together until the block fits below the logo area.
  const build = async (scale: number) => {
    const s = side * scale;
    let size = Math.round(s * (layout === 'side' ? 0.09 : 0.082)), head = await line(headline, 'Bold', size, width, align, headInk);
    while (head.h > H * (layout === 'side' ? 0.34 : 0.27) && size > side * 0.035) { size = Math.round(size * 0.9); head = await line(headline, 'Bold', size, width, align, headInk); }
    const sub = subline ? await line(subline, 'SemiBold', Math.round(s * 0.032), width, align, card ? ink : '#F1F5F9') : null;
    const tags = points.length ? await line(points.join('   •   '), 'SemiBold', Math.round(s * 0.026), width, align, card ? ink : accent) : null;
    const button = cta ? await line(cta, 'Bold', Math.round(s * 0.03), width, 'centre', on(primary)) : null;
    const gap = Math.round(s * 0.02), barH = Math.max(4, Math.round(s * 0.007)), barW = Math.round(W * 0.14);
    const padX = Math.round(s * 0.04), padY = Math.round(s * 0.018), boxPad = layout === 'block' ? Math.round(s * 0.022) : 0;
    const btnW = button ? button.w + padX * 2 : 0, btnH = button ? button.h + padY * 2 : 0;
    const total = barH + gap + head.h + boxPad * 2 + (sub ? gap + sub.h : 0) + (tags ? gap + tags.h : 0) + (button ? Math.round(gap * 1.4) + btnH : 0);
    return { head, sub, tags, button, gap, barH, barW, padX, padY, boxPad, btnW, btnH, total };
  };
  let b = await build(1);
  for (let scale = 0.88; b.total > bottom - H * 0.28 && scale > 0.45; scale *= 0.88) b = await build(scale);
  let y = Math.round(bottom - b.total);
  const layers: OverlayOptions[] = [];

  // What sits behind the words.
  if (layout === 'band') {
    const top = Math.max(0, y - Math.round(H * 0.05)), h = H - top;
    layers.push({ input: svg(W, h, `<rect width="${W}" height="${h}" fill="${dark}" fill-opacity="0.97"/><rect width="${W}" height="${Math.max(6, side * 0.008)}" fill="${accent}"/>`), left: 0, top });
  } else if (card) {
    const top = Math.max(0, y - inset), h = bottom + inset - top, w = W - margin * 2;
    layers.push({ input: svg(w, h, `<rect width="${w}" height="${h}" rx="${side * 0.035}" fill="${light}" fill-opacity="0.96"/>`), left: margin, top });
  } else if (layout === 'side') {
    layers.push({ input: svg(W, H, `<defs><linearGradient id="g"><stop offset="0" stop-color="${dark}" stop-opacity="0.94"/><stop offset="0.55" stop-color="${dark}" stop-opacity="0.75"/><stop offset="0.9" stop-color="${dark}" stop-opacity="0"/></linearGradient><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0.2" stop-color="black"/><stop offset="0.45" stop-color="white"/></linearGradient><mask id="m"><rect width="${W}" height="${H}" fill="url(#v)"/></mask></defs><rect width="${W}" height="${H}" fill="url(#g)" mask="url(#m)"/>`), left: 0, top: 0 });
  } else {
    const top = Math.max(0, y - Math.round(H * 0.16)), h = H - top;
    layers.push({ input: svg(W, h, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark}" stop-opacity="0"/><stop offset="0.45" stop-color="${dark}" stop-opacity="0.62"/><stop offset="1" stop-color="${dark}" stop-opacity="0.9"/></linearGradient></defs><rect width="${W}" height="${h}" fill="url(#g)"/>`), left: 0, top });
  }

  const left = (w: number) => (centred ? Math.round((W - w) / 2) : x0);
  const bar = svg(b.barW, b.barH, `${gradient('b', secondary, card ? primary : accent)}<rect width="${b.barW}" height="${b.barH}" rx="${b.barH / 2}" fill="url(#b)"/>`);
  layers.push({ input: bar, left: left(b.barW), top: y }); y += b.barH + b.gap;
  if (layout === 'block') {
    const w = Math.min(W - x0, b.head.w + b.boxPad * 2), h = b.head.h + b.boxPad * 2;
    layers.push({ input: svg(w, h, `<rect width="${w}" height="${h}" rx="${side * 0.012}" fill="${primary}"/>`), left: x0 - b.boxPad, top: y });
    y += b.boxPad;
  }
  layers.push({ input: b.head.png, left: left(b.head.w), top: y }); y += b.head.h + b.boxPad;
  if (b.sub) { y += b.gap; layers.push({ input: b.sub.png, left: left(b.sub.w), top: y }); y += b.sub.h; }
  if (b.tags) { y += b.gap; layers.push({ input: b.tags.png, left: left(b.tags.w), top: y }); y += b.tags.h; }
  if (b.button) {
    y += Math.round(b.gap * 1.4);
    const pill = svg(b.btnW, b.btnH, `${gradient('p', primary, secondary)}<rect width="${b.btnW}" height="${b.btnH}" rx="${b.btnH / 2}" fill="url(#p)"/>`);
    layers.push({ input: pill, left: left(b.btnW), top: y }, { input: b.button.png, left: left(b.btnW) + b.padX, top: y + b.padY });
  }
  return layers;
}

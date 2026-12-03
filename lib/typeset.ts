// Prints the headline, line and button onto the design in code, so the spelling is always exact, in any script.
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Copy } from './artwork';
import type { Palette } from './guide';

const FONT = { Bold: join(process.cwd(), 'assets', 'fonts', 'Poppins_700Bold.ttf'), SemiBold: join(process.cwd(), 'assets', 'fonts', 'Poppins_600SemiBold.ttf') };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (v: unknown, max: number) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t.length <= max ? t : t.slice(0, max); };

async function line(value: string, weight: 'Bold' | 'SemiBold', size: number, width: number, align: 'left' | 'centre', colour: string) {
  const png = await sharp({ text: { text: `<span foreground="${colour}">${esc(value)}</span>`, font: `Poppins ${weight} ${size}`, fontfile: FONT[weight], width: Math.round(width), align, rgba: true, spacing: Math.round(size * 0.1) } }).png().toBuffer();
  const m = await sharp(png).metadata();
  return { png, w: m.width ?? 1, h: m.height ?? 1 };
}

/**
 * Layers for the lower part of the design: a soft brand-coloured shade, then the headline, line, optional points and button.
 * `bottomGap` keeps clear of the contact strip.
 */
export async function typesetLayers(copy: Copy, detailed: boolean, W: number, H: number, palette: Palette | undefined, bottomGap: number): Promise<OverlayOptions[]> {
  const headline = clean(copy.headline, 80), subline = clean(copy.subline, 100);
  if (!headline) return [];
  const side = Math.min(W, H), margin = Math.round(W * 0.07), width = W - margin * 2;
  const centred = !!copy.festival;
  const align = centred ? 'centre' : 'left';
  const dark = palette?.dark ?? '#0E0A14', primary = palette?.primary ?? '#7C1FA0', secondary = palette?.secondary ?? '#D6417A', accent = palette?.accent ?? '#FBB614';
  const points = (detailed && !copy.festival && Array.isArray(copy.points) ? copy.points : []).map((p) => clean(p, 30)).filter(Boolean).slice(0, 3);
  const cta = detailed && !copy.festival ? clean(copy.cta, 30) : '';

  // Headline shrinks until it fits in at most a quarter of the height.
  let size = Math.round(side * 0.082), head = await line(headline, 'Bold', size, width, align, '#FFFFFF');
  while (head.h > H * 0.27 && size > side * 0.04) { size = Math.round(size * 0.9); head = await line(headline, 'Bold', size, width, align, '#FFFFFF'); }
  const sub = subline ? await line(subline, 'SemiBold', Math.round(side * 0.032), width, align, '#F1F5F9') : null;
  const tags = points.length ? await line(points.join('   •   '), 'SemiBold', Math.round(side * 0.026), width, align, accent) : null;
  const button = cta ? await line(cta, 'Bold', Math.round(side * 0.03), width, 'centre', '#FFFFFF') : null;

  const gap = Math.round(side * 0.02), barH = Math.max(4, Math.round(side * 0.007)), barW = Math.round(W * 0.14);
  const padX = Math.round(side * 0.04), padY = Math.round(side * 0.018);
  const btnW = button ? button.w + padX * 2 : 0, btnH = button ? button.h + padY * 2 : 0;
  const total = barH + gap + head.h + (sub ? gap + sub.h : 0) + (tags ? gap + tags.h : 0) + (button ? gap * 1.4 + btnH : 0);
  const bottom = H - bottomGap - Math.round(H * 0.045);
  let y = Math.max(Math.round(H * 0.3), Math.round(bottom - total));
  const scrimTop = Math.max(0, y - Math.round(H * 0.16));
  const scrim = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H - scrimTop}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark}" stop-opacity="0"/><stop offset="0.45" stop-color="${dark}" stop-opacity="0.62"/><stop offset="1" stop-color="${dark}" stop-opacity="0.9"/></linearGradient></defs><rect width="${W}" height="${H - scrimTop}" fill="url(#g)"/></svg>`);
  const left = (w: number) => (centred ? Math.round((W - w) / 2) : margin);
  const layers: OverlayOptions[] = [{ input: scrim, left: 0, top: scrimTop }];
  const bar = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${barW}" height="${barH}"><defs><linearGradient id="b"><stop offset="0" stop-color="${secondary}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs><rect width="${barW}" height="${barH}" rx="${barH / 2}" fill="url(#b)"/></svg>`);
  layers.push({ input: bar, left: left(barW), top: y }); y += barH + gap;
  layers.push({ input: head.png, left: left(head.w), top: y }); y += head.h;
  if (sub) { y += gap; layers.push({ input: sub.png, left: left(sub.w), top: y }); y += sub.h; }
  if (tags) { y += gap; layers.push({ input: tags.png, left: left(tags.w), top: y }); y += tags.h; }
  if (button) {
    y += Math.round(gap * 1.4);
    const pill = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${btnW}" height="${btnH}"><defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${primary}"/><stop offset="1" stop-color="${secondary}"/></linearGradient></defs><rect width="${btnW}" height="${btnH}" rx="${btnH / 2}" fill="url(#p)"/></svg>`);
    layers.push({ input: pill, left: left(btnW), top: y }, { input: button.png, left: left(btnW) + padX, top: y + padY });
  }
  return layers;
}

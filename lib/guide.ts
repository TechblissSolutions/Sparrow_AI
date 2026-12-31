// The brand guideline: colours, lettering style and logo facts, kept per client and used by every design.
import sharp from 'sharp';
import { askVision } from './ai';
import { db } from './db';
import { brandColours } from './palette';
import { cutBackground } from './overlay';

export type Palette = { primary: string; secondary: string; accent: string; dark: string; light: string };
export type Guide = {
  logo_id: string;
  manual?: boolean; // colours typed by the admin: kept as they are
  palette?: Palette;
  tagline: string;
  type_feel: string;
  logo: { kind: string; has_tagline: boolean; tagline_ratio: number; mark_box?: [number, number, number, number] };
  logo_use: 'auto' | 'full' | 'mark';
};

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

const lum = (h: string) => { const [r, g, b] = rgb(h); return 0.299 * r + 0.587 * g + 0.114 * b; };
const vivid = (h: string) => Math.max(...rgb(h)) - Math.min(...rgb(h)) >= 40;
/** Red-orange to yellow: rich when bright, muddy when darkened. */
const warm = (h: string) => { const [r, g, b] = rgb(h); if (!vivid(h) || r < g || g < b) return false; const hue = (60 * (g - b)) / (r - b); return hue >= 16 && hue <= 62; };

/** Gives each brand colour a job. A brand with one colour gets tints of it. */
export function derivePalette(colours: string[]): Palette | undefined {
  const c = colours.filter(isHex).map((x) => x.toUpperCase());
  if (!c.length) return undefined;
  const deep = c.find((x) => !warm(x) && lum(x) < 170 && vivid(x));
  const primary = deep ?? c[0];
  const rest = c.filter((x) => x !== primary);
  const secondary = rest[0] ?? mix(primary, '#FFFFFF', 0.35);
  const accent = rest.find(warm) ?? rest[1] ?? rest[0] ?? mix(primary, '#FFFFFF', 0.55);
  // A brand with only warm colours sits on a deep navy-charcoal instead of brown.
  const dark = deep ? mix(deep, '#000000', 0.72) : warm(primary) ? '#121826' : mix(primary, '#000000', 0.82);
  return { primary, secondary, accent, dark, light: mix(primary, '#FFFFFF', 0.94) };
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** The AI looks at the logo once: does it carry a motto, how is the lettering styled, where is the mark without the motto. */
async function readLogo(file: Buffer) {
  try {
    const png = await sharp(await cutBackground(file)).trim().flatten({ background: '#ffffff' }).resize(900, 900, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    const out = await askVision<any>(`Analyse this company logo for a brand guideline. Reply with JSON only:
{"kind":"wordmark|icon|lockup","has_tagline":true or false,"tagline":"the exact motto or slogan line in the logo, or empty","tagline_height_ratio":height of the motto text divided by the full logo height (0 to 1),"mark_box":[x,y,w,h] as fractions of this image (0 to 1) around the main symbol and company name WITHOUT the motto line,"type_feel":"the lettering style in 6 words or fewer, for a designer"}
A motto is a small descriptive line such as a slogan under or beside the name. A registered mark or a name alone is not a motto.`, [{ mime: 'image/png', data: png.toString('base64') }]);
    if (!out) return null;
    const b = Array.isArray(out.mark_box) ? out.mark_box.map((v: unknown) => num(v, NaN)) : [];
    const ok = b.length === 4 && b.every(Number.isFinite) && b[0] >= 0 && b[1] >= 0 && b[2] >= 0.2 && b[3] >= 0.2 && b[0] + b[2] <= 1.02 && b[1] + b[3] <= 1.02 && b[2] * b[3] < 0.94;
    return {
      tagline: String(out.tagline ?? '').slice(0, 80),
      type_feel: String(out.type_feel ?? '').slice(0, 60),
      logo: { kind: String(out.kind ?? 'lockup').slice(0, 12), has_tagline: !!out.has_tagline && ok, tagline_ratio: Math.min(0.5, Math.max(0.02, num(out.tagline_height_ratio, 0.1))), ...(ok ? { mark_box: b as [number, number, number, number] } : {}) },
    };
  } catch (e) { console.error('Logo could not be analysed:', (e as Error).message); return null; }
}

/** Returns the client's guideline, building and saving it the first time or when the logo changes. */
export async function ensureGuide(client: any, force = false): Promise<Guide> {
  const b = client.brand, logoId: string = b.logo || b.favicon || '';
  let g: Guide | undefined = b.guide;
  if (!g || g.logo_id !== logoId || force) {
    let read = null;
    if (logoId) {
      const [m] = await db()`select data from media where id = ${logoId} and client_id = ${client.id}`;
      if (m) read = await readLogo(m.data);
    }
    g = {
      logo_id: logoId, manual: g?.manual, palette: g?.manual ? g.palette : undefined,
      tagline: g?.manual && g.tagline ? g.tagline : read?.tagline ?? '',
      type_feel: read?.type_feel ?? g?.type_feel ?? '',
      logo: read?.logo ?? g?.logo ?? { kind: 'lockup', has_tagline: false, tagline_ratio: 0.1 },
      logo_use: g?.logo_use ?? 'auto',
    };
    await db()`update clients set brand = brand || ${db().json({ guide: g as any })} where id = ${client.id}`;
    client.brand = { ...b, guide: g };
  }
  // Colours follow the logo (or the admin's Settings) unless the guideline was edited by hand.
  return { ...g, palette: g.manual && g.palette ? g.palette : derivePalette(await brandColours(client)) };
}

// The company's colours: typed by the admin, else read from its logo, else from its website.
import sharp from 'sharp';
import { db } from './db';

/** Main colours in an image, ignoring white, black and greys. */
async function coloursIn(data: Buffer) {
  const { data: px } = await sharp(data).resize(120, 120, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  let total = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b, a] = px.subarray(i, i + 4);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (a < 200 || max < 40 || max - min < 40) continue;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bin.n++; bin.r += r; bin.g += g; bin.b += b; total++;
    bins.set(key, bin);
  }
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0').toUpperCase();
  const picked: number[][] = [];
  for (const x of [...bins.values()].sort((a, b) => b.n - a.n)) {
    if (x.n < total * 0.06 || picked.length === 3) break;
    const c = [x.r / x.n, x.g / x.n, x.b / x.n];
    if (picked.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 60)) picked.push(c);
  }
  return picked.map((c) => `#${c.map(hex).join('')}`);
}

export async function brandColours(client: any): Promise<string[]> {
  const brand = client.brand;
  if (brand.colours_manual && brand.colours?.length) return brand.colours;
  for (const id of [brand.logo, brand.favicon].filter(Boolean)) {
    try {
      const [m] = await db()`select data from media where id = ${id} and client_id = ${client.id}`;
      const found = m ? await coloursIn(m.data) : [];
      if (found.length) return found;
    } catch { /* unreadable file such as .ico: try the next source */ }
  }
  return brand.colours ?? [];
}

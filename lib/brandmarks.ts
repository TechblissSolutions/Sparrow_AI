// Finds the client's logo and favicon on their website and stores copies.
import sharp from 'sharp';
import { db } from './db';
import { publicUrl } from './web';
import { renderPage } from './render';

export async function fetchPublic(input: string, max: number) {
  let url = await publicUrl(input);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; SparrowAI/1.0)', accept: '*/*' } });
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) { url = await publicUrl(new URL(next, url).href); continue; }
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > max) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return data.length && data.length <= max ? { url: url.href, data } : null;
  }
  return null;
}

/** Re-encodes to PNG, so nothing executable (such as script inside an SVG) is ever served from this app. */
export async function toPng(data: Buffer) {
  if (data.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0]))) return { mime: 'image/x-icon', data }; // .ico
  try {
    // An SVG is drawn large, so the logo stays sharp on a 2048 px design.
    const vector = /<svg[\s>]/i.test(data.subarray(0, 1000).toString('utf8'));
    return { mime: 'image/png', data: await sharp(data, { limitInputPixels: 25_000_000, ...(vector ? { density: 288 } : {}) }).resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).png().toBuffer() };
  }
  catch { return null; }
}

const OTHERS = /client|partner|customer|trusted|sponsor|payment|brands?\/|testimonial|certif/i; // other companies' logos
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Ranks possible logos. Matching the business name counts most; other companies' logos are skipped. */
export function rankLogos(found: { url: string; hint?: string; inHeader?: boolean }[], base: string, name = '') {
  const host = new URL(base).hostname.replace(/^www\./, '').split('.')[0];
  const words = [squash(host), squash(name), ...name.split(/\s+/).map(squash)].filter((w) => w.length > 1);
  const scored = found.flatMap((f) => {
    let url: URL;
    try { url = new URL(f.url.replace(/&amp;/g, '&'), base); } catch { return []; }
    if (!/^https?:$/.test(url.protocol) || OTHERS.test(`${url.pathname} ${f.hint ?? ''}`)) return [];
    const file = squash(url.pathname.split('/').pop() ?? '');
    const hint = squash(f.hint ?? '');
    const own = words.some((w) => file.includes(w) || hint.includes(w));
    const score = (own ? 5 : 0) + (f.inHeader ? 4 : 0) + (/logo/.test(file + hint) ? 2 : 0);
    // A bare "logo" mention is not enough: it must also be the business's own, in the header, or be called just "logo".
    return own || f.inHeader || /^logo/.test(file) ? [{ href: url.href, score }] : [];
  });
  return [...new Set(scored.sort((a, b) => b.score - a.score).map((x) => x.href))].slice(0, 5);
}

const attr = (tag: string, key: string) => tag.match(new RegExp(`\\s${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((x) => x != null) ?? '';

export function logoImages(html: string) {
  const out: { url: string; hint: string; inHeader: boolean }[] = [];
  const header = (html.match(/<(header|nav)\b[\s\S]*?<\/\1>/gi) ?? []).join(' ');
  const ld = html.match(/"logo"\s*:\s*(?:\{[^}]*?"url"\s*:\s*)?"([^"]+)"/i);
  if (ld) out.push({ url: ld[1].replace(/\\\//g, '/'), hint: 'logo', inHeader: true });
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    // Lazy-loaded pages keep a placeholder in src and the real file elsewhere.
    const url = [attr(tag, 'data-src'), attr(tag, 'data-lazy-src'), attr(tag, 'src'), attr(tag, 'srcset').split(/\s|,/)[0]].find((u) => u && !u.startsWith('data:'));
    const hint = [attr(tag, 'class'), attr(tag, 'id'), attr(tag, 'alt')].join(' ');
    if (url && /logo/i.test(`${hint} ${url}`)) out.push({ url, hint, inHeader: header.includes(tag) });
  }
  return out;
}

export function candidates(html: string, base: string, name = '') {
  const abs = (u: string) => { try { const x = new URL(u.replace(/&amp;/g, '&'), base); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
  const links = (html.match(/<link\b[^>]*>/gi) ?? []).filter((t) => /icon/i.test(attr(t, 'rel')));
  const size = (t: string) => (/apple-touch/i.test(attr(t, 'rel')) ? 180 : parseInt(attr(t, 'sizes')) || 16);
  const icons = links.sort((a, b) => size(b) - size(a)).map((t) => attr(t, 'href'));
  return {
    logo: rankLogos(logoImages(html), base, name),
    favicon: [...new Set([...icons, '/favicon.ico'].map(abs).filter(Boolean))].slice(0, 4),
  };
}

/** Sites built with React, Vue and similar often name the logo only inside their JavaScript files. */
async function scriptLogos(html: string, base: string) {
  const out: { url: string }[] = [];
  const own = new URL(base).host;
  const scripts = [...html.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi)].map((m) => new URL(m[1], base)).filter((u) => u.host === own).slice(0, 3);
  for (const src of scripts) {
    const file = await fetchPublic(src.href, 4_000_000).catch(() => null);
    for (const m of file?.data.toString('utf8').matchAll(/["'`]([^"'`\s<>(){}]{0,200}logo[^"'`\s<>(){}]{0,100}\.(?:png|svg|webp|jpe?g))["'`]/gi) ?? [])
      out.push({ url: m[1] });
  }
  return out;
}

export async function storeMark(clientId: number, data: Buffer) {
  const img = await toPng(data);
  if (!img) return null;
  const [m] = await db()`insert into media (client_id, mime, data) values (${clientId}, ${img.mime}, ${img.data}) returning id`;
  return m.id as string;
}

export async function findBrandMarks(clientId: number, website: string, name = '') {
  const out: { logo?: string; favicon?: string } = {};
  const take = async (key: 'logo' | 'favicon', urls: string[]) => {
    for (const url of urls) {
      if (out[key]) return;
      const file = await fetchPublic(url, 2_000_000).catch(() => null);
      const id = file && (await storeMark(clientId, file.data));
      if (id) out[key] = id;
    }
  };
  try {
    const page = await fetchPublic(website, 3_000_000);
    const base = page?.url ?? (await publicUrl(website)).href;
    let html = page?.data.toString('utf8') ?? '';
    let found = candidates(html, base, name);
    // No logo in what the server sent: look at the page as a browser builds it.
    if (!found.logo.length) {
      const seen = await renderPage(base).catch(() => null);
      if (seen) { html = seen.html; found = candidates(html, base, name); }
    }
    await take('logo', found.logo);
    if (!out.logo) await take('logo', rankLogos(await scriptLogos(html, base), base, name));
    await take('favicon', found.favicon);
    // Last resort for the favicon: Google's public favicon service (it only receives the domain name).
    if (!out.favicon) await take('favicon', [`https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(base).hostname)}`]);
  } catch (e) { console.warn('Logo search failed:', (e as Error).message); }
  return out;
}

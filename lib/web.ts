import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { fail } from './http';

const isPrivate = (ip: string) =>
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) ||
  /^(::1?$|f[cd]|fe[89ab]|::ffff:)/i.test(ip);

/** Only public http(s) hosts, so a typed-in URL cannot reach internal services. */
export async function publicUrl(input: string) {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`); }
  catch { return fail(400, 'Enter a valid website address'); }
  if (!['http:', 'https:'].includes(u.protocol)) fail(400, 'Only http and https addresses are allowed');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => fail(400, `Cannot resolve ${host}`))).map((a) => a.address);
  if (ips.some(isPrivate)) fail(400, 'That address is not public');
  return u;
}

/** What the page says about itself in its title and descriptions. Sites built with JavaScript often say nothing else here. */
export function headText(html: string) {
  const found = [html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? ''];
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/\b(name|property)\s*=\s*["'](og:|twitter:)?(description|title|site_name)["']/i.test(tag)) found.push(tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i)?.[2] ?? '');
  }
  return [...new Set(found.map((t) => t.trim()).filter(Boolean))].join('. ');
}

export async function readWebsite(input: string) {
  let url = await publicUrl(input);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; SparrowAI/1.0)' } });
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) { url = await publicUrl(new URL(next, url).href); continue; }
    if (!res.ok) fail(422, `The website returned ${res.status}`);
    const html = (await res.text()).slice(0, 600000);
    const body = html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
    const text = `${headText(html)} ${body}`.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 18000);
    const colours = [...new Set((html.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((c) => c.toUpperCase()))]
      .filter((c) => !['#FFFFFF', '#000000'].includes(c)).slice(0, 4);
    if (text.length < 120) fail(422, 'Not enough readable text on that page. Add the business summary by hand.');
    return { url: url.href, text, colours };
  }
  return fail(422, 'Too many redirects');
}

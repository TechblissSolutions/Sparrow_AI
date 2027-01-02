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

const plain = (html: string) => html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
const tidy = (t: string) => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const coloursIn = (html: string) => [...new Set((html.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((c) => c.toUpperCase()))]
  .filter((c) => !['#FFFFFF', '#000000'].includes(c)).slice(0, 4);

/** The page as the server sends it. Null when it refuses or cannot be reached, so that a browser can still try. */
async function fetchPage(start: URL) {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; SparrowAI/1.0)' } }).catch(() => null);
    if (!res) return { url: url.href, html: '', status: 0 };
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) { url = await publicUrl(new URL(next, url).href); continue; }
    return { url: url.href, html: res.ok ? (await res.text()).slice(0, 600000) : '', status: res.status };
  }
  return { url: url.href, html: '', status: 310 };
}

/** Pages on the same site that usually say what the business does. */
const telling = (links: string[], home: string) => [...new Set(links.map((l) => l.split('#')[0]))]
  .filter((l) => { try { const u = new URL(l); return u.host === new URL(home).host && u.pathname !== '/' && /about|service|product|solution|company|contact|what-we/i.test(u.pathname); } catch { return false; } })
  .slice(0, 3);

export async function readWebsite(input: string) {
  const first = await publicUrl(input);
  const sent = await fetchPage(first);
  let url = sent.url, colours = coloursIn(sent.html);
  let body = tidy(plain(sent.html));
  let links = [...sent.html.matchAll(/<a\b[^>]*\shref=["']([^"'#]+)["']/gi)].flatMap((m) => { try { return [new URL(m[1], url).href]; } catch { return []; } });

  // Little text means the page is built by JavaScript, or turned a plain request away: open it in a browser.
  if (body.length < 800) {
    const { renderPage } = await import('./render');
    const seen = await renderPage(url);
    if (seen && tidy(seen.text).length > body.length) {
      body = tidy(seen.text);
      url = seen.url;
      links = seen.links;
      if (seen.colours.length) colours = seen.colours;
    }
    // A thin home page: the about and services pages usually hold the rest.
    if (body.length < 2500) {
      for (const link of telling(links, url)) {
        const extra = await renderPage(link).catch(() => null);
        if (extra) body += ` ${tidy(extra.text).slice(0, 4000)}`;
      }
    }
  }

  const text = tidy(`${headText(sent.html)} ${body}`).slice(0, 18000);
  if (text.length < 120) fail(422, sent.status >= 400 ? `The website returned ${sent.status}. Write a short business summary in the box and try again.` : 'Not enough readable text on that website. Write a short business summary in the box and try again.');
  return { url, text, colours };
}

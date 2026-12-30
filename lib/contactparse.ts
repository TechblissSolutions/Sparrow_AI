// Pure text matching: no network, so it can be tested on its own.
const digits = (s: string) => s.replace(/\D/g, '');
const goodPhone = (s: string) => { const d = digits(s); return d.length >= 10 && d.length <= 13 && !/^(\d)\1+$/.test(d) && !/1234567|0000000|9999999/.test(d); };
const showPhone = (s: string) => { const d = digits(s); return d.length === 12 && d.startsWith('91') ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : s.trim().replace(/\s+/g, ' '); };
const JUNK = /example\.|yourdomain|domain\.com|sentry|wixpress|\.(png|jpe?g|webp|svg|gif)$|^(name|email|you|user|test|john|jane)@/i;
const FREE = /@(gmail|yahoo|outlook|hotmail|rediffmail)\./i;
const cfDecode = (hex: string) => { const k = parseInt(hex.slice(0, 2), 16); let out = ''; for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ k); return out; };

export function parseContacts(sources: { text: string; script: boolean }[], site: string, name = '') {
  const host = new URL(site).hostname.replace(/^www\./, '');
  const words = [host.split('.')[0], ...name.split(/\s+/)].map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter((w) => w.length >= 4);
  const phones = new Map<string, number>(), emails = new Map<string, number>();
  const add = (map: Map<string, number>, value: string, score: number) => map.set(value, Math.max(map.get(value) ?? 0, score));
  for (const { text, script } of sources) {
    for (const m of text.matchAll(/tel:\s*(\+?[\d\s().-]{10,18})/gi)) if (goodPhone(m[1])) add(phones, showPhone(m[1]), 5);
    for (const m of text.matchAll(/["']?(?:telephone|phone|mobile|whatsapp)["']?\s*:\s*["'](\+?[\d\s().-]{10,18})["']/gi)) if (goodPhone(m[1])) add(phones, showPhone(m[1]), 4);
    for (const m of text.matchAll(/(?<![\d.])\+91[\s-]?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g)) if (goodPhone(m[0])) add(phones, showPhone(m[0]), 3);
    const list: [string, boolean][] = [...text.matchAll(/(mailto:\s*)?\b([a-z0-9._%+-]{2,40}@[a-z0-9.-]+\.[a-z]{2,10})\b/gi)].map((m): [string, boolean] => [m[2], !!m[1]]);
    for (const m of text.matchAll(/data-cfemail="([0-9a-f]{6,})"/gi)) list.push([cfDecode(m[1]), true]);
    for (const [raw, linked] of list) {
      const email = raw.toLowerCase();
      if (JUNK.test(email)) continue;
      const own = email.endsWith(`@${host}`), named = words.some((w) => email.split('@')[0].includes(w));
      // Script files also carry library authors' addresses: only the brand's own are trusted there.
      if (script && !own && !named && !(linked && FREE.test(email))) continue;
      add(emails, email, (own ? 6 : 0) + (named ? 4 : 0) + (linked ? 3 : 0) + 1);
    }
  }
  const best = (map: Map<string, number>) => [...map].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  return { phone: best(phones), email: best(emails) };
}

export function scriptsOf(html: string, base: string) {
  const own = new URL(base).hostname.replace(/^www\./, '');
  return [...html.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi)]
    .map((m) => { try { return new URL(m[1], base); } catch { return null; } })
    .filter((u): u is URL => !!u && u.hostname.replace(/^www\./, '') === own).slice(0, 4).map((u) => u.href);
}

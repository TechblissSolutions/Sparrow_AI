// Opens a page in a real browser, for sites that build themselves with JavaScript and send an empty page to anything else.
import { publicUrl } from './web';

export type Rendered = { url: string; html: string; text: string; links: string[]; colours: string[] };

const recent = new Map<string, { at: number; page: Promise<Rendered | null> }>();

async function open() {
  const puppeteer = (await import('puppeteer-core')).default;
  const local = process.env.CHROMIUM_PATH;
  if (local) return puppeteer.launch({ executablePath: local, headless: true, args: ['--no-sandbox'] });
  const chromium = (await import('@sparticuz/chromium')).default;
  return puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
}

async function load(address: string): Promise<Rendered | null> {
  const browser = await open();
  try {
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36');
    // The page's own requests are held to the same rule as the address typed in: public hosts only.
    const hosts = new Map<string, Promise<boolean>>();
    await page.setRequestInterception(true);
    page.on('request', async (request) => {
      try {
        const url = request.url();
        if (url.startsWith('data:') || url.startsWith('blob:')) return void request.continue();
        if (['image', 'media', 'font'].includes(request.resourceType())) return void request.abort();
        const { protocol, host } = new URL(url);
        if (!/^https?:$/.test(protocol)) return void request.abort();
        if (!hosts.has(host)) hosts.set(host, publicUrl(url).then(() => true, () => false));
        return void ((await hosts.get(host)) ? request.continue() : request.abort());
      } catch { /* the page was closed while we were looking */ }
    });
    // A chat widget or tracker can keep the network busy for ever, so a timeout still leaves a readable page.
    await page.goto(address, { waitUntil: 'networkidle2', timeout: 20000 }).catch((e) => { if (!/timeout/i.test(e.message)) throw e; });
    const seen = await page.evaluate(() => {
      const count = new Map<string, number>();
      for (const el of Array.from(document.querySelectorAll('a, button, header, nav, h1, h2, [class*="btn"]')).slice(0, 400)) {
        const style = getComputedStyle(el);
        for (const value of [style.backgroundColor, style.color]) {
          const [r, g, b, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
          if (a < 0.5 || b === undefined || Math.max(r, g, b) - Math.min(r, g, b) < 60) continue;
          const hex = `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
          count.set(hex, (count.get(hex) ?? 0) + 1);
        }
      }
      return {
        text: document.body?.innerText ?? '',
        links: Array.from(document.querySelectorAll('a[href]')).map((a) => (a as HTMLAnchorElement).href),
        colours: [...count].filter(([hex]) => !['#25D366', '#1EBE5D', '#128C7E'].includes(hex)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([hex]) => hex),
      };
    });
    return { url: page.url(), html: (await page.content()).slice(0, 2_000_000), ...seen };
  } finally {
    await browser.close().catch(() => {});
  }
}

/** The page as a visitor sees it, or null when no browser could open it. Kept for five minutes, as one analysis asks several times. */
export async function renderPage(input: string) {
  const address = (await publicUrl(input)).href;
  for (const [key, value] of recent) if (Date.now() - value.at > 300_000) recent.delete(key);
  if (!recent.has(address)) {
    recent.set(address, { at: Date.now(), page: load(address).catch((e) => { console.warn('Could not render the page:', (e as Error).message); recent.delete(address); return null; }) });
  }
  return recent.get(address)!.page;
}

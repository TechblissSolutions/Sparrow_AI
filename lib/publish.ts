import { decrypt } from './auth';
import { fail } from './http';
import { publicUrl } from './web';
import { db } from './db';

const GHL = () => process.env.GHL_BASE_URL || 'https://services.leadconnectorhq.com';

async function ghl(client: any, method: string, path: string, body?: object) {
  if (!client.ghl_location_id || !client.ghl_token_enc) fail(400, 'Publishing is not set up for this workspace yet');
  const res = await fetch(`${GHL()}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${decrypt(client.ghl_token_enc)}`,
      version: process.env.GHL_API_VERSION || '2021-07-28',
      accept: 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) fail(502, `Publishing service error ${res.status}: ${[data.message].flat().join('; ') || 'unknown'}`);
  return data;
}

/** Images are fetched by the publishing service, so the app address must be public https. A clear message beats its generic 422. */
export function publicAppUrl() {
  const base = (process.env.APP_URL || '').replace(/\/$/, '');
  if (!base) fail(500, 'APP_URL is not set');
  if (!process.env.GHL_BASE_URL) { // tests point GHL at a local stand-in, so only the real service is checked
    let u: URL | null = null; try { u = new URL(base); } catch { /* handled below */ }
    const local = !u || u.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/.test(u.hostname) || !u.hostname.includes('.');
    if (local) fail(400, `Publishing cannot fetch the image from ${base}. Set APP_URL to a public https address (run "ngrok http 3000" or "cloudflared tunnel --url http://localhost:3000" and use its https link, or deploy the app), restart, then schedule again.`);
  }
  return base;
}

export async function listAccounts(client: any) {
  const data = await ghl(client, 'GET', `/social-media-posting/${client.ghl_location_id}/accounts`);
  return (data.results?.accounts ?? data.accounts ?? [])
    .filter((a: any) => !a.deleted && !a.isExpired)
    .map((a: any) => ({ external_id: String(a.id), platform: String(a.platform), name: String(a.name ?? ''), account_type: String(a.type ?? '') }));
}

export async function schedulePost(client: any, post: any, account: any, version: any, mediaUrl: string | null, mime: string) {
  if (!client.ghl_user_id) fail(400, 'Add the publishing user ID in workspace settings');
  const c = version.content;
  const summary = [c.body, c.cta && !c.body.includes(c.cta) ? c.cta : '', (c.hashtags ?? []).map((h: string) => (h.startsWith('#') ? h : `#${h}`)).join(' ')]
    .filter(Boolean).join('\n\n');
  const data = await ghl(client, 'POST', `/social-media-posting/${client.ghl_location_id}/posts`, {
    type: 'post',
    accountIds: [account.external_id],
    userId: client.ghl_user_id,
    summary,
    media: mediaUrl ? [{ url: mediaUrl, type: mime }] : [],
    status: 'scheduled',
    scheduleDate: new Date(post.scheduled_at).toISOString(),
  });
  const p = data.results?.post ?? data.post ?? {};
  return { id: String(p._id ?? p.id ?? ''), url: String(p.previewLink ?? '') };
}

/** Optional marker on a dedicated calendar. Use a content-only calendar: a block slot also blocks booking. */
export async function markCalendar(client: any, post: any) {
  const start = new Date(post.scheduled_at);
  const data = await ghl(client, 'POST', '/calendars/events/block-slots', {
    calendarId: client.ghl_calendar_id,
    locationId: client.ghl_location_id,
    title: `${post.channel.toUpperCase()}: ${post.topic}`.slice(0, 120),
    startTime: start.toISOString(),
    endTime: new Date(start.getTime() + 15 * 60000).toISOString(),
  });
  return String(data.id ?? '');
}

// ---- WordPress (blogs) ----
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s: string) => esc(s)
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

/** Small Markdown to HTML for the article shapes we ask for. Every line advances, so it cannot loop. */
export function toHtml(md: string) {
  const out: string[] = [];
  let list: string[] = [], rows: string[][] = [];
  const flush = () => {
    if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join('')}</ul>`);
    if (rows.length) out.push(`<table>${rows.map((r, i) => `<tr>${r.map((c) => `<t${i ? 'd' : 'h'}>${inline(c)}</t${i ? 'd' : 'h'}>`).join('')}</tr>`).join('')}</table>`);
    list = []; rows = [];
  };
  for (const line of md.split('\n').map((l) => l.trim())) {
    const li = line.match(/^(?:[-*]|\d+\.)\s+(.*)/);
    if (li) { if (rows.length) flush(); list.push(li[1]); continue; }
    if (line.startsWith('|')) {
      if (list.length) flush();
      if (!/^\|[\s:|-]+\|?$/.test(line)) rows.push(line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      continue;
    }
    flush();
    if (!line) continue;
    const h = line.match(/^(#{1,6})\s+(.*)/);
    if (h) { const n = Math.max(2, h[1].length); out.push(`<h${n}>${inline(h[2])}</h${n}>`); }
    else if (line.startsWith('>')) out.push(`<blockquote>${inline(line.replace(/^>\s*/, ''))}</blockquote>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  flush();
  return out.join('\n');
}

export async function scheduleBlog(client: any, post: any, version: any, image: { data: Buffer; mime: string } | null) {
  if (!client.wp_url || !client.wp_user || !client.wp_pass_enc) fail(400, 'Blog publishing is not set up for this workspace yet');
  const base = (await publicUrlOrTest(client.wp_url)).replace(/\/$/, '');
  const auth = `Basic ${Buffer.from(`${client.wp_user}:${decrypt(client.wp_pass_enc)}`).toString('base64')}`;
  const send = async (path: string, init: RequestInit) => {
    const res = await fetch(`${base}/wp-json/wp/v2/${path}`, { ...init, redirect: 'error', signal: AbortSignal.timeout(45000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) fail(502, `Blog site error ${res.status}: ${data.message ?? 'unknown'}`);
    return data;
  };
  let featured: number | undefined;
  if (image) {
    const ext = image.mime.split('/')[1] ?? 'png';
    featured = (await send('media', {
      method: 'POST',
      headers: { authorization: auth, 'content-type': image.mime, 'content-disposition': `attachment; filename="post-${post.id}.${ext}"` },
      body: new Uint8Array(image.data),
    })).id;
  }
  const c = version.content;
  // Tags are looked up (or created) by name. A tag that fails is skipped; it never blocks the post.
  const tags: number[] = [];
  for (const name of (Array.isArray(c.tags) ? c.tags : []).slice(0, 6)) {
    try {
      const found = await send(`tags?search=${encodeURIComponent(String(name))}&per_page=5`, { method: 'GET', headers: { authorization: auth } });
      const hit = Array.isArray(found) ? found.find((t: any) => String(t.name).toLowerCase() === String(name).toLowerCase()) : null;
      const tag = hit ?? await send('tags', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
      if (tag?.id) tags.push(tag.id);
    } catch { /* skip this tag */ }
  }
  const seoTitle = String(c.seo_title || c.title || '');
  const metaDesc = String(c.meta_description ?? '');
  const data = await send('posts', {
    method: 'POST',
    headers: { authorization: auth, 'content-type': 'application/json' },
    body: JSON.stringify({
      title: c.title, content: toHtml(c.body.replace(/^#\s+.*\n/, '').replace(/\{\{IMAGE_\d\}\}/g, '')),
      excerpt: c.excerpt || metaDesc, slug: c.slug ?? undefined, tags: tags.length ? tags : undefined,
      // Read by Yoast and All in One SEO when their REST fields are enabled; WordPress ignores them otherwise.
      meta: { _yoast_wpseo_title: seoTitle, _yoast_wpseo_metadesc: metaDesc, _yoast_wpseo_focuskw: String(post.keywords?.[0] ?? '') },
      aioseo_meta_data: { title: seoTitle, description: metaDesc },
      status: 'future', date_gmt: new Date(post.scheduled_at).toISOString().slice(0, 19), featured_media: featured,
    }),
  });
  return { id: String(data.id ?? ''), url: String(data.link ?? '') };
}
const publicUrlOrTest = async (u: string) => (process.env.ALLOW_LOCAL_WP ? u : (await publicUrl(u)).href);


/** Meta and GoHighLevel probe the image before posting. If it is not served as an image they drop it and post text only, so check first and refuse to schedule a post that would lose its photo. */
export async function checkMediaUrl(url: string) {
  if (process.env.GHL_BASE_URL) return; // tests use a local stand-in
  for (const method of ['HEAD', 'GET']) {
    const res = await fetch(url, { method, signal: AbortSignal.timeout(15000), redirect: 'follow' }).catch(() => null);
    const type = res?.headers.get('content-type') ?? '';
    if (!res?.ok || !type.startsWith('image/')) fail(502, `The image link is not reachable as an image (${method} ${res?.status ?? 'no answer'} ${type || 'no type'}), so the post would go out without its photo. Try again in a minute.`);
    await res!.body?.cancel().catch(() => {});
  }
}

/** GoHighLevel can fail a post after it was accepted (expired token, rejected media). Pull that back so the calendar shows Failed and the post can be rescheduled. */
export async function syncGhlStatus() {
  const out = { checked: 0, failed: 0 };
  const rows = await db()`select p.id, p.external_id, c.ghl_location_id, c.ghl_token_enc from posts p join clients c on c.id = p.client_id
    where p.status = 'scheduled' and p.external_id not in ('', 'queued', 'publishing', 'published') and p.channel <> 'blog'
      and p.scheduled_at < now() - interval '10 minutes' and p.scheduled_at > now() - interval '3 days'
      and c.ghl_location_id <> '' and c.ghl_token_enc <> '' order by p.scheduled_at desc limit 25`;
  for (const r of rows) {
    try {
      const data = await ghl(r, 'GET', `/social-media-posting/${r.ghl_location_id}/posts/${r.external_id}`);
      const post = data.results?.post ?? data.post ?? data.results ?? {};
      out.checked++;
      if (String(post.status ?? '').toLowerCase() === 'failed') {
        const why = String(post.failedReason ?? post.error ?? post.message ?? '').slice(0, 300);
        await db()`update posts set status = 'failed', error = ${`Publishing service could not post this: ${why || 'no reason given'}. Reconnect the account if needed, then schedule again.`} where id = ${r.id} and status = 'scheduled'`;
        out.failed++;
      }
    } catch (e) { console.error('ghl status sync', r.id, e); }
  }
  return out;
}

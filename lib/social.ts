// Direct connections to LinkedIn, Facebook Pages and Instagram. No GoHighLevel involved.
// These networks have no reliable "post later" option for all three, so this app keeps the queue and publishes when due.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { decrypt, encrypt } from './auth';
import { db } from './db';
import { fail, publicMessage } from './http';

const env = (k: string, d = '') => process.env[k] || d;
const LI_AUTH = () => env('LINKEDIN_AUTH_URL', 'https://www.linkedin.com/oauth/v2');
const LI_API = () => env('LINKEDIN_API_URL', 'https://api.linkedin.com');
const LI_VERSION = () => env('LINKEDIN_VERSION', '202609');
const META_VERSION = () => env('META_API_VERSION', 'v26.0');
const GRAPH = () => `${env('META_GRAPH_URL', 'https://graph.facebook.com')}/${META_VERSION()}`;
const appUrl = () => env('APP_URL').replace(/\/$/, '') || fail(500, 'APP_URL is not set');

export type Provider = 'linkedin' | 'meta';
export const configured = () => ({
  linkedin: !!(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET),
  meta: !!(process.env.META_APP_ID && process.env.META_APP_SECRET),
});
const redirectUri = (p: Provider) => `${appUrl()}/api/oauth/${p}/callback`;
const sign = (v: string) => createHmac('sha256', process.env.APP_SECRET!).update(`oauth:${v}`).digest('base64url');

/** The state value is signed and tied to the signed-in user, so a link cannot attach accounts elsewhere. */
export function makeState(userId: number, clientId: number) {
  const body = `${userId}.${clientId}.${Date.now() + 10 * 60000}`;
  return `${body}.${sign(body)}`;
}
export function readState(state: string, userId: number) {
  const [u, c, exp, mac = ''] = state.split('.');
  const want = sign(`${u}.${c}.${exp}`);
  if (mac.length !== want.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(want)) || Number(u) !== userId || Number(exp) < Date.now())
    fail(400, 'That connection link has expired. Try again.');
  return Number(c);
}

export function authorizeUrl(p: Provider, state: string) {
  if (!configured()[p]) fail(503, 'This connection is not available yet');
  if (p === 'linkedin') return `${LI_AUTH()}/authorization?${new URLSearchParams({ response_type: 'code', client_id: env('LINKEDIN_CLIENT_ID'), redirect_uri: redirectUri(p), state, scope: 'openid profile w_member_social' })}`;
  return `${env('META_DIALOG_URL', 'https://www.facebook.com')}/${META_VERSION()}/dialog/oauth?${new URLSearchParams({ client_id: env('META_APP_ID'), redirect_uri: redirectUri(p), state, response_type: 'code', scope: 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish' })}`;
}

async function json(res: Response, who: string) {
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) fail(502, `${who} error ${res.status}: ${data?.error?.message ?? data?.error_description ?? data?.message ?? 'unknown'}`);
  return data;
}
const get = async (url: string, who: string, headers: Record<string, string> = {}) => json(await fetch(url, { headers, signal: AbortSignal.timeout(30000) }), who);
const form = async (url: string, who: string, body: Record<string, string>) => json(await fetch(url, { method: 'POST', body: new URLSearchParams(body), signal: AbortSignal.timeout(60000) }), who);

type Found = { external_id: string; platform: string; name: string; type: string; token: string; expires: Date | null };

async function save(clientId: number, a: Found) {
  await db()`insert into accounts (client_id, external_id, platform, name, account_type, owner_type, provider, token_enc, token_expires, active)
    values (${clientId}, ${a.external_id}, ${a.platform}, ${a.name}, ${a.type}, ${a.type === 'profile' ? 'unknown' : 'company'}, 'direct', ${encrypt(a.token)}, ${a.expires}, true)
    on conflict (client_id, external_id) do update set name = excluded.name, provider = 'direct', token_enc = excluded.token_enc, token_expires = excluded.token_expires, active = true`;
}

export async function connect(p: Provider, code: string, clientId: number) {
  if (p === 'linkedin') {
    const t = await form(`${LI_AUTH()}/accessToken`, 'LinkedIn', { grant_type: 'authorization_code', code, redirect_uri: redirectUri(p), client_id: env('LINKEDIN_CLIENT_ID'), client_secret: env('LINKEDIN_CLIENT_SECRET') });
    const me = await get(`${LI_API()}/v2/userinfo`, 'LinkedIn', { authorization: `Bearer ${t.access_token}` });
    await save(clientId, { external_id: `urn:li:person:${me.sub}`, platform: 'linkedin', name: me.name ?? 'LinkedIn profile', type: 'profile', token: t.access_token, expires: new Date(Date.now() + (t.expires_in ?? 5184000) * 1000) });
    return 1;
  }
  const base = { client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET') };
  const short = await get(`${GRAPH()}/oauth/access_token?${new URLSearchParams({ ...base, redirect_uri: redirectUri(p), code })}`, 'Meta');
  const long = await get(`${GRAPH()}/oauth/access_token?${new URLSearchParams({ ...base, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token })}`, 'Meta');
  const pages = await get(`${GRAPH()}/me/accounts?${new URLSearchParams({ fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '50', access_token: long.access_token })}`, 'Meta');
  let n = 0;
  for (const page of pages.data ?? []) {
    await save(clientId, { external_id: String(page.id), platform: 'facebook', name: page.name, type: 'page', token: page.access_token, expires: null });
    n++;
    const ig = page.instagram_business_account;
    if (ig) { await save(clientId, { external_id: String(ig.id), platform: 'instagram', name: ig.username ?? page.name, type: 'business', token: page.access_token, expires: null }); n++; }
  }
  if (!n) fail(400, 'No Facebook Page was shared. Instagram must be a professional account linked to a Page.');
  return n;
}

const caption = (c: any) => [c.body, c.cta && !c.body.includes(c.cta) ? c.cta : '', (c.hashtags ?? []).map((h: string) => (h.startsWith('#') ? h : `#${h}`)).join(' ')].filter(Boolean).join('\n\n');
const liText = (s: string) => s.replace(/[\\|{}@\[\]()<>*_~]/g, '\\$&'); // characters LinkedIn treats as markup

export async function publishNow(account: any, version: any, media: { id: string; mime: string; data: Buffer } | null): Promise<{ id: string; url: string }> {
  const token = decrypt(account.token_enc) || fail(400, 'Reconnect this account');
  const text = caption(version.content);
  if (account.platform === 'linkedin') {
    const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'linkedin-version': LI_VERSION(), 'x-restli-protocol-version': '2.0.0' };
    let image: string | undefined;
    if (media) {
      const init = await json(await fetch(`${LI_API()}/rest/images?action=initializeUpload`, { method: 'POST', headers, body: JSON.stringify({ initializeUploadRequest: { owner: account.external_id } }) }), 'LinkedIn');
      const up = await fetch(init.value.uploadUrl, { method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': media.mime }, body: new Uint8Array(media.data) });
      if (!up.ok) fail(502, `LinkedIn image upload failed (${up.status})`);
      image = init.value.image;
    }
    const res = await fetch(`${LI_API()}/rest/posts`, { method: 'POST', headers, body: JSON.stringify({
      author: account.external_id, commentary: liText(text), visibility: 'PUBLIC', lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false,
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(image ? { content: { media: { id: image } } } : {}),
    }), signal: AbortSignal.timeout(60000) });
    if (!res.ok) await json(res, 'LinkedIn');
    const id = res.headers.get('x-restli-id') ?? '';
    return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : '' };
  }
  // Meta fetches the picture from a public address; Instagram accepts JPEG only.
  const imageUrl = media ? `${appUrl()}/api/media/${media.id}?format=jpg` : '';
  if (account.platform === 'facebook') {
    const r = media
      ? await form(`${GRAPH()}/${account.external_id}/photos`, 'Facebook', { url: imageUrl, caption: text, access_token: token })
      : await form(`${GRAPH()}/${account.external_id}/feed`, 'Facebook', { message: text, access_token: token });
    const id = String(r.post_id ?? r.id);
    return { id, url: `https://www.facebook.com/${id}` };
  }
  if (account.platform === 'instagram') {
    if (!media) fail(400, 'Instagram posts need an image');
    const box = await form(`${GRAPH()}/${account.external_id}/media`, 'Instagram', { image_url: imageUrl, caption: text.slice(0, 2200), access_token: token });
    for (let i = 0; i < 10; i++) {
      const s = await get(`${GRAPH()}/${box.id}?${new URLSearchParams({ fields: 'status_code', access_token: token })}`, 'Instagram');
      if (s.status_code === 'FINISHED') break;
      if (s.status_code === 'ERROR' || i === 9) fail(502, 'Instagram could not process the image');
      await new Promise((r) => setTimeout(r, 2000));
    }
    const r = await form(`${GRAPH()}/${account.external_id}/media_publish`, 'Instagram', { creation_id: box.id, access_token: token });
    return { id: String(r.id), url: '' };
  }
  return fail(400, 'This network is not supported yet');
}

/** Publishes queued posts that are due. Each row is claimed first, so overlapping runs cannot post twice. */
export async function publishDue(budgetMs = 200_000) {
  const stop = Date.now() + budgetMs;
  const done = { published: 0, failed: 0 };
  // A run that died half-way may or may not have posted. Never retry blindly.
  await db()`update posts set status = 'failed', external_id = '', error = 'Publishing was interrupted. Check the network before scheduling again.'
    where external_id = 'publishing' and claimed_at < now() - interval '15 minutes'`;
  while (Date.now() < stop) {
    const [post] = await db()`update posts set external_id = 'publishing', claimed_at = now() where id = (
      select id from posts where status = 'scheduled' and external_id = 'queued' and scheduled_at <= now() order by scheduled_at limit 1 for update skip locked) returning *`;
    if (!post) break;
    try {
      const [account] = await db()`select * from accounts where id = ${post.account_id} and active`;
      if (!account) fail(400, 'This social account is no longer connected');
      const [v] = await db()`select * from versions where id = ${post.selected_version_id}`;
      const [m] = v.media_id ? await db()`select id, mime, data from media where id = ${v.media_id}` : [];
      const r = await publishNow(account, v, (m as any) ?? null);
      await db()`update posts set external_id = ${r.id || 'published'}, external_url = ${r.url}, error = '' where id = ${post.id}`;
      done.published++;
    } catch (e) {
      await db()`update posts set status = 'failed', external_id = '', error = ${publicMessage(e)} where id = ${post.id}`;
      done.failed++;
    }
  }
  return done;
}

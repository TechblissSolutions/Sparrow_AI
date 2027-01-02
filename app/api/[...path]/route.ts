import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { HttpError, fail, known, publicMessage } from '@/lib/http';
import { User, assertAdmin, assertClient, checkPassword, currentUser, encrypt, endSession, hashPassword, startSession } from '@/lib/auth';
import { trendSearch } from '@/lib/ai';
import { findTrending, savedTrending } from '@/lib/trends';
import { PACKS, analyseBusiness, analyseVoice, buildDna, chatReply, checks, guessOwner, makeCreatives, parsePastPosts, tuneDna, writePack, LANGUAGES } from '@/lib/content';
import { BLOG_EVERY, autopilot, createImage, getAccount, incomplete, planClient, versionImage, writePost } from '@/lib/jobs';
import { checkMediaUrl, listAccounts, markCalendar, publicAppUrl, scheduleBlog, schedulePost, syncGhlStatus } from '@/lib/publish';
import { readWebsite } from '@/lib/web';
import { zoned } from '@/lib/time';
import sharp from 'sharp';
import { addCredits, charge, costTable, getPricing, quotas, razorpay, razorpayWebhook, setQuota, usage as monthUsage, KINDS } from '@/lib/billing';
/** A blank or invalid limit means the plan has no allowance for that, so credits apply. */
const limitOf = (v: unknown) => { const n = Math.floor(Number(v)); return v === '' || v === null || v === undefined || !Number.isFinite(n) || n < 0 ? null : Math.min(n, 10000); };
const quotaOf = (b: any) => ({ blogs: limitOf(b.blogs), posts: limitOf(b.posts) });
import { findBrandMarks, storeMark } from '@/lib/brandmarks';
import { fillContacts } from '@/lib/contacts';
import { IMAGE_CHOICES } from '@/lib/models';
import { ensureGuide, isHex } from '@/lib/guide';
import { LOGO_POSITIONS } from '@/lib/overlay';
import { authorizeUrl, configured, connect, makeState, publishDue, readState, type Provider } from '@/lib/social';

export const maxDuration = 300;

type Ctx = { user: User; body: any; ids: number[] };
type Handler = (c: Ctx) => Promise<unknown>;

const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);

async function getClient(user: User, id: number) {
  assertClient(user, id);
  const [c] = await db()`select * from clients where id = ${id}`;
  return c ?? fail(404, 'Not found');
}
/** The agency admin manages everything; a self-serve customer manages their own workspace. */
function assertManage(user: User, client: any) {
  if (user.role !== 'admin' && client.mode !== 'diy') fail(403, 'Admins only');
}
async function getPost(user: User, id: number) {
  const [p] = await db()`select * from posts where id = ${id}`;
  if (!p) fail(404, 'Not found');
  return { post: p, client: await getClient(user, p.client_id) };
}
const editable = (post: any) => { if (['scheduling', 'scheduled'].includes(post.status)) fail(409, 'This post is already scheduled'); };

/** What the browser may see. Tokens never leave the server; client users get no integration IDs. */
function publicClient(c: any, user: User) {
  const base = {
    id: c.id, name: c.name, website: c.website, timezone: c.timezone, profile: c.profile, keywords: c.keywords,
    trends: c.trends, strategy: c.strategy, brand: c.brand, dna: c.dna, connect_url: c.connect_url,
    mode: c.mode, credits: c.credits, sub_status: c.sub_status, plan_id: c.plan_id,
  };
  const own = { wp_url: c.wp_url, wp_user: c.wp_user, has_wp_pass: !!c.wp_pass_enc };
  if (user.role !== 'admin') return c.mode === 'diy' ? { ...base, ...own } : base;
  return {
    ...base, ghl_location_id: c.ghl_location_id, ghl_user_id: c.ghl_user_id, ghl_calendar_id: c.ghl_calendar_id,
    wp_url: c.wp_url, wp_user: c.wp_user, has_ghl_token: !!c.ghl_token_enc, has_wp_pass: !!c.wp_pass_enc,
  };
}

/** Clients may create in the Studio only if the admin switched it on. */
function assertStudio(user: User, client: any) {
  if (user.role !== 'admin' && client.mode !== 'diy' && client.strategy.client_studio !== true) fail(403, 'Studio creation is not enabled for your workspace');
}
// Best-effort cap on what a client login can spend per day. It resets when the server restarts.
const usage = new Map<string, number>();
async function limit(user: User, client: any) {
  if (user.role === 'admin' || client.mode === 'diy') return; // DIY is limited by credits
  const clientId = client.id;
  const key = `${clientId}:${new Date().toISOString().slice(0, 10)}`;
  const used = (usage.get(key) ?? 0) + 1;
  if (used > 40) fail(429, 'Daily limit reached. Try again tomorrow.');
  usage.set(key, used);
}
function futureTime(body: any, tz: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !/^\d{2}:\d{2}$/.test(body.time)) fail(400, 'Choose a date and time');
  const when = zoned(body.date, body.time, tz);
  if (when.getTime() < Date.now()) fail(400, 'Choose a time in the future');
  return when;
}

const routes: [string, RegExp, Handler][] = [
  ['GET', /^me$/, async ({ user }) => user],
  ['POST', /^logout$/, async () => { await endSession(); return { ok: true }; }],

  ['GET', /^clients$/, async ({ user }) => {
    assertAdmin(user);
    return db()`select c.id, c.name, c.website, c.mode, c.credits, c.sub_status, c.brand->>'favicon' as favicon, c.brand->>'logo' as logo,
      count(p.id) filter (where p.status = 'review')::int as in_review,
      count(p.id) filter (where p.status = 'changes')::int as changes,
      count(p.id) filter (where p.status = 'scheduled')::int as scheduled
      from clients c left join posts p on p.client_id = c.id group by c.id order by c.name`;
  }],
  ['POST', /^clients$/, async ({ user, body }) => {
    assertAdmin(user);
    const name = str(body.name, 120) || fail(400, 'Client name is required');
    const [c] = await db()`insert into clients (name, website) values (${name}, ${str(body.website)}) returning id`;
    return c;
  }],

  ['GET', /^clients\/(\d+)$/, async ({ user, ids: [id] }) => {
    const client = await getClient(user, id);
    const [accounts, posts, versions, packs, logins, creatives, chats] = await Promise.all([
      db()`select id, platform, name, account_type, owner_type, owner_title, voice, active, case when provider = 'direct' then 'direct' else 'managed' end as provider, token_expires, jsonb_array_length(past_posts) as past_count from accounts where client_id = ${id} order by platform, name`,
      db()`select * from posts where client_id = ${id} order by scheduled_at`,
      db()`select v.* from versions v join posts p on p.id = v.post_id where p.client_id = ${id} order by v.id`,
      db()`select * from packs where client_id = ${id} order by id desc`,
      user.role === 'admin' ? db()`select email from users where client_id = ${id}` : Promise.resolve([]),
      db()`select * from creatives where client_id = ${id} order by id desc limit 60`,
      db()`select * from (select * from chats where client_id = ${id} order by id desc limit 40) c order by id`,
    ]);
    const pricing = client.mode === 'diy' ? await getPricing() : null;
    return { client: publicClient(client, user), accounts, posts, versions, packs, logins, creatives, chats, networks: configured(), costs: pricing ? costTable(pricing) : null };
  }],

  ['PATCH', /^clients\/(\d+)$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertManage(user, c);
    if (user.role !== 'admin') {
      for (const k of ['ghl_location_id', 'ghl_token', 'ghl_user_id', 'ghl_calendar_id', 'connect_url']) delete body[k];
      if (body.strategy) body.strategy = { ...body.strategy, autopilot: false, client_studio: false };
    }
    const set: Record<string, any> = {};
    for (const k of ['name', 'website', 'timezone', 'ghl_location_id', 'ghl_user_id', 'ghl_calendar_id', 'connect_url', 'wp_url', 'wp_user'])
      if (k in body) set[k] = str(body[k]);
    if (set.timezone) { try { new Intl.DateTimeFormat('en', { timeZone: set.timezone }); } catch { fail(400, 'Unknown timezone'); } }
    for (const k of ['connect_url', 'wp_url']) if (set[k] && !/^https?:\/\//i.test(set[k])) fail(400, 'Links must start with http:// or https://');
    if (str(body.ghl_token)) set.ghl_token_enc = encrypt(str(body.ghl_token, 2000));
    if (str(body.wp_pass)) set.wp_pass_enc = encrypt(str(body.wp_pass));
    for (const k of ['profile', 'strategy', 'brand', 'keywords', 'dna']) if (k in body) set[k] = db().json(k === 'brand' ? { ...c.brand, colours: (body.brand?.colours ?? []).map((x: unknown) => str(x, 20)),
      // Colours the admin actually changed take priority over those read from the logo.
      colours_manual: !!body.brand?.colours?.length && (c.brand.colours_manual || String(body.brand.colours) !== String(c.brand.colours ?? [])) } : body[k]);
    if (Object.keys(set).length) await db()`update clients set ${db()(set)} where id = ${c.id}`;
    return { ok: true };
  }],

  // Removes the workspace with its posts, pictures, chats and logins. The name is sent back so that a slip cannot do it.
  ['DELETE', /^clients\/(\d+)$/, async ({ user, body, ids: [id] }) => {
    assertAdmin(user);
    const c = await getClient(user, id);
    if (str(body.confirm, 120).toLowerCase() !== c.name.trim().toLowerCase()) fail(400, 'Type the name exactly to delete it');
    const [busy] = await db()`select 1 from posts where client_id = ${id} and status = 'scheduling'`;
    if (busy) fail(409, 'A post is being scheduled right now. Try again in a minute.');
    // A deleted subscriber must not keep being charged, so a failed cancel stops the delete.
    if (c.sub_id && ['active', 'pending'].includes(c.sub_status)) await razorpay(`/subscriptions/${encodeURIComponent(c.sub_id)}/cancel`, { cancel_at_cycle_end: 0 });
    await db()`delete from clients where id = ${id}`;
    return { ok: true };
  }],

  ['POST', /^clients\/(\d+)\/logins$/, async ({ user, body, ids: [id] }) => {
    assertAdmin(user);
    await getClient(user, id);
    const email = str(body.email).toLowerCase();
    const password = String(body.password ?? '');
    if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'Enter a valid email');
    if (password.length < 10) fail(400, 'Password must be at least 10 characters');
    const rows = await db()`insert into users (email, password_hash, role, client_id) values (${email}, ${hashPassword(password)}, 'client', ${id})
      on conflict (email) do update set password_hash = excluded.password_hash, failed_logins = 0, locked_until = null
      where users.client_id = ${id} returning id`;
    if (!rows.length) fail(409, 'That email already belongs to another account');
    return { ok: true };
  }],

  ['POST', /^clients\/(\d+)\/analyse$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertManage(user, c);
    // An earlier failed reading must not be fed back in as the business's own description.
    const summary = str(body.summary, 4000).replace(/\[placeholder\]/gi, '').trim();
    const site = c.website ? await readWebsite(c.website).catch((e) => { if (!summary) throw e; return null; }) : null;
    if (!site && !summary) fail(400, 'Add a website or a business summary first');
    return charge(c, 'analyse', 'Business analysis', async () => {
    const out = await analyseBusiness(c.website, site?.text ?? '', summary);
    if (!out.profile?.summary || /\[placeholder\]/i.test(out.profile.summary) || !Array.isArray(out.keywords)) incomplete();
    const trends = await trendSearch(`${out.profile.market} latest news`);
    await db()`update clients set profile = ${db().json(out.profile as any)}, keywords = ${db().json(out.keywords as any)},
      trends = ${db().json(trends)}, brand = ${db().json({ ...c.brand, colours: c.brand.colours?.length ? c.brand.colours : site?.colours ?? [], ...(site ? await findBrandMarks(id, site.url, c.name) : {}) })} where id = ${id}`;
    const fresh = await getClient(user, id);
    const dna = await buildDna(fresh, site?.text ?? '');
    if (!dna.voice) incomplete();
    await db()`update clients set dna = ${db().json(dna as any)} where id = ${id}`;
    return { ok: true, trends: trends.length };
    });
  }],

  ['POST', /^clients\/(\d+)\/sync-accounts$/, async ({ user, ids: [id] }) => {
    const c = await getClient(user, id);
    if (c.mode === 'diy') fail(400, 'Use the Connect buttons');
    const found = await listAccounts(c);
    await db()`update accounts set active = false where client_id = ${id} and provider = 'ghl'`;
    for (const a of found) {
      const owner = guessOwner(a.account_type, '');
      await db()`insert into accounts (client_id, external_id, platform, name, account_type, owner_type)
        values (${id}, ${a.external_id}, ${a.platform}, ${a.name}, ${a.account_type}, ${owner})
        on conflict (client_id, external_id) do update set name = excluded.name, platform = excluded.platform, account_type = excluded.account_type, active = true`;
    }
    return { count: found.length };
  }],

  ['POST', /^accounts\/(\d+)$/, async ({ user, body, ids: [id] }) => {
    const a = (await getAccount(id)) ?? fail(404, 'Not found');
    const owning = await getClient(user, a.client_id);
    const title = str(body.owner_title, 150);
    const owner = ['company', 'cxo', 'employee'].includes(body.owner_type) ? body.owner_type : guessOwner(a.account_type, title);
    const posts: string[] = str(body.past_posts, 200000) ? parsePastPosts(str(body.past_posts, 200000)) : a.past_posts;
    if (str(body.past_posts) && !posts.length) fail(400, 'No posts found. Separate posts with a line containing ---');
    const study = str(body.past_posts, 200000) || !a.voice?.summary ? posts.length : 0;
    const base = study ? await charge(owning, 'text', 'Writing style study', () => analyseVoice(posts, owner, title)) : (a.voice ?? {});
    const voice = { ...base, persona: { industry: str(body.owner_industry, 120) } };
    await db()`update accounts set owner_type = ${owner}, owner_title = ${title}, past_posts = ${db().json(posts)}, voice = ${db().json(voice as any)} where id = ${id}`;
    return { owner_type: owner, posts: posts.length };
  }],

  ['POST', /^clients\/(\d+)\/plan$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertManage(user, c);
    if (!c.profile.summary) fail(400, 'Analyse the business first');
    const start = /^\d{4}-\d{2}-\d{2}$/.test(body.start) ? body.start : fail(400, 'Choose a start date');
    const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time) ? body.time : '10:00';
    const days: number[] = (body.days ?? []).map(Number).filter((d: number) => d >= 0 && d <= 6); // 0 = Monday
    if (!days.length) fail(400, 'Choose at least one day');
    const blogEvery = (BLOG_EVERY as readonly string[]).includes(body.blog_every) ? body.blog_every : body.blog ? 'weekly' : 'none';
    if (body.remember) await db()`update clients set strategy = strategy || ${db().json({ blog_every: blogEvery })} where id = ${c.id}`;
    return { created: await charge(c, 'text', 'Content plan', () => planClient(c, { start, time, days, accountIds: (body.account_ids ?? []).map(Number), blogEvery, weekNo: Number.isInteger(body.week_no) ? body.week_no : 0 })) };
  }],

  ['POST', /^posts\/(\d+)\/write$/, async ({ user, body, ids: [id] }) => {
    const { post, client } = await getPost(user, id);
    assertManage(user, client);
    editable(post);
    return { versions: await charge(client, post.channel === 'blog' ? 'blog' : 'text', `${post.channel === 'blog' ? 'Blog' : 'Writing'}: ${post.topic}`, () => writePost(client, post, str(body.note, 1000) || post.client_note)) };
  }],

  ['POST', /^versions\/(\d+)\/image$/, async ({ user, body, ids: [id] }) => {
    const [v] = await db()`select * from versions where id = ${id}`;
    if (!v) fail(404, 'Not found');
    const { post, client } = await getPost(user, v.post_id);
    assertManage(user, client);
    editable(post);
    const brief = str(body.prompt, 2000) || v.content.image_prompt;
    const mediaId = await charge(client, 'image', 'Post image', () => versionImage(client, post, v, brief));
    // A changed visual needs a fresh approval.
    if (post.selected_version_id === id) await db()`update posts set status = 'review', selected_version_id = null where id = ${post.id}`;
    return { media_id: mediaId };
  }],

  ['PATCH', /^versions\/(\d+)$/, async ({ user, body, ids: [id] }) => {
    const [v] = await db()`select * from versions where id = ${id}`;
    if (!v) fail(404, 'Not found');
    const { post } = await getPost(user, v.post_id);
    editable(post);
    const content = { ...v.content, body: str(body.body, 60000) || fail(400, 'The text cannot be empty'), title: str(body.title, 200) || v.content.title };
    const kept = (v.flags as string[]).filter((f) => !/^(Too long|Has a \[|Contains a figure|Primary keyword)/.test(f));
    await db()`update versions set content = ${db().json(content)}, flags = ${db().json([...kept, ...checks(post.channel, content, post.keywords[0])])} where id = ${id}`;
    if (post.selected_version_id === id) await db()`update posts set status = 'review', selected_version_id = null where id = ${post.id}`;
    return { ok: true };
  }],

  ['POST', /^posts\/(\d+)\/approve$/, async ({ user, body, ids: [id] }) => {
    const { post } = await getPost(user, id);
    editable(post);
    const [v] = await db()`select id from versions where id = ${Number(body.version_id) || 0} and post_id = ${id}`;
    if (!v) fail(400, 'Choose a version first');
    await db()`update posts set status = 'approved', selected_version_id = ${v.id}, client_note = '', error = '' where id = ${id}`;
    return { ok: true };
  }],
  ['POST', /^posts\/(\d+)\/changes$/, async ({ user, body, ids: [id] }) => {
    const { post } = await getPost(user, id);
    editable(post);
    const note = str(body.note, 1000) || fail(400, 'Describe the change you want');
    await db()`update posts set status = 'changes', selected_version_id = null, client_note = ${note} where id = ${id}`;
    return { ok: true };
  }],
  ['PATCH', /^posts\/(\d+)$/, async ({ user, body, ids: [id] }) => {
    const { post, client } = await getPost(user, id);
    assertManage(user, client);
    editable(post);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !/^\d{2}:\d{2}$/.test(body.time)) fail(400, 'Choose a date and time');
    await db()`update posts set scheduled_at = ${zoned(body.date, body.time, client.timezone)} where id = ${id}`;
    return { ok: true };
  }],
  // Clears the calendar: one day, one week or all of it. Scheduled and published posts are never removed.
  ['POST', /^clients\/(\d+)\/calendar-reset$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertManage(user, c);
    const scope = ['day', 'week', 'all'].includes(body.scope) ? body.scope : fail(400, 'Choose what to clear');
    if (scope !== 'all' && !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) fail(400, 'Choose a date');
    const from = scope === 'all' ? '0001-01-01' : String(body.date);
    const days = scope === 'all' ? 3_700_000 : scope === 'week' ? 7 : 1;
    const gone = await db()`delete from posts where client_id = ${id} and status not in ('scheduling','scheduled')
      and (scheduled_at at time zone ${c.timezone})::date >= ${from}::date and (scheduled_at at time zone ${c.timezone})::date < ${from}::date + ${days}::int returning id`;
    return { removed: gone.length, warning: `${gone.length} post(s) removed. Scheduled and published posts were kept.` };
  }],

  ['DELETE', /^posts\/(\d+)$/, async ({ user, ids: [id] }) => {
    const { post, client } = await getPost(user, id);
    assertManage(user, client);
    editable(post);
    await db()`delete from posts where id = ${id}`;
    return { ok: true };
  }],

  ['POST', /^posts\/(\d+)\/schedule$/, async ({ user, ids: [id] }) => {
    const { client } = await getPost(user, id);
    if (client.mode === 'diy' && client.sub_status !== 'active') fail(402, 'Publishing needs an active subscription');
    // Claim the row first so a double click cannot publish twice.
    const [post] = await db()`update posts set status = 'scheduling' where id = ${id} and status in ('approved','failed') and selected_version_id is not null returning *`;
    if (!post) fail(409, 'Approve a version before scheduling');
    let result: { id: string; url: string };
    let direct = false;
    try {
      if (new Date(post.scheduled_at).getTime() < Date.now() + 2 * 60000) fail(400, 'The scheduled time has passed. Pick a new time.');
      const [v] = await db()`select * from versions where id = ${post.selected_version_id}`;
      const [m] = v.media_id ? await db()`select id, mime, data from media where id = ${v.media_id}` : [];
      if (post.channel === 'blog') result = await scheduleBlog(client, post, v, m ? { data: m.data, mime: m.mime } : null);
      else {
        const account = await getAccount(post.account_id);
        if (!account?.active) fail(400, 'This social account is no longer connected');
        if (post.channel === 'instagram' && !m) fail(400, 'Instagram posts need an image');
        direct = account!.provider === 'direct';
        if (direct && account!.token_expires && new Date(account!.token_expires) < new Date(post.scheduled_at)) fail(400, 'This connection expires before the post time. Reconnect the account.');
        const appUrl = m && !direct ? publicAppUrl() : (process.env.APP_URL || '').replace(/\/$/, '');
        // Direct accounts are queued here and published by /api/publish-due.
        const mediaUrl = m ? `${appUrl}/api/media/${m.id}.jpg` : null;
        if (mediaUrl && !direct) await checkMediaUrl(mediaUrl);
        result = direct ? { id: 'queued', url: '' } : await schedulePost(client, post, account, v, mediaUrl, m ? 'image/jpeg' : '');
      }
    } catch (e) {
      await db()`update posts set status = 'failed', error = ${publicMessage(e)} where id = ${id}`;
      throw e;
    }
    let eventId = '', warning = '';
    if (client.ghl_calendar_id && !direct) {
      try { eventId = await markCalendar(client, post); }
      catch (e) { console.error(e); warning = 'Scheduled, but it could not be added to the calendar.'; }
    }
    await db()`update posts set status = 'scheduled', external_id = ${result.id}, external_url = ${result.url}, calendar_event_id = ${eventId}, error = ${warning} where id = ${id}`;
    return { ok: true, warning };
  }],

  ['POST', /^clients\/(\d+)\/packs$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertManage(user, c);
    if (!c.profile.summary) fail(400, 'Analyse the business first');
    const kind = Object.hasOwn(PACKS, body.kind) ? body.kind : fail(400, 'Choose a pack type');
    await charge(c, 'blog', 'Campaign pack', async () => {
    const out = await writePack(c, kind, str(body.note, 1000));
    if (!out.markdown) incomplete();
    await db()`insert into packs (client_id, kind, body) values (${id}, ${kind}, ${out.markdown})`;
    });
    return { ok: true };
  }],
  ['POST', /^clients\/(\d+)\/dna$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    const feedback = str(body.feedback, 600) || fail(400, 'Say what should change');
    if (!c.dna.voice) fail(400, 'Brand DNA is not ready yet');
    await limit(user, c);
    const dna = await charge(c, 'text', 'Brand DNA update', async () => { const d = await tuneDna(c.dna, feedback); if (!d.voice) incomplete(); return d; });
    await db()`update clients set dna = ${db().json(dna as any)} where id = ${id}`;
    return { ok: true };
  }],

  ['POST', /^clients\/(\d+)\/creatives$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertStudio(user, c);
    if (!c.profile.summary) fail(400, 'Analyse the business first');
    const festival = body.kind === 'festival';
    const channel = ['linkedin', 'instagram', 'facebook', 'whatsapp', 'reel'].includes(body.kind) ? body.kind : ''; // stored as social, labelled by channel
    const kind = festival || channel ? 'social' : ['ad', 'social', 'email'].includes(body.kind) ? body.kind : fail(400, 'Choose what to create');
    if (festival && !str(body.brief, 1000)) fail(400, 'Write the festival or occasion name in the brief');
    const language = LANGUAGES.includes(body.language) ? body.language : 'English';
    await limit(user, c);
    const items = await charge(c, 'text', 'Studio designs', async () => { const x = await makeCreatives(c, channel === 'whatsapp' || channel === 'reel' ? channel : kind, str(body.brief, 1000), language, festival, channel, str(body.look, 20)); if (!x.length) incomplete(); return x; });
    const made: number[] = [];
    for (const item of items) {
      const [row] = await db()`insert into creatives (client_id, kind, content) values (${id}, ${kind}, ${db().json(item as any)}) returning id`;
      made.push(row.id);
    }
    return { ids: made };
  }],
  ['POST', /^clients\/(\d+)\/trending$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertStudio(user, c);
    if (!c.profile.summary) fail(400, 'Analyse the business first');
    const saved = await savedTrending(id);
    if (body.peek || (saved && !body.refresh)) return { trending: saved };
    await limit(user, c);
    return { trending: await charge(c, 'text', 'Post ideas', async () => { const t = await findTrending(c); if (!t.ideas.length) incomplete(); return t; }) };
  }],
  ['POST', /^creatives\/(\d+)\/image$/, async ({ user, body, ids: [id] }) => {
    const [row] = await db()`select * from creatives where id = ${id}`;
    if (!row) fail(404, 'Not found');
    const c = await getClient(user, row.client_id);
    assertStudio(user, c);
    const aspect = ['1:1', '4:5', '9:16', '16:9'].includes(body.aspect) ? body.aspect : '1:1';
    let reference: { mime: string; data: string } | undefined;
    if (body.reference) {
      const m = String(body.reference).match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!m || m[2].length > 4_000_000) fail(400, 'Use a PNG, JPG or WebP photo under 3 MB');
      reference = { mime: m![1], data: m![2] };
    }
    await limit(user, c);
    // Remembered per workspace, so calendar and autopilot images follow the same choices.
    const choice: Record<string, string> = {};
    if (LOGO_POSITIONS.includes(body.logo_position)) choice.logo_position = body.logo_position;
    if (['minimal', 'detailed'].includes(body.text_level)) choice.text_level = body.text_level;
    if (['app', 'model'].includes(body.text_mode)) choice.text_mode = body.text_mode;
    // Only the admin picks the model: some cost more than the credit price covers.
    if (user.role === 'admin' && ['', ...IMAGE_CHOICES].includes(body.model)) choice.image_model = body.model;
    if (Object.keys(choice).length) {
      await db()`update clients set brand = brand || ${db().json(choice)} where id = ${c.id}`;
      c.brand = { ...c.brand, ...choice };
    }
    const report = { issues: [] as string[] };
    // The three options have neighbouring ids, so each gets its own idea; a redraw moves on by three.
    const tries = Number(row.content.tries) || 0, variant = Number(row.id) + 3 * tries;
    const mediaId = await charge(c, 'image', 'Studio image', () => createImage(c, row.content.image_prompt, aspect, reference, row.kind === 'email' ? {} : { ...row.content, variant }, report));
    await db()`update creatives set media_id = ${mediaId}, content = ${db().json({ ...row.content, aspect, issues: report.issues, tries: tries + 1 })} where id = ${id}`;
    return { media_id: mediaId };
  }],
  ['DELETE', /^creatives\/(\d+)$/, async ({ user, ids: [id] }) => {
    const [row] = await db()`select * from creatives where id = ${id}`;
    if (!row) fail(404, 'Not found');
    assertStudio(user, await getClient(user, row.client_id));
    await db()`delete from creatives where id = ${id}`;
    return { ok: true };
  }],
  // Sends a Studio design into the calendar, where it still needs approval.
  ['POST', /^creatives\/(\d+)\/calendar$/, async ({ user, body, ids: [id] }) => {
    const [row] = await db()`select * from creatives where id = ${id}`;
    if (!row) fail(404, 'Not found');
    const c = await getClient(user, row.client_id);
    assertStudio(user, c);
    if (row.kind === 'email') fail(400, 'Emails are copied into your email tool, not scheduled here');
    const [account] = await db()`select * from accounts where id = ${Number(body.account_id) || 0} and client_id = ${c.id} and active`;
    if (!account) fail(400, 'Choose a connected account');
    const when = futureTime(body, c.timezone);
    const x = row.content;
    const content = { label: x.label, headline: x.headline, subline: x.subline, support: x.support, points: x.points, festival: x.festival, language: x.language, body: x.primary_text, cta: x.cta, hashtags: x.hashtags ?? [], image_prompt: x.image_prompt };
    await db().begin(async (tx) => {
      const [p] = await tx`insert into posts (client_id, account_id, channel, scheduled_at, topic, status)
        values (${c.id}, ${account.id}, ${account.platform}, ${when}, ${str(x.headline || x.label, 200)}, 'review') returning id`;
      await tx`insert into versions (post_id, label, content, flags, media_id) values (${p.id}, ${str(x.label, 60) || 'Studio'}, ${tx.json(content)}, ${tx.json(checks(account.platform, content as any))}, ${row.media_id})`;
    });
    return { ok: true };
  }],

  ['POST', /^clients\/(\d+)\/chat$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    const message = str(body.message, 1500) || fail(400, 'Type a message');
    await limit(user, c);
    const history = await db()`select * from (select id, role, body from chats where client_id = ${id} order by id desc limit 10) h order by id`;
    const posts = await db()`select channel, topic, status, scheduled_at from posts where client_id = ${id} order by scheduled_at desc limit 20`;
    const out = await charge(c, 'text', 'Chat', async () => { const x = await chatReply(c, [...history.map((h) => ({ role: h.role, body: h.body })), { role: 'user', body: message }], posts); if (!x.reply) incomplete(); return x; });
    await db()`insert into chats (client_id, role, body) values (${id}, 'user', ${message})`;
    await db()`insert into chats (client_id, role, body, ideas) values (${id}, 'assistant', ${out.reply}, ${db().json((out.ideas ?? []).slice(0, 3))})`;
    return { ok: true };
  }],
  ['POST', /^clients\/(\d+)\/ideas$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertManage(user, c);
    const topic = str(body.topic, 200) || fail(400, 'The idea needs a topic');
    const channel = str(body.channel, 30).toLowerCase();
    const [account] = await db()`select * from accounts where client_id = ${id} and active and platform = ${channel} limit 1`;
    if (channel !== 'blog' && !account) fail(400, `Connect a ${channel} account first`);
    await db()`insert into posts (client_id, account_id, channel, scheduled_at, topic, angle, keywords)
      values (${id}, ${account?.id ?? null}, ${channel}, ${futureTime(body, c.timezone)}, ${topic}, ${str(body.angle, 600)}, ${db().json(c.keywords[0] ? [c.keywords[0].keyword] : [])})`;
    return { ok: true };
  }],

  // Replace the detected logo or favicon with the client's own file.
  ['POST', /^clients\/(\d+)\/marks$/, async ({ user, body, ids: [id] }) => {
    const c = await getClient(user, id);
    assertManage(user, c);
    if (body.kind === 'detect') {
      if (!c.website) fail(400, 'Add the website in Settings first');
      await limit(user, c);
      const marks = await findBrandMarks(id, c.website, c.name);
      if (!marks.logo && !marks.favicon) fail(422, 'No logo or favicon could be read from the website. Upload them below.');
      await db()`update clients set brand = ${db().json({ ...c.brand, ...marks })} where id = ${id}`;
      return { warning: !marks.logo ? 'Favicon found. No logo could be identified, so please upload it.' : !marks.favicon ? 'Logo found. No favicon was found.' : 'Logo and favicon found. Please check them.' };
    }
    if (body.kind === 'guide') {
      await limit(user, c);
      const g = await ensureGuide(c, !!body.rebuild);
      const patch: any = { ...(c.brand.guide ?? g), palette: c.brand.guide?.palette };
      if (body.reset) { patch.manual = false; delete patch.palette; }
      if (body.palette) {
        const p = body.palette, keys = ['primary', 'secondary', 'accent', 'dark', 'light'];
        if (!keys.every((k) => isHex(p[k]))) fail(400, 'Enter all five colours as hex codes like #7C1FA0');
        patch.palette = Object.fromEntries(keys.map((k) => [k, String(p[k]).toUpperCase()]));
        patch.manual = true;
      }
      if (typeof body.tagline === 'string') { patch.tagline = str(body.tagline, 80); if (patch.manual !== false) patch.manual = patch.manual || !!patch.tagline; }
      if (['auto', 'full', 'mark'].includes(body.logo_use)) patch.logo_use = body.logo_use;
      await db()`update clients set brand = brand || ${db().json({ guide: patch })} where id = ${id}`;
      return { ok: true };
    }
    if (body.kind === 'fetch-contact') {
      if (!c.website) fail(400, 'Add the website first');
      await limit(user, c);
      const found = await fillContacts(c, true);
      if (!found) fail(422, 'The website could not be opened');
      return { warning: !found!.phone && !found!.email ? 'No phone or email was found on the website. Please type them in.' : `Found: ${[found!.phone, found!.email].filter(Boolean).join(', ')}. Please check it.` };
    }
    if (body.kind === 'contact') {
      const contact = { address: str(body.address, 70), phone: str(body.phone, 25), email: str(body.email, 50), cta: str(body.cta, 48) };
      // Typed details are final: the website is not read over them again.
      await db()`update clients set brand = brand || ${db().json({ contact, contact_checked: true })} where id = ${id}`;
      return { ok: true };
    }
    // The person who signs the text-led LinkedIn posts.
    if (body.kind === 'author') {
      const author: Record<string, string> = { name: str(body.name, 40), title: str(body.title, 60) };
      let photo: string | undefined = c.brand.author?.photo;
      if (body.remove_photo) photo = undefined;
      if (body.file) {
        const f = String(body.file).match(/^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
        if (!f || f[1].length > 4_000_000) fail(400, 'Use a PNG, JPG or WebP photo under 3 MB');
        const jpg = await sharp(Buffer.from(f![1], 'base64'), { limitInputPixels: 25_000_000 }).rotate().resize(600, 600, { fit: 'cover', position: 'attention' }).jpeg({ quality: 90 }).toBuffer()
          .catch(() => fail(400, 'That image could not be read'));
        const [m] = await db()`insert into media (client_id, mime, data) values (${id}, 'image/jpeg', ${jpg}) returning id`;
        photo = m.id;
      }
      if (photo) author.photo = photo;
      await db()`update clients set brand = brand || ${db().json({ author })} where id = ${id}`;
      return { ok: true };
    }
    if (body.kind === 'frame') {
      const services = String(body.services ?? '').split(',').map((s) => s.trim().slice(0, 26)).filter(Boolean).slice(0, 5);
      await db()`update clients set brand = brand || ${db().json({ services, about: str(body.about, 90) })} where id = ${id}`;
      return { ok: true };
    }
    // The brand's own partner and product logos, shown in the two bottom corners of the footer exactly as uploaded.
    if (body.kind === 'corner') {
      const side: 'left' | 'right' = ['left', 'right'].includes(body.side) ? body.side : fail(400, 'Choose the left or right corner');
      const corners = { left: [] as string[], right: [] as string[], ...c.brand.corners };
      if (body.remove) corners[side] = [];
      else {
        const f = String(body.file ?? '').match(/^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/);
        if (!f || f[1].length > 2_800_000) fail(400, 'Upload an image under 2 MB');
        if (corners[side].length >= 4) fail(400, 'A corner holds up to 4 logos. Clear it to start again.');
        corners[side] = [...corners[side], (await storeMark(id, Buffer.from(f![1], 'base64'))) ?? fail(400, 'That image could not be read')];
      }
      await db()`update clients set brand = brand || ${db().json({ corners })} where id = ${id}`;
      return { ok: true };
    }
    if (body.kind === 'style') {
      if (body.remove) { await db()`update clients set brand = brand - 'style_ref' where id = ${id}`; return { ok: true }; }
      const s = String(body.file ?? '').match(/^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!s || s[1].length > 4_000_000) fail(400, 'Use a PNG, JPG or WebP image under 3 MB');
      const jpg = await sharp(Buffer.from(s![1], 'base64'), { limitInputPixels: 25_000_000 }).resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer()
        .catch(() => fail(400, 'That image could not be read'));
      const [m] = await db()`insert into media (client_id, mime, data) values (${id}, 'image/jpeg', ${jpg}) returning id`;
      await db()`update clients set brand = brand || ${db().json({ style_ref: m.id })} where id = ${id}`;
      return { ok: true };
    }
    if (body.kind === 'logo_light' && body.remove) { await db()`update clients set brand = brand - 'logo_light' where id = ${id}`; return { ok: true }; }
    const kind = ['logo', 'favicon', 'logo_light'].includes(body.kind) ? body.kind : fail(400, 'Choose logo or favicon');
    const m = String(body.file ?? '').match(/^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/);
    if (!m || m[1].length > 2_800_000) fail(400, 'Upload an image under 2 MB');
    const media = (await storeMark(id, Buffer.from(m![1], 'base64'))) ?? fail(400, 'That image could not be read');
    await db()`update clients set brand = ${db().json({ ...c.brand, [kind]: media })} where id = ${id}`;
    return { ok: true };
  }],
  ['DELETE', /^accounts\/(\d+)$/, async ({ user, ids: [id] }) => {
    const a = (await getAccount(id)) ?? fail(404, 'Not found');
    await getClient(user, a.client_id);
    await db()`update accounts set active = false, token_enc = '' where id = ${id} and provider = 'direct'`;
    return { ok: true };
  }],

  // ---- Plans, pricing and credits ----
  ['GET', /^billing$/, async ({ user }) => {
    const pricing = await getPricing();
    const rows = await db()`select id, name, price_inr, credits, active from plans where active order by price_inr`;
    const allowance = await quotas();
    const plans = rows.map((p) => ({ ...p, quota: allowance[String(p.id)] ?? null }));
    if (user.role === 'admin') return { pricing, plans, costs: pricing ? costTable(pricing) : null, payments: !!process.env.RAZORPAY_KEY_ID };
    const ledger = await db()`select delta, reason, created_at from ledger where client_id = ${user.client_id} order by id desc limit 30`;
    const [own] = user.client_id ? await db()`select plan_id from clients where id = ${user.client_id}` : [];
    const mine = (plans as any[]).find((p) => p.id === own?.plan_id);
    return { plans, ledger, mine: mine ? { name: mine.name, quota: mine.quota } : null, used: (await monthUsage(user.client_id ?? 0)).used, costs: pricing ? costTable(pricing) : null, payments: !!process.env.RAZORPAY_KEY_ID };
  }],
  ['POST', /^pricing$/, async ({ user, body }) => {
    assertAdmin(user);
    const num = (v: unknown, min: number) => { const n = Number(v); if (v === '' || !Number.isFinite(n) || n < min) fail(400, 'Fill in every pricing field with a valid number'); return n; };
    const value = { creditValue: num(body.creditValue, 0.01), markup: num(body.markup, 1), signupCredits: Math.floor(num(body.signupCredits, 0)),
      apiCost: Object.fromEntries(KINDS.map((k) => [k, num(body[k], 0)])) };
    await db()`insert into settings (key, value) values ('pricing', ${db().json(value as any)}) on conflict (key) do update set value = excluded.value`;
    return { ok: true };
  }],
  ['POST', /^plans$/, async ({ user, body }) => {
    assertAdmin(user);
    const name = str(body.name, 60) || fail(400, 'Name the plan');
    const price = Math.floor(Number(body.price_inr)), credits = Math.floor(Number(body.credits));
    if (!(price >= 1 && credits >= 1)) fail(400, 'Enter a price and a number of credits');
    // Without Razorpay keys the plan is still saved. It is registered with Razorpay the first time someone subscribes.
    let rzId = '';
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) rzId = String((await razorpay('/plans', { period: 'monthly', interval: 1, item: { name: `Sparrow by Techbliss: ${name}`, amount: price * 100, currency: 'INR' } })).id);
    const [made] = await db()`insert into plans (name, price_inr, credits, razorpay_plan_id) values (${name}, ${price}, ${credits}, ${rzId}) returning id`;
    if (body.blogs !== undefined || body.posts !== undefined) await setQuota(made.id, quotaOf(body));
    return { ok: true };
  }],
  ['POST', /^plans\/(\d+)\/quota$/, async ({ user, body, ids: [id] }) => {
    assertAdmin(user);
    const [plan] = await db()`select id from plans where id = ${id}`;
    if (!plan) fail(404, 'Not found');
    await setQuota(id, quotaOf(body));
    return { ok: true };
  }],
  ['DELETE', /^plans\/(\d+)$/, async ({ user, ids: [id] }) => {
    assertAdmin(user);
    await db()`update plans set active = false where id = ${id}`; // existing subscribers keep it
    return { ok: true };
  }],
  ['POST', /^clients\/(\d+)\/credits$/, async ({ user, body, ids: [id] }) => {
    assertAdmin(user);
    const c = await getClient(user, id);
    if (c.mode !== 'diy') fail(400, 'Credits apply to subscriber workspaces');
    const delta = Math.trunc(Number(body.delta) || 0);
    if (delta) await addCredits(id, delta, 'Adjusted by admin');
    // "manual" covers customers who paid outside Razorpay.
    if (body.access === 'on') await db()`update clients set sub_status = 'active' where id = ${id}`;
    if (body.access === 'off') await db()`update clients set sub_status = 'none' where id = ${id}`;
    return { ok: true };
  }],
  ['POST', /^subscribe$/, async ({ user, body }) => {
    const c = await getClient(user, user.client_id ?? 0);
    if (c.mode !== 'diy') fail(400, 'Subscriptions are for subscriber workspaces');
    if (c.sub_status === 'active') fail(409, 'You already have an active subscription. Cancel it first.');
    const [plan] = await db()`select * from plans where id = ${Number(body.plan_id) || 0} and active`;
    if (!plan) fail(400, 'Choose a plan');
    if (!plan.razorpay_plan_id) {
      const rz = await razorpay('/plans', { period: 'monthly', interval: 1, item: { name: `Sparrow by Techbliss: ${plan.name}`, amount: plan.price_inr * 100, currency: 'INR' } });
      plan.razorpay_plan_id = String(rz.id);
      await db()`update plans set razorpay_plan_id = ${plan.razorpay_plan_id} where id = ${plan.id}`;
    }
    const sub = await razorpay('/subscriptions', { plan_id: plan.razorpay_plan_id, total_count: 120, notes: { client_id: String(c.id) } });
    await db()`update clients set sub_id = ${String(sub.id)}, sub_status = 'pending' where id = ${c.id}`;
    return { url: String(sub.short_url) };
  }],
  ['POST', /^unsubscribe$/, async ({ user }) => {
    const c = await getClient(user, user.client_id ?? 0);
    if (!c.sub_id) fail(400, 'No subscription to cancel');
    await razorpay(`/subscriptions/${encodeURIComponent(c.sub_id)}/cancel`, { cancel_at_cycle_end: 1 });
    return { ok: true, warning: 'Your plan will end after the current billing cycle.' };
  }],

  ['POST', /^posts\/(\d+)\/unschedule$/, async ({ user, ids: [id] }) => {
    const { client } = await getPost(user, id);
    assertManage(user, client);
    const rows = await db()`update posts set status = 'approved', external_id = '' where id = ${id} and status = 'scheduled' and external_id = 'queued' returning id`;
    if (!rows.length) fail(409, 'This post can no longer be cancelled here');
    return { ok: true };
  }],
  ['POST', /^publish-run$/, async ({ user }) => { assertAdmin(user); return publishDue(); }],
  ['POST', /^autopilot\/run$/, async ({ user }) => { assertAdmin(user); return autopilot(); }],
];

/** Wrong passwords per address, so one source cannot guess across many accounts. Kept in memory per server. */
const wrong = new Map<string, number[]>();
const address = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';

async function login(req: Request, body: any) {
  const ip = address(req);
  const misses = (wrong.get(ip) ?? []).filter((t) => t > Date.now() - 9e5);
  if (misses.length >= 30) fail(429, 'Too many attempts. Try again in 15 minutes.');
  const [u] = await db()`select * from users where email = ${str(body.email).toLowerCase()}`;
  if (u?.locked_until && u.locked_until > new Date()) fail(429, 'Too many attempts. Try again in 15 minutes.');
  if (!u || !(await checkPassword(String(body.password ?? ''), u.password_hash))) {
    if (wrong.size > 5000) wrong.clear();
    wrong.set(ip, [...misses, Date.now()]);
    if (u) await db()`update users set failed_logins = failed_logins + 1,
      locked_until = case when failed_logins + 1 >= 5 then now() + interval '15 minutes' end where id = ${u.id}`;
    fail(401, 'Wrong email or password');
  }
  await db()`update users set failed_logins = 0, locked_until = null where id = ${u!.id}`;
  await startSession(u!.id);
  return { role: u!.role };
}

const attempts = new Map<string, number[]>();
async function signup(req: Request, body: any) {
  const pricing = await getPricing();
  if (!pricing) fail(503, 'Sign-ups are not open yet');
  // Per-address throttle (kept in memory, so it resets on restart).
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  const recent = (attempts.get(ip) ?? []).filter((t) => t > Date.now() - 36e5);
  if (recent.length >= Number(process.env.SIGNUPS_PER_HOUR || 5)) fail(429, 'Too many sign-ups from this connection. Try later.');
  const business = str(body.business, 120) || fail(400, 'Enter your business name');
  const email = str(body.email).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'Enter a valid email');
  const password = String(body.password ?? '');
  if (password.length < 10) fail(400, 'Password must be at least 10 characters');
  const [taken] = await db()`select 1 from users where email = ${email}`;
  if (taken) fail(409, 'An account with that email already exists');
  attempts.set(ip, [...recent, Date.now()]);
  const ids = await db().begin(async (tx) => {
    const [c] = await tx`insert into clients (name, website, mode) values (${business}, ${str(body.website)}, 'diy') returning id`;
    const [u] = await tx`insert into users (email, name, password_hash, role, client_id) values (${email}, ${str(body.name, 120)}, ${hashPassword(password)}, 'client', ${c.id}) returning id`;
    return { client: c.id as number, user: u.id as number };
  });
  if (pricing!.signupCredits > 0) await addCredits(ids.client, pricing!.signupCredits, 'Welcome credits', `signup:${ids.client}`);
  await startSession(ids.user);
  return { ok: true };
}

/** Browser redirects to and from LinkedIn and Meta. */
async function oauth(req: Request, provider: Provider, step: string) {
  const q = new URL(req.url).searchParams;
  const user = await currentUser();
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  if (!user) return NextResponse.redirect(`${base}/login`);
  const back = (clientId: number, note: string) => NextResponse.redirect(`${base}${user.role === 'admin' ? `/admin/clients/${clientId}` : '/portal'}?note=${encodeURIComponent(note)}`);
  if (step === 'start') {
    const c = await getClient(user, Number(q.get('client')) || 0);
    return NextResponse.redirect(authorizeUrl(provider, makeState(user.id, c.id)));
  }
  const clientId = readState(q.get('state') ?? '', user.id);
  await getClient(user, clientId);
  if (!q.get('code')) return back(clientId, 'Connection was cancelled');
  try { return back(clientId, `Connected ${await connect(provider, q.get('code')!, clientId)} account(s)`); }
  catch (e) { return back(clientId, publicMessage(e)); }
}

async function handle(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  try {
    // Public, unguessable image links so the social networks can fetch the media.
    // HEAD is allowed too: Meta and GoHighLevel probe the image with HEAD before fetching it, and a 415 there makes them drop the photo and post text only.
    const media = (req.method === 'GET' || req.method === 'HEAD') && path.match(/^media\/([0-9a-f-]{36})(\.jpe?g)?$/);
    if (media) {
      const [m] = await db()`select mime, data from media where id = ${media[1]}`;
      if (!m) fail(404, 'Not found');
      // A .jpg link (or ?format=jpg) always returns a JPEG, which LinkedIn, Facebook and Instagram accept without fuss.
      const jpg = (!!media[2] || new URL(req.url).searchParams.get('format') === 'jpg') && m.mime !== 'image/jpeg';
      const bytes = jpg ? await sharp(m.data).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer() : m.data;
      const headers = { 'content-type': jpg ? 'image/jpeg' : m.mime, 'content-length': String(bytes.length), 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'x-content-type-options': 'nosniff' };
      return new Response(req.method === 'HEAD' ? null : new Uint8Array(bytes), { headers });
    }
    // For uptime monitors: answers only when the app can reach its database.
    if (req.method === 'GET' && path === 'health') {
      try { await db()`select 1`; return NextResponse.json({ ok: true }); }
      catch (e) { console.error(e); return NextResponse.json({ ok: false }, { status: 503 }); }
    }
    // Preview builds only: shows whether the browser that reads JavaScript sites starts on the server. Takes no input.
    if (req.method === 'GET' && path === 'browser-check' && process.env.VERCEL_ENV === 'preview') {
      const { renderPage } = await import('@/lib/render');
      const seen = await renderPage('https://rudrait.co.in');
      return NextResponse.json({ ok: !!seen, characters: seen?.text.length ?? 0 });
    }
    // Signed by Razorpay, so it is checked on the raw body and skips the browser rules below.
    if (req.method === 'POST' && path === 'razorpay') return NextResponse.json(await razorpayWebhook(await req.text(), req.headers.get('x-razorpay-signature') ?? ''));
    const social = req.method === 'GET' && path.match(/^oauth\/(linkedin|meta)\/(start|callback)$/);
    if (social) return await oauth(req, social[1] as Provider, social[2]);
    if (req.method !== 'GET') {
      const origin = req.headers.get('origin');
      if (origin && new URL(origin).host !== req.headers.get('host')) fail(403, 'Cross-site request blocked');
      if (!req.headers.get('content-type')?.includes('application/json')) fail(415, 'Send JSON');
    }
    // Daily job from the host's scheduler (see vercel.json).
    if (req.method === 'GET' && (path === 'cron' || path === 'publish-due')) {
      const secret = process.env.CRON_SECRET;
      if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) fail(401, 'Not allowed');
      const sync = await syncGhlStatus().catch(() => null);
      return NextResponse.json({ ...(path === 'cron' ? await autopilot() : await publishDue()), ghl_sync: sync });
    }
    const body = req.method === 'GET' ? {} : await req.json().catch(() => ({}));
    if (req.method === 'POST' && path === 'login') return NextResponse.json(await login(req, body));
    if (req.method === 'POST' && path === 'signup') return NextResponse.json(await signup(req, body));
    const user = (await currentUser()) ?? fail(401, 'Please sign in');
    for (const [method, pattern, handler] of routes) {
      const m = method === req.method && path.match(pattern);
      if (m) return NextResponse.json(await handler({ user: user!, body, ids: m.slice(1).map(Number) }));
    }
    return fail(404, 'Not found');
  } catch (e) {
    const error = known(e) ?? e;
    return NextResponse.json({ error: publicMessage(error) }, { status: error instanceof HttpError ? error.status : 500 });
  }
}
export { handle as GET, handle as HEAD, handle as POST, handle as PATCH, handle as DELETE };

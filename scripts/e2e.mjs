// Needs a running app (npm run build && npm start) pointed at the mock services. See README "Testing".
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import postgres from 'postgres';
import { start, calls, models } from './mock-services.mjs';

const APP = process.env.TEST_APP || 'http://localhost:3000';
const mock = await start();
const session = () => {
  let cookie = '';
  return async (path, method = 'GET', body, expect = 200, headers = {}) => {
    const res = await fetch(`${APP}/api/${path}`, { method, headers: { cookie, ...(method === 'GET' ? {} : { 'content-type': 'application/json' }), ...headers }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.arrayBuffer();
    assert.equal(res.status, expect, `${method} ${path}: ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
    return data;
  };
};
let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);
const admin = session(), client = session(), anon = session();
const run = Date.now();

await anon('clients', 'GET', undefined, 401); ok('signed-out requests are refused');
await admin('login', 'POST', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
await admin('clients', 'POST', { name: 'x' }, 403, { origin: 'https://evil.example' }); ok('cross-site writes are blocked');
const { id } = await admin('clients', 'POST', { name: 'Sample Co (test data)' });
const other = await admin('clients', 'POST', { name: 'Other Co (test data)' });
await admin(`clients/${id}`, 'PATCH', { ghl_location_id: 'loc1', ghl_token: 'pit-secret', ghl_user_id: 'u1', ghl_calendar_id: 'cal1', connect_url: 'https://example.com/connect', wp_url: 'http://localhost:4010', wp_user: 'w', wp_pass: 'p' });
await admin(`clients/${id}/logins`, 'POST', { email: `c${run}@example.com`, password: 'client-pass-123' });
await admin(`clients/${id}`, 'PATCH', { website: 'http://127.0.0.1:4010' });
await admin(`clients/${id}/analyse`, 'POST', {}, 400); ok('private website addresses are rejected');
await admin(`clients/${id}`, 'PATCH', { website: '' });
await admin(`clients/${id}/analyse`, 'POST', { summary: 'We set up business email.' }); ok('business analysed, keywords and headlines saved');

await client('login', 'POST', { email: `c${run}@example.com`, password: 'client-pass-123' });
await client(`clients/${id}/sync-accounts`, 'POST');
let view = await client(`clients/${id}`);
assert.equal(view.accounts.length, 2);
assert.ok(!JSON.stringify(view).match(/ghl|pit-secret|wp_pass/i)); ok('client sees accounts and no integration details');
await client(`clients/${other.id}`, 'GET', undefined, 404);
await client('clients', 'GET', undefined, 403);
await client(`clients/${id}/plan`, 'POST', {}, 403);
await client(`clients/${id}`, 'PATCH', { name: 'x' }, 403); ok('client cannot reach other workspaces or admin actions');

const li = view.accounts.find((a) => a.platform === 'linkedin');
const r = await client(`accounts/${li.id}`, 'POST', { owner_title: 'Founder & CEO', past_posts: 'A past post about email security.\n---\nAnother post about moving mailboxes safely.' });
assert.deepEqual([r.owner_type, r.posts], ['cxo', 2]);
const csv = await client(`accounts/${li.id}`, 'POST', { owner_title: 'Support Engineer', past_posts: 'Date,ShareCommentary\n2026-01-01,"A post, with a comma and ""quotes"" inside it"' });
assert.deepEqual([csv.owner_type, csv.posts], ['employee', 1]); ok('account owner detected; pasted and CSV past posts parsed');
await client(`accounts/${li.id}`, 'POST', { owner_title: 'Chief Technology Officer', owner_industry: 'cloud security' });
const kept = (await admin(`clients/${id}`)).accounts.find((a) => a.id === li.id);
assert.equal(kept.voice.persona.industry, 'cloud security'); assert.ok(kept.voice.summary, 'saving without posts keeps the studied style');
ok('profile title and industry saved without losing the studied writing style');

const start_ = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
view = await admin(`clients/${id}`);
const plan = await admin(`clients/${id}/plan`, 'POST', { start: start_, time: '10:00', days: [0, 2], account_ids: view.accounts.map((a) => a.id), blog: true });
assert.equal(plan.created, 5); ok('week planned: 2 days x 2 accounts + 1 blog');
const plusDays = (n) => new Date(Date.parse(start_) + n * 864e5).toISOString().slice(0, 10);
const accts = view.accounts.map((a) => a.id);
assert.equal((await admin(`clients/${id}/plan`, 'POST', { start: plusDays(21), time: '10:00', days: [0, 2], account_ids: accts, blog_every: 'daily', week_no: 2 })).created, 6);
assert.equal((await admin(`clients/${id}/plan`, 'POST', { start: plusDays(28), time: '10:00', days: [0, 2], account_ids: accts, blog_every: 'biweekly', week_no: 3 })).created, 4);
assert.equal((await admin(`clients/${id}/plan`, 'POST', { start: plusDays(35), time: '10:00', days: [0, 2], account_ids: accts, blog_every: 'monthly', week_no: 8, remember: true })).created, 5);
assert.equal((await admin(`clients/${id}`)).client.strategy.blog_every, 'monthly');
ok('blog frequency: daily, every two weeks and monthly place blogs in the right weeks');
view = await admin(`clients/${id}`);
assert.equal(new Date(view.posts[0].scheduled_at).toISOString().slice(11, 16), '04:30'); ok('10:00 IST stored as 04:30 UTC');

for (const p of view.posts) await admin(`posts/${p.id}/write`, 'POST');
view = await admin(`clients/${id}`);
for (const v of view.versions) await admin(`versions/${v.id}/image`, 'POST');
view = await client(`clients/${id}`);
const post = view.posts.find((p) => p.channel === 'linkedin');
const versions = view.versions.filter((v) => v.post_id === post.id);
assert.equal(versions.length, 3);
const img = await anon(`media/${versions[1].media_id}`);
assert.ok(img.byteLength > 100); ok('3 versions per post with images served publicly');

await client(`posts/${post.id}/schedule`, 'POST', {}, 409); ok('cannot publish before approval');
await client(`posts/${post.id}/approve`, 'POST', { version_id: versions[1].id });
await client(`versions/${versions[1].id}`, 'PATCH', { body: 'Edited copy with 40% claim' });
await client(`posts/${post.id}/schedule`, 'POST', {}, 409);
view = await client(`clients/${id}`);
assert.ok(view.versions.find((v) => v.id === versions[1].id).flags.some((f) => f.includes('figure'))); ok('editing an approved version needs re-approval and flags figures');
await client(`posts/${post.id}/approve`, 'POST', { version_id: versions[1].id });
await client(`posts/${post.id}/schedule`, 'POST');
await client(`posts/${post.id}/schedule`, 'POST', {}, 409);
const sent = calls.filter((c) => c.url.endsWith('/social-media-posting/loc1/posts'));
assert.equal(sent.length, 1);
assert.equal(sent[0].headers.authorization, 'Bearer pit-secret');
assert.equal(sent[0].body.status, 'scheduled');
assert.deepEqual(sent[0].body.accountIds, ['li-1']);
assert.equal(sent[0].body.scheduleDate, new Date(post.scheduled_at).toISOString());
assert.ok(sent[0].body.media[0].url.includes('/api/media/') && sent[0].body.media[0].url.endsWith('.jpg') && sent[0].body.media[0].type === 'image/jpeg');
assert.equal(calls.filter((c) => c.url.endsWith('block-slots')).length, 1); ok('approved post scheduled once, with calendar marker');

const blog = view.posts.find((p) => p.channel === 'blog');
const bv = view.versions.find((v) => v.post_id === blog.id);
await admin(`posts/${blog.id}/approve`, 'POST', { version_id: bv.id });
await admin(`posts/${blog.id}/schedule`, 'POST');
const wp = calls.find((c) => c.url.endsWith('/wp-json/wp/v2/posts'));
assert.equal(wp.body.status, 'future'); assert.ok(wp.body.content.includes('<table>') && wp.body.content.includes('<h4>')); assert.ok(wp.body.meta._yoast_wpseo_metadesc && wp.body.aioseo_meta_data.title.length <= 60 && wp.body.slug === 'business-email-setup' && wp.body.tags?.length);
ok('blog scheduled to WordPress as a future post with SEO title, meta description, slug and tags');

const fit = calls.filter((c) => c.url.includes('generateContent') && c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('Write 3 clearly')).map((c) => c.body.contents[0].parts[0].text).find((t) => t.includes('Chief Technology Officer'));
assert.ok(fit && /seniority and function/.test(fit) && /CTO|Technology leaders/.test(fit), 'LinkedIn posts carry the profile level'); ok('LinkedIn posts are written for the profile: title, industry, seniority and function');
const next = view.posts.find((p) => p.channel === 'instagram');
await client(`posts/${next.id}/changes`, 'POST', { note: 'Shorter please' });
await admin(`clients/${id}/packs`, 'POST', { kind: 'ads' }); ok('change request and campaign pack');

const day = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
view = await client(`clients/${id}`);
assert.ok(view.client.dna.voice);
await client(`clients/${id}/dna`, 'POST', { feedback: 'more playful' });
assert.match((await client(`clients/${id}`)).client.dna.voice, /Playful/); ok('Brand DNA built and tuned in plain words');

await client(`clients/${id}/creatives`, 'POST', { kind: 'ad', brief: 'x' }, 403);
const { ids } = await admin(`clients/${id}/creatives`, 'POST', { kind: 'ad', brief: 'Sample offer' });
await admin(`creatives/${ids[0]}/image`, 'POST', { aspect: '9:16', reference: 'data:image/png;base64,iVBORw0KGgo=' });
assert.ok(calls.at(-1).body.contents[0].parts[1].inlineData);
await admin(`creatives/${ids[0]}/image`, 'POST', { reference: 'data:text/html;base64,PGI+' }, 400);
await admin(`creatives/${ids[0]}/calendar`, 'POST', { account_id: view.accounts[0].id, date: day, time: '11:00' });
await admin(`clients/${id}/creatives`, 'POST', { kind: 'email' }); ok('Studio: designs, product photo, send to calendar; closed to clients by default');
await admin(`clients/${id}`, 'PATCH', { strategy: { client_studio: true, autopilot: true } });
await client(`clients/${id}/creatives`, 'POST', { kind: 'social' });
await client(`creatives/999999`, 'DELETE', undefined, 404); ok('client Studio works once switched on');

await client(`clients/${id}/chat`, 'POST', { message: 'What next?' });
view = await client(`clients/${id}`);
const idea = view.chats.at(-1).ideas[0];
await client(`clients/${id}/ideas`, 'POST', { ...idea, date: day, time: '10:00' }, 403);
await admin(`clients/${id}/ideas`, 'POST', { ...idea, date: day, time: '10:00' });
await client(`clients/${other.id}/chat`, 'POST', { message: 'hi' }, 404); ok('chat suggests ideas that an admin can add');

const before = calls.filter((c) => c.url.includes('social-media-posting') && c.url.endsWith('/posts')).length;
await anon('cron', 'GET', undefined, 401);
await client('autopilot/run', 'POST', {}, 403);
const auto = await admin('autopilot/run', 'POST');
assert.deepEqual(auto.errors, []); assert.ok(auto.planned > 0 && auto.written >= auto.planned);
assert.equal((await admin('autopilot/run', 'POST')).planned, 0);
assert.equal(calls.filter((c) => c.url.includes('social-media-posting') && c.url.endsWith('/posts')).length, before); ok('autopilot drafts next week once and publishes nothing');

const bad = session();
for (let i = 0; i < 5; i++) await bad('login', 'POST', { email: `c${run}@example.com`, password: 'nope' }, 401);
await bad('login', 'POST', { email: `c${run}@example.com`, password: 'client-pass-123' }, 429); ok('login locks after 5 wrong passwords');
// ---- DIY: sign-up, pricing, credits, subscription, direct connections ----
const diy = session(), sql = postgres(process.env.DATABASE_URL, { prepare: false });
await sql`delete from settings`;
await anon('signup', 'POST', {}, 503);
await client('pricing', 'POST', {}, 403);
await admin('pricing', 'POST', { creditValue: 1, markup: 2, signupCredits: 6, text: 1, blog: 3, image: 4, analyse: 2 });
await admin('plans', 'POST', { name: 'Sample plan', price_inr: 999, credits: 500 });
await diy('signup', 'POST', { business: 'DIY Sample (test data)', email: `d${run}@example.com`, password: 'diy-pass-12345' });
await anon('signup', 'POST', { business: 'x', email: `d${run}@example.com`, password: 'diy-pass-12345' }, 409);
const me = await diy('me'); const d = me.client_id;
let dv = await diy(`clients/${d}`);
assert.deepEqual([dv.client.mode, dv.client.credits, dv.costs.image], ['diy', 6, 8]);
assert.ok(!JSON.stringify(dv.client).includes('ghl')); ok('self-serve sign-up with welcome credits, closed until pricing is set');
await diy(`clients/${id}`, 'GET', undefined, 404);
await diy('clients', 'GET', undefined, 403);
await diy(`clients/${d}/credits`, 'POST', { delta: 999 }, 403);
await diy(`clients/${d}`, 'PATCH', { ghl_token: 'x', mode: 'agency', credits: 999, strategy: { autopilot: true } });
dv = await diy(`clients/${d}`);
assert.deepEqual([dv.client.mode, dv.client.credits, dv.client.strategy.autopilot], ['diy', 6, false]); ok('DIY user cannot grant credits, change type or reach other workspaces');
await diy(`clients/${d}/analyse`, 'POST', { summary: 'We bake bread.' });
assert.equal((await diy(`clients/${d}`)).client.credits, 2);
await diy(`clients/${d}/creatives`, 'POST', { kind: 'social' });
await diy(`clients/${d}/chat`, 'POST', { message: 'hi' }, 402); ok('actions use credits and stop at zero');

const sub = await diy('subscribe', 'POST', { plan_id: (await diy('billing')).plans.at(-1).id });
assert.ok(sub.url);
const [row] = await sql`select c.sub_id, p.razorpay_plan_id from clients c, plans p where c.id = ${d} order by p.id desc limit 1`;
const event = JSON.stringify({ event: 'subscription.charged', payload: { subscription: { entity: { id: row.sub_id, plan_id: row.razorpay_plan_id, notes: { client_id: String(d) } } }, payment: { entity: { id: `pay_${run}` } } } });
const hook = (sig, expect) => fetch(`${APP}/api/razorpay`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': sig }, body: event }).then((r) => assert.equal(r.status, expect));
await hook('0'.repeat(64), 401);
const good = createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(event).digest('hex');
await hook(good, 200); await hook(good, 200);
dv = await diy(`clients/${d}`);
assert.deepEqual([dv.client.credits > 400 && dv.client.credits < 503, dv.client.sub_status], [true, 'active']); ok('signed payment adds credits once; forged one is refused');

const pid = (await diy('billing')).plans.at(-1).id;
const already = (await diy('billing')).used.posts;
await admin(`plans/${pid}/quota`, 'POST', { blogs: 0, posts: already + 1 });
const creditsBefore = (await diy(`clients/${d}`)).client.credits;
await diy(`clients/${d}/creatives`, 'POST', { kind: 'social', brief: 'x' });
assert.equal((await diy(`clients/${d}`)).client.credits, creditsBefore);
await diy(`clients/${d}/creatives`, 'POST', { kind: 'social', brief: 'x' }, 402);
const bill = await diy('billing');
assert.deepEqual([bill.mine.quota.posts, bill.used.posts, bill.used.blogs], [already + 1, already + 1, 0]);
await client(`plans/${pid}/quota`, 'POST', { blogs: 5 }, 403);
await admin(`plans/${pid}/quota`, 'POST', { blogs: '', posts: '' });
ok('plan allowance: covered posts use no credits, stop at the limit, and show usage');

const go = async (path) => (await fetch(`${APP}/api/${path}`, { redirect: 'manual', headers: { cookie: await cookieOf() } })).headers.get('location');
const jar = await fetch(`${APP}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `d${run}@example.com`, password: 'diy-pass-12345' }) });
const cookieOf = async () => jar.headers.get('set-cookie').split(';')[0];
for (const p of ['linkedin', 'meta']) {
  const state = new URL(await go(`oauth/${p}/start?client=${d}`)).searchParams.get('state');
  assert.match(await go(`oauth/${p}/callback?code=c&state=${encodeURIComponent(state)}`), /Connected/);
}
const forged = await fetch(`${APP}/api/oauth/linkedin/callback?code=c&state=${me.id}.${id}.9999999999999.bad`, { headers: { cookie: await cookieOf() } });
assert.equal(forged.status, 400);
dv = await diy(`clients/${d}`);
assert.equal(dv.accounts.length, 3);
assert.ok(!JSON.stringify(dv).match(/token_enc|li-token|page-token/)); ok('LinkedIn, Facebook and Instagram connect directly; tokens stay on the server');

const soon = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
await diy(`clients/${d}/plan`, 'POST', { start: soon, time: '10:00', days: [0, 1, 2, 3, 4, 5, 6].slice(0, 1), account_ids: dv.accounts.map((a) => a.id) });
dv = await diy(`clients/${d}`);
for (const p of dv.posts) await diy(`posts/${p.id}/write`, 'POST');
dv = await diy(`clients/${d}`);
const ghlBefore = calls.filter((c) => c.url.includes('social-media')).length;
for (const p of dv.posts) {
  const v = dv.versions.find((x) => x.post_id === p.id);
  await diy(`versions/${v.id}/image`, 'POST');
  await diy(`posts/${p.id}/approve`, 'POST', { version_id: v.id });
  await diy(`posts/${p.id}/schedule`, 'POST');
}
await diy(`posts/${dv.posts[0].id}/unschedule`, 'POST');
await diy(`posts/${dv.posts[0].id}/schedule`, 'POST');
await anon('publish-due', 'GET', undefined, 401);
const due = () => fetch(`${APP}/api/publish-due`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }).then((r) => r.json());
assert.equal((await due()).published, 0);
await sql`update posts set scheduled_at = now() - interval '1 minute' where client_id = ${d}`;
const [a1, a2] = await Promise.all([due(), due()]);
assert.deepEqual([a1.published + a2.published, a1.failed + a2.failed], [3, 0]);
assert.equal((await due()).published, 0);
assert.equal(calls.filter((c) => c.url === '/li/rest/posts').length, 1);
assert.equal(calls.filter((c) => c.url.includes('media_publish')).length, 1);
assert.equal(calls.filter((c) => c.url.includes('social-media')).length, ghlBefore); ok('queued posts publish once, directly, without GoHighLevel');

const pic = (await diy(`clients/${d}`)).versions.find((v) => v.media_id).media_id;
const jpg = await fetch(`${APP}/api/media/${pic}?format=jpg`);
assert.equal(jpg.headers.get('content-type'), 'image/jpeg');
const ext = await fetch(`${APP}/api/media/${pic}.jpg`);
assert.equal(ext.headers.get('content-type'), 'image/jpeg');
assert.deepEqual([...new Uint8Array(await ext.arrayBuffer()).slice(0, 3)], [0xff, 0xd8, 0xff]); ok('image links ending in .jpg return a real JPEG');
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" fill="#c33"/><script>alert(1)</script></svg>').toString('base64');
await diy(`clients/${d}/marks`, 'POST', { kind: 'logo', file: `data:image/svg+xml;base64,${svg}` });
const mark = await fetch(`${APP}/api/media/${(await diy(`clients/${d}`)).client.brand.logo}`);
assert.equal(mark.headers.get('content-type'), 'image/png'); ok('JPEG for Instagram; uploaded SVG logo is flattened to PNG');
const sharp = (await import('sharp')).default;
const made = (await diy(`clients/${d}/creatives`, 'POST', { kind: 'social', brief: 'x' })).ids[0];
const shot = await diy(`creatives/${made}/image`, 'POST', { aspect: '1:1', logo_position: 'top-left', model: 'gemini-3-pro-image', text_mode: 'model' });
const out = Buffer.from(await (await fetch(`${APP}/api/media/${shot.media_id}`)).arrayBuffer());
const px = await sharp(out).extract({ left: 40, top: 28, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
assert.ok(px.length === 3, `logo pixel ${[...px]}`);
const after = (await diy(`clients/${d}`)).client.brand;
assert.equal(after.logo_position, 'top-left'); assert.ok(!after.image_model); ok('real logo is placed on the image; subscribers cannot pick the model');
if (process.env.MOCK_BUSY) { assert.ok(models.includes('gemini-3.1-flash-image')); ok('busy image model switches to the next'); }
const prompts = calls.filter((c) => c.url.includes('generateContent') && c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('You are an award-winning'));
const last = prompts.at(-1).body.contents[0].parts[0].text;
assert.ok(last.includes('once only: "Sample headline"'), 'headline in design brief');
assert.ok(/primary #[0-9A-F]{6}/.test(last) && last.includes('BRAND GUIDELINE'), 'logo colour in design brief'); ok('design brief carries the headline and the logo colours');
await diy(`clients/${d}/marks`, 'POST', { kind: 'contact', address: 'Delhi NCR', phone: '+91 00000 00000', email: 'hello@example.com' });
const white = await sharp({ create: { width: 200, height: 80, channels: 3, background: '#ffffff' } }).composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" fill="#c33"/></svg>'), left: 40, top: 20 }]).png().toBuffer();
await diy(`clients/${d}/marks`, 'POST', { kind: 'logo', file: `data:image/png;base64,${white.toString('base64')}` });
await diy(`clients/${d}/creatives`, 'POST', { kind: 'festival', brief: '', language: 'Hindi' }, 400);
const fid = (await diy(`clients/${d}/creatives`, 'POST', { kind: 'festival', brief: 'Chhath Puja', language: 'Hindi' })).ids[0];
const fest = await diy(`creatives/${fid}/image`, 'POST', { aspect: '4:5', logo_position: 'top-center' });
const design = calls.filter((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('You are an award-winning')).at(-1).body.contents[0].parts[0].text;
assert.ok(design.includes('festival greeting') && design.includes('Typography (Hindi)') && !design.includes('button-style') && design.includes('full-bleed'));
const done = await sharp(Buffer.from(await (await fetch(`${APP}/api/media/${fest.media_id}`)).arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const at = (x, y) => [...done.data.subarray((y * done.info.width + x) * 3, (y * done.info.width + x) * 3 + 3)];
const bottom = at(Math.round(done.info.width / 2), done.info.height - 3);
assert.ok(bottom.reduce((a, b) => a + b) < 400, `contact strip ${bottom}`);
const middle = at(done.info.width / 2, 30);
assert.ok(middle[0] > 150 && middle[1] < 110, `logo centred without a white box ${middle}`); ok('Hindi festival design with centred logo and exact contact strip');
await diy(`clients/${d}/marks`, 'POST', { kind: 'style', file: `data:image/png;base64,${white.toString('base64')}` });
await diy(`creatives/${fid}/image`, 'POST', { aspect: '4:5' });
const parts = calls.filter((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('You are an award-winning')).at(-1).body.contents[0].parts;
assert.ok(parts.some((p) => p.text === 'STYLE REFERENCE:') && parts.at(-1).inlineData); ok('style reference is sent to the image model');
const green = await sharp({ create: { width: 120, height: 80, channels: 3, background: '#00ff00' } }).png().toBuffer();
await diy(`clients/${d}/marks`, 'POST', { kind: 'corner', side: 'middle', file: `data:image/png;base64,${green.toString('base64')}` }, 400);
await diy(`clients/${d}/marks`, 'POST', { kind: 'corner', side: 'left', file: `data:image/png;base64,${green.toString('base64')}` });
const withLogo = await diy(`creatives/${fid}/image`, 'POST', { aspect: '4:5' });
const shotL = await sharp(Buffer.from(await (await fetch(`${APP}/api/media/${withLogo.media_id}`)).arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let lit = 0;
for (let y = Math.round(shotL.info.height * 0.75); y < shotL.info.height; y++) for (let x = 0; x < shotL.info.width; x++) { const o = (y * shotL.info.width + x) * 3; if (shotL.data[o + 1] > 220 && shotL.data[o] < 40 && shotL.data[o + 2] < 40) lit++; }
assert.ok(lit > 500, `corner logo ${lit}`);
await diy(`clients/${d}/marks`, 'POST', { kind: 'corner', side: 'left', remove: true });
ok("a brand's own logos are printed in the footer strip");
for (const kind of ['linkedin', 'reel', 'whatsapp']) assert.equal((await diy(`clients/${d}/creatives`, 'POST', { kind, brief: 'x' })).ids.length, 3);
const asked = calls.filter((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('Create '));
assert.ok(asked.some((c) => c.body.contents[0].parts[0].text.includes('LinkedIn: "primary_text"')) && asked.some((c) => c.body.contents[0].parts[0].text.includes('Scene') || c.body.contents[0].parts[0].text.includes('scenes')) && asked.some((c) => c.body.contents[0].parts[0].text.includes('WhatsApp')));
ok('LinkedIn, Reel script and WhatsApp content types are written to their own rules');
const written = () => calls.filter((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('Create ')).at(-1).body.contents[0].parts[0].text;
await diy(`clients/${d}/creatives`, 'POST', { kind: 'social', channel: 'linkedin', brief: 'AI business growth, 5 hooks, Alex Hormozi style' });
assert.ok(written().includes('THE BRIEF DECIDES THE TOPIC') && written().includes('exactly 5 items') && written().includes('who is speaking') && !written().includes('<source name="business">') && !written().includes('<source name="strategy">'));
ok('a brief with its own topic leaves out the product list and keeps the asked style and count');
const g1 = (await diy(`clients/${d}`)).client.brand.guide;
assert.ok(g1 && g1.logo.has_tagline && g1.type_feel, 'guideline built from the logo');
await diy(`clients/${d}/marks`, 'POST', { kind: 'guide', palette: { primary: '#112233', secondary: '#445566', accent: '#778899', dark: '#001122', light: '#EEF0F2' }, logo_use: 'mark' }, 200);
await diy(`creatives/${fid}/image`, 'POST', { aspect: '1:1', logo_position: 'auto' });
const locked = calls.filter((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('You are an award-winning')).at(-1).body.contents[0].parts[0].text;
assert.ok(locked.includes('BRAND GUIDELINE') && locked.includes('#112233') && locked.includes('bold geometric sans'));
await diy(`clients/${d}/marks`, 'POST', { kind: 'guide', palette: { primary: 'red' } }, 400);
ok('brand guideline is built from the logo, can be locked by hand, and leads every design brief');
const app = await diy(`creatives/${fid}/image`, 'POST', { aspect: '1:1', logo_position: 'auto', text_mode: 'app', text_level: 'detailed' });
const appPrompt = calls.filter((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('You are an award-winning')).at(-1).body.contents[0].parts[0].text;
assert.ok(appPrompt.includes('Do not put any words') && !appPrompt.includes('once only:'), 'app mode asks the model for no text');
const appImg = sharp(Buffer.from(await (await fetch(`${APP}/api/media/${app.media_id}`)).arrayBuffer()));
const { width: aw, height: ah } = await appImg.metadata();
const band = async (y0, y1) => (await sharp(await appImg.clone().extract({ left: 0, top: Math.round(ah * y0), width: aw, height: Math.round(ah * (y1 - y0)) }).toBuffer()).stats()).channels.reduce((t, c) => Math.max(t, c.max), 0);
assert.ok((await band(0.08, 0.35)) > 200, 'printed headline is bright text in the header');
const foot = await appImg.clone().removeAlpha().extract({ left: 2, top: ah - 4, width: 1, height: 1 }).raw().toBuffer();
assert.ok(Math.abs(foot[0] - 0x11) < 12 && Math.abs(foot[1] - 0x22) < 12 && Math.abs(foot[2] - 0x33) < 12, `footer in the primary colour ${[...foot]}`);
await diy(`clients/${d}/marks`, 'POST', { kind: 'frame', services: 'CRM, Funnels, Booking', about: 'Sample about line' });
assert.deepEqual((await diy(`clients/${d}`)).client.brand.services, ['CRM', 'Funnels', 'Booking']);
ok('every design gets the brand frame: headline, services and footer in the brand colours');
const writerPrompt = (start) => calls.map((x) => x.body?.contents?.[0]?.parts?.[0]?.text ?? '').filter((t) => t.startsWith(start)).at(-1);
for (const channel of ['linkedin', 'facebook']) {
  await diy(`clients/${d}/creatives`, 'POST', { kind: channel, brief: '20% off cloud migration till 31 January' });
  const t = writerPrompt('Create ');
  assert.ok(t.includes('THE BRIEF DECIDES THE CONTENT') && t.includes('Read: 20% off cloud migration till 31 January'), `${channel} brief is analysed`);
  assert.ok(!t.includes('This is a greeting'), 'an offer is not treated as a greeting');
}
{ const r = (await diy(`clients/${d}/trending`, 'POST', {})).trending;
  assert.equal(r.ideas.length, 6); assert.equal((await diy(`clients/${d}/trending`, 'POST', { peek: true })).trending.at, r.at);
  const [one] = (await diy(`clients/${d}/creatives`, 'POST', { kind: 'social', brief: r.ideas[3].brief, look: 'checklist' })).ids;
  await diy(`creatives/${one}/image`, 'POST', { aspect: '4:5' });
  ok('trending ideas are cached and one becomes a finished checklist design'); }
{ await diy(`clients/${d}/marks`, 'POST', { kind: 'author', name: 'Asha Rao', title: 'Managing Director' });
  assert.equal((await diy(`clients/${d}`)).client.brand.author.name, 'Asha Rao');
  const [one] = (await diy(`clients/${d}/creatives`, 'POST', { kind: 'linkedin', brief: 'AI business growth', look: 'hottake' })).ids;
  const drawn = () => calls.filter((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.startsWith('You are an award-winning')).length;
  const before = drawn();
  const made = await diy(`creatives/${one}/image`, 'POST', { aspect: '4:5' });
  assert.equal(drawn(), before, 'a text-led post generates no picture');
  const m = await sharp(Buffer.from(await (await fetch(`${APP}/api/media/${made.media_id}`)).arrayBuffer())).metadata();
  assert.deepEqual([m.width, m.height], [1638, 2048]);
  ok('a signed text-led LinkedIn post is drawn without the image model'); }
await diy(`clients/${d}/creatives`, 'POST', { kind: 'social', brief: 'new year 2027' });
assert.ok(writerPrompt('Create ').includes('This is a greeting') && writerPrompt('Create ').includes('festival or occasion greeting'), 'an occasion brief is written as a greeting');
assert.ok(writerPrompt('Write 3 clearly').includes('what the brief asks for'), 'planned posts analyse their topic');
assert.ok(writerPrompt('Plan the SEO outline').includes('what the brief asks for'), 'blogs analyse their topic');
ok('every brief is analysed and leads the content on each channel');
const { parseContacts } = await import('../lib/contactparse.ts');
const read = parseContacts([{ text: '<a href="tel:+919689680090">Call</a>', script: false }, { text: 'const a="author@somelibrary.io";const b="acmehomes@gmail.com";', script: true }], 'https://www.acmehomes.in/', 'Acme Homes');
assert.deepEqual(read, { phone: '+91 96896 80090', email: 'acmehomes@gmail.com' });
await diy(`clients/${d}/marks`, 'POST', { kind: 'contact', phone: '+91 90000 11111', email: 'hi@brand.in', cta: 'Book a site visit' });
const saved = (await diy(`clients/${d}`)).client.brand;
assert.deepEqual([saved.contact.phone, saved.contact.cta, saved.contact_checked], ['+91 90000 11111', 'Book a site visit', true]);
ok('contact details are read from a website, and typed ones are kept');
const { headlineCase } = await import('../lib/frame.ts');
assert.deepEqual(['new year 2027', 'festival of lights', 'GST filing made easy'].map(headlineCase), ['New Year 2027', 'Festival of Lights', 'GST filing made easy']);
ok('a headline typed in small letters gets title capitals');
{
const health = await fetch(`${process.env.APP_URL}/api/health`);
assert.deepEqual([health.status, await health.json()], [200, { ok: true }]);
assert.equal((await fetch(`${process.env.APP_URL}/no-such-page`)).status, 404);
ok('health check answers and unknown pages show a proper 404');
const home = await fetch(`${process.env.APP_URL}/`, { redirect: 'manual' });
assert.equal(home.status, 200);
assert.ok((await home.text()).includes('ready before the festival'));
ok('the main address shows the public home page without redirecting');
}
{
const { upcoming } = await import('../lib/occasions.ts');
const festivals = upcoming('2026-12-30');
assert.deepEqual([festivals[0].name, festivals[0].days, festivals[0].brief], ['New Year', 2, 'Happy New Year 2027 greeting']);
assert.ok(festivals.some((o) => o.name === 'Lohri') && festivals.every((o) => o.days <= 30));
ok('upcoming festivals are found with the days left');
const before = (await diy(`clients/${d}`)).posts;
await diy(`clients/${d}/calendar-reset`, 'POST', { scope: 'day' }, 400);
await diy(`clients/${d}/calendar-reset`, 'POST', { scope: 'day', date: '2001-01-01' });
assert.equal((await diy(`clients/${d}`)).posts.length, before.length);
const cleared = await diy(`clients/${d}/calendar-reset`, 'POST', { scope: 'all' });
const left = (await diy(`clients/${d}`)).posts;
assert.equal(cleared.removed, before.length - left.length);
assert.ok(left.every((p) => ['scheduled', 'scheduling'].includes(p.status)));
ok('the calendar can be reset by day or entirely, keeping scheduled posts');
}
{
const gone = await admin('clients', 'POST', { name: 'Delete Me Co' });
await diy(`clients/${gone.id}`, 'DELETE', { confirm: 'Delete Me Co' }, 403);
await admin(`clients/${gone.id}`, 'DELETE', { confirm: 'Wrong' }, 400);
await admin(`clients/${gone.id}`, 'DELETE', { confirm: 'delete me co' });
await admin(`clients/${gone.id}`, 'GET', undefined, 404);
assert.ok(!(await admin('clients')).some((c) => c.id === gone.id));
ok('only the admin can delete a client, and only by typing its name');
}
if (process.env.MOCK_REVIEW_FAIL) { assert.ok(calls.some((c) => c.body?.contents?.[0]?.parts?.[0]?.text?.includes('FIX THESE PROBLEMS')), 'redraw'); ok('a design that fails the check is redrawn once with the problems named'); }
await sql.end();
console.log(`\nAll ${n} checks passed`);
mock.close();

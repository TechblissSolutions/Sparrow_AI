// Steps shared by the buttons in the app and by autopilot.
import { makeImage, trendSearch } from './ai';
import { lookOf } from './looks';
import { artPrompt, type Copy, industry, outdoors, direction, tradeOf, craft } from './artwork';
import { ensureGuide } from './guide';
import { brandColours } from './palette';
import { contactLine } from './frame';
import { drawPoster } from './poster';
import { reviewDesign } from './review';
import { aspectFor, checks, planWeek, shortServices, writeBlog, writeVersions } from './content';
import { db } from './db';
import { fillContacts } from './contacts';
import { fail } from './http';
import { addBranding, logoNote, logoTone } from './overlay';
import { nextTheme } from './themes';
import { addDays, zoned } from './time';

export const incomplete = () => fail(502, 'The AI reply was incomplete. Try again.');
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
export const getAccount = async (id: number | null) => (id ? (await db()`select * from accounts where id = ${id}`)[0] : null);

export const BLOG_EVERY = ['none', 'daily', 'weekly', 'biweekly', 'monthly'] as const;
export type BlogEvery = (typeof BLOG_EVERY)[number];

export async function planClient(c: any, o: { start: string; time: string; days: number[]; accountIds: number[]; blog?: boolean; blogEvery?: BlogEvery; weekNo?: number }) {
  const every: BlogEvery = o.blogEvery ?? (o.blog ? 'weekly' : 'none');
  const weekNo = o.weekNo ?? 0;
  const id = c.id;
  const accounts = await db()`select * from accounts where client_id = ${id} and active and id in ${db()(o.accountIds.concat(0))}`;
  if (!accounts.length && every === 'none') fail(400, 'Choose at least one account or the blog');
  const weekday = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(o.start, i)).filter((d) => o.days.includes(weekday(d)));
  const wanted: { date: string; channel: string; account: any }[] = [];
  for (const date of dates) for (const a of accounts) wanted.push({ date, channel: a.platform, account: a });
  // Daily: a blog on each chosen day. Weekly: one a week. Every two weeks or monthly: only in the matching weeks.
  const blogDates = every === 'daily' ? dates : every === 'weekly' || (every === 'biweekly' && weekNo % 2 === 0) || (every === 'monthly' && weekNo % 4 === 0) ? dates.slice(0, 1) : [];
  for (const date of blogDates) wanted.push({ date, channel: 'blog', account: null });
  const future = wanted.filter((w) => zoned(w.date, o.time, c.timezone).getTime() > Date.now());
  if (!future.length) fail(400, 'All those times are in the past');
  if (future.length > 30) fail(400, 'That is more than 30 posts in a week. Choose fewer days or accounts.');

  const trends = await trendSearch(`${c.profile.market} latest news`);
  const recent = (await db()`select topic from posts where client_id = ${id} order by id desc limit 40`).map((r) => r.topic);
  const slots = future.map((w, i) => ({ id: i, date: w.date, channel: w.channel, account: w.account?.name, owner: w.account?.owner_type, title: w.account?.owner_title, voice: w.account?.voice }));
  const plan = await planWeek(c, slots, trends, recent);
  // Check the whole plan before saving any of it.
  const items = future.map((_, i) => plan.items?.find((x) => Number(x.id) === i && x.topic) ?? incomplete());
  for (const [i, w] of future.entries()) {
    const item = items[i]!;
    await db()`insert into posts (client_id, account_id, channel, scheduled_at, topic, angle, keywords)
      values (${id}, ${w.account?.id ?? null}, ${w.channel}, ${zoned(w.date, o.time, c.timezone)}, ${str(item.topic, 200)}, ${str(item.angle, 600)}, ${db().json(item.keywords ?? [])})`;
  }
  await db()`update clients set trends = ${db().json(trends)} where id = ${id}`;
  return future.length;
}

export async function writePost(client: any, post: any, note: string) {
  const drafts = post.channel === 'blog'
    ? [await writeBlog(client, post, client.trends, note)]
    : await writeVersions(client, post, await getAccount(post.account_id), client.trends, note);
  if (!drafts?.length || drafts.some((d) => !d.body || (post.channel === 'blog' && !d.title))) incomplete();
  await db().begin(async (tx) => {
    await tx`delete from versions where post_id = ${post.id}`;
    for (const d of drafts) {
      const flags = [...((d as any).flags ?? []), ...checks(post.channel, d, post.keywords[0])];
      await tx`insert into versions (post_id, label, content, flags) values (${post.id}, ${str(d.label, 60) || 'Version'}, ${tx.json(d as any)}, ${tx.json(flags)})`;
    }
    await tx`update posts set status = 'review', selected_version_id = null, error = '' where id = ${post.id}`;
  });
  return drafts.length;
}

/** The person the text-led posts are signed by. Without one saved, the company signs with its logo. */
async function signer(client: any) {
  const media = async (id?: string) => (id ? ((await db()`select data from media where id = ${id} and client_id = ${client.id}`)[0]?.data as Buffer | undefined) : undefined);
  const person = client.brand.author ?? {};
  const company = String(client.profile?.company_name || client.name);
  return {
    name: String(person.name || company),
    title: String(person.name ? person.title || company : ''),
    photo: await media(person.name ? person.photo : undefined),
    logo: person.name ? undefined : await media(client.brand.favicon || client.brand.logo),
    brand: await media(client.brand.logo || client.brand.favicon),
    marks: (await Promise.all([...(client.brand.corners?.left ?? []), ...(client.brand.corners?.right ?? [])].map(media))).filter((m): m is Buffer => Boolean(m)),
    company,
    // The brand's own footer: its uploaded strip of partner icons, then how to reach it.
    strip: await media(client.brand.footer_strip),
    contacts: (['web', 'phone', 'email'] as const).map((k) => Object.fromEntries(contactLine(client))[k]).filter(Boolean),
    services: (client.brand.services ?? []) as string[],
    site: String(client.website ?? '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/.*$/, ''),
  };
}

/** The two colours of a technology brand's logo make its LinkedIn theme: a cool one to fill, a warm one to point. */
async function brandTheme(client: any, palette?: { primary?: string; accent?: string }) {
  if (!craft(client).tech) return;
  const found = [...(await brandColours(client)), palette?.primary, palette?.accent].filter((c): c is string => /^#[0-9a-f]{6}$/i.test(c ?? ''));
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const warm = (c: string) => { const [r, , b] = rgb(c); return r > b + 60; };
  const bright = (c: string) => { const [r, g, b] = rgb(c); return 0.299 * r + 0.587 * g + 0.114 * b > 50; };
  return { primary: found.find((c) => !warm(c) && bright(c)) ?? '#1f7ae0', warm: found.find(warm) ?? '#ffa31a', tagline: 'AI Business Growth' };
}

export async function createImage(client: any, brief: string, aspect: string, reference?: { mime: string; data: string }, copy: Copy = {}, report?: { issues: string[] }) {
  const guide = await ensureGuide(client);
  if (lookOf(copy.look)?.text) {
    const data = await drawPoster(copy.look!, copy, { ...(await signer(client)), second: guide.palette?.accent, theme: await brandTheme(client, guide.palette) }, guide.palette?.primary ?? '', aspect);
    const [m] = await db()`insert into media (client_id, mime, data) values (${client.id}, 'image/jpeg', ${data}) returning id`;
    return m.id as string;
  }
  copy = { ...copy, list: lookOf(copy.look)?.list };
  const colours = guide.palette ? [guide.palette.primary, guide.palette.secondary, guide.palette.accent] : await brandColours(client);
  const [ref] = client.brand.style_ref ? await db()`select mime, data from media where id = ${client.brand.style_ref} and client_id = ${client.id}` : [];
  const style = ref ? { mime: ref.mime as string, data: (ref.data as Buffer).toString('base64') } : undefined;
  const detected = await logoTone(client);
  // By default the app prints the words itself, so spelling is exact in every script. 'model' lets the AI draw them.
  const appText = client.brand.text_mode !== 'model' || !!lookOf(copy.look)?.list;
  // The logo is used exactly as it is, so a dark logo needs a light design unless a white version has been uploaded.
  const tones: ('light' | 'dark')[] = craft(client).tech ? ['light'] : detected === 'dark' ? ['dark'] : client.brand.logo_light ? ['dark', 'light'] : ['light'];
  const theme = nextTheme(client.brand.last_theme, tones, copy.variant, tradeOf(client));
  const tone = theme.tone;
  // Each design shows the next thing the business offers, so the picture is always about its own trade.
  const offerings: string[] = client.profile?.offerings ?? [];
  const turn = copy.variant ?? ((Number(String(client.brand.last_theme ?? '').split(':')[2] ?? -1) + 1) || 0);
  copy = { ...copy, serif: theme.serif, subject: offerings.length ? offerings[turn % offerings.length] : undefined };
  if (!client.brand.services?.length && client.profile?.offerings?.length) {
    try {
      const services = await shortServices(client.profile.offerings);
      if (services.length) {
        await db()`update clients set brand = brand || ${db().json({ services })} where id = ${client.id}`;
        client.brand = { ...client.brand, services };
      }
    } catch (e) { console.error('Service labels could not be made:', (e as Error).message); }
  }
  await fillContacts(client).catch((e) => console.error('Contact details could not be read:', (e as Error).message));
  const started = Date.now();
  const prompt = (fixes: string[]) => artPrompt(client, brief, aspect, colours, copy, [
    reference ? 'Feature the product in the attached photo faithfully: keep its shape, colours and labels unchanged.' : '',
    appText ? 'Never draw any logo, emblem, badge or partner mark. Do not write any contact details.' : logoNote(client.brand),
    style || copy.list || copy.festival ? '' : `CREATIVE IDEA FOR THIS DESIGN (required, it sets how the subject is shown and changes from post to post): ${theme.scene}. Make it striking enough to stop someone scrolling, with one clear focal point.`,
    style || copy.list || copy.festival ? '' : `${direction(client)} No clocks, fireworks, lanterns, paper craft or sketches.`,
    !style && tone === 'light' ? 'TIME OF DAY: bright daylight or clear early morning with a pale open sky, even where the scene above says night, midnight, evening or dusk.' : '',
    fixes.length ? `FIX THESE PROBLEMS FROM THE PREVIOUS ATTEMPT: ${fixes.join('; ')}.` : '',
  ], client.brand.text_level === 'detailed', tone, !!style, guide, appText);
  // Outdoor trades use natural colours, so the check must not ask for the brand palette across the picture.
  const judged = outdoors(client) ? { ...guide, palette: undefined } : guide;
  let made = await makeImage(prompt([]), aspect, reference, client.brand.image_model, style);
  let check = await reviewDesign(made, appText ? {} : copy, judged, aspect, industry(client));
  // A design that fails the check is redrawn once, with the problems named. If the redraw is not better, the first one is kept.
  const retries = process.env.IMAGE_REVIEW === 'off' ? 0 : Number(process.env.IMAGE_RETRIES ?? 1);
  for (let i = 0; i < retries && !check.pass && Date.now() - started < Number(process.env.IMAGE_RETRY_WITHIN_MS ?? 130000); i++) {
    try {
      console.log(`Redrawing a design: ${check.issues.join('; ')}`);
      const again = await makeImage(prompt(check.issues), aspect, reference, client.brand.image_model, style);
      const next = await reviewDesign(again, appText ? {} : copy, judged, aspect, industry(client));
      if (next.pass || next.issues.length < check.issues.length) { made = again; check = next; }
    } catch (e) { console.error('Redraw failed, keeping the first design:', (e as Error).message); break; }
  }
  if (!check.pass) report?.issues.push(...check.issues);
  const img = await addBranding(client, made, guide.palette?.primary ?? colours[0] ?? '', guide, appText ? { copy, detailed: client.brand.text_level === 'detailed', tone } : undefined);
  if (img.data.length > 4_000_000) fail(502, 'The image is too large to serve. Try again.');
  const [m] = await db()`insert into media (client_id, mime, data) values (${client.id}, ${img.mime}, ${img.data}) returning id`;
  await db()`update clients set brand = brand || ${db().json({ last_theme: `${theme.id}:${theme.tone}:${turn}` })} where id = ${client.id}`;
  client.brand = { ...client.brand, last_theme: `${theme.id}:${theme.tone}:${turn}` };
  return m.id as string;
}

export async function versionImage(client: any, post: any, v: any, brief: string) {
  const copy = { subline: v.content.subline, support: v.content.support, points: v.content.points, festival: v.content.festival, language: v.content.language, off_offer: v.content.off_offer, variant: Number(v.id) || undefined, headline: v.content.headline || (post.channel === 'blog' ? v.content.title : ''), cta: post.channel === 'blog' ? '' : v.content.cta };
  const report = { issues: [] as string[] };
  const mediaId = await createImage(client, brief, aspectFor(post.channel), undefined, copy, report);
  const flags = [...(v.flags ?? []).filter((f: string) => !f.startsWith('Image: ')), ...report.issues.map((i) => `Image: ${i}`)];
  await db()`update versions set media_id = ${mediaId}, flags = ${db().json(flags)}, content = ${db().json({ ...v.content, image_prompt: brief })} where id = ${v.id}`;
  return mediaId;
}

/** Prepares drafts for next week. It never approves or publishes anything. */
export async function autopilot(budgetMs = 220_000) {
  const stop = Date.now() + budgetMs;
  const done = { planned: 0, written: 0, errors: [] as string[] };
  const clients = await db()`select * from clients where strategy->>'autopilot' = 'true' and mode = 'agency' order by random()`;
  for (const c of clients) {
    try {
      if (Date.now() > stop) break;
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: c.timezone }).format(new Date());
      const nextMonday = addDays(today, 7 - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
      const [{ count }] = await db()`select count(*)::int as count from posts where client_id = ${c.id}
        and scheduled_at >= ${zoned(nextMonday, '00:00', c.timezone)} and scheduled_at < ${zoned(addDays(nextMonday, 7), '00:00', c.timezone)}`;
      if (!count && c.profile.summary) {
        const accounts = await db()`select id from accounts where client_id = ${c.id} and active`;
        done.planned += await planClient(c, { start: nextMonday, time: '10:00', days: [0, 2, 4], accountIds: accounts.map((a) => a.id), blogEvery: c.wp_url ? (BLOG_EVERY.includes(c.strategy?.blog_every) ? c.strategy.blog_every : 'weekly') : 'none', weekNo: Math.floor(Date.parse(nextMonday) / (7 * 864e5)) });
      }
      const [fresh] = await db()`select * from clients where id = ${c.id}`;
      const pending = await db()`select * from posts where client_id = ${c.id} and status = 'planned' and scheduled_at > now() order by scheduled_at`;
      for (const post of pending) {
        if (Date.now() > stop) break;
        try {
          await writePost(fresh, post, '');
          done.written++;
          const [v] = await db()`select * from versions where post_id = ${post.id} order by id limit 1`;
          if (v && Date.now() < stop) await versionImage(fresh, post, v, v.content.image_prompt);
        } catch (e) { done.errors.push(`${c.name}, ${post.topic}: ${(e as Error).message}`); }
      }
    } catch (e) { done.errors.push(`${c.name}: ${(e as Error).message}`); }
  }
  return done;
}

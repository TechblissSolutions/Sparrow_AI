// Credits and Razorpay subscriptions for self-serve workspaces. Agency clients are never charged.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { db } from './db';
import { fail } from './http';

export const KINDS = ['text', 'blog', 'image', 'analyse'] as const;
export type Kind = (typeof KINDS)[number];
export type Pricing = { creditValue: number; markup: number; apiCost: Record<Kind, number>; signupCredits: number };

export async function getPricing(): Promise<Pricing | null> {
  const [row] = await db()`select value from settings where key = 'pricing'`;
  return (row?.value as Pricing) ?? null;
}
/** Credits for one action: your API cost, times your markup, divided by what one credit is worth. */
export const creditCost = (p: Pricing, kind: Kind) => Math.max(1, Math.ceil((p.apiCost[kind] * p.markup) / p.creditValue - 1e-9));
export const costTable = (p: Pricing) => Object.fromEntries(KINDS.map((k) => [k, creditCost(p, k)])) as Record<Kind, number>;

/** Monthly allowance per plan: how many blogs and posts a plan covers. A blank limit means that plan has no allowance for it and credits apply. */
export type Quota = { blogs: number | null; posts: number | null };
export async function quotas(): Promise<Record<string, Quota>> {
  const [r] = await db()`select value from settings where key = 'plan_quotas'`;
  return (r?.value as Record<string, Quota>) ?? {};
}
export async function setQuota(planId: number, q: Quota) {
  const all = await quotas();
  all[String(planId)] = q;
  await db()`insert into settings (key, value) values ('plan_quotas', ${db().json(all as any)}) on conflict (key) do update set value = excluded.value`;
}
const bucket = (reason: string): 'blogs' | 'posts' | null => (reason.startsWith('Blog:') ? 'blogs' : reason.startsWith('Writing:') || reason === 'Studio designs' ? 'posts' : null);

/** Blogs and posts used this month. Rewriting the same topic does not count twice, and failed jobs are given back. */
export async function usage(clientId: number) {
  const rows = await db()`select reason, count(*)::int as n from ledger where client_id = ${clientId} and created_at >= date_trunc('month', now()) and delta <= 0
    and (reason like 'Blog:%' or reason like 'Writing:%' or reason = 'Studio designs' or reason like 'Refund: Blog:%' or reason like 'Refund: Writing:%' or reason = 'Refund: Studio designs') group by reason`;
  const net = new Map<string, number>();
  for (const r of rows) { const base = r.reason.replace(/^Refund: /, ''); net.set(base, (net.get(base) ?? 0) + (r.reason.startsWith('Refund: ') ? -r.n : r.n)); }
  const used = { blogs: 0, posts: 0 };
  for (const [reason, n] of net) { const b = bucket(reason); if (b && n > 0) used[b] += reason === 'Studio designs' ? n : 1; }
  return { used, net };
}

export async function addCredits(clientId: number, delta: number, reason: string, ref: string | null = null) {
  return db().begin(async (tx) => {
    const rows = await tx`insert into ledger (client_id, delta, reason, ref) values (${clientId}, ${delta}, ${reason}, ${ref}) on conflict (ref) do nothing returning id`;
    if (!rows.length) return false; // this payment was already counted
    await tx`update clients set credits = greatest(0, credits + ${delta}) where id = ${clientId}`;
    return true;
  });
}

/** Takes the credits first, and gives them back if the work fails. */
export async function charge<T>(client: any, kind: Kind, reason: string, job: () => Promise<T>): Promise<T> {
  if (client.mode !== 'diy') return job();
  // Blogs and posts covered by the plan's monthly allowance use no credits, and stop at the limit.
  const b = bucket(reason);
  if (b) {
    const [c] = await db()`select plan_id, sub_status from clients where id = ${client.id}`;
    const limit = c?.plan_id && c.sub_status === 'active' ? (await quotas())[String(c.plan_id)]?.[b] : null;
    if (limit !== null && limit !== undefined) {
      const { used, net } = await usage(client.id);
      if (used[b] >= limit && !((net.get(reason) ?? 0) > 0 && reason !== 'Studio designs')) fail(402, `Your plan includes ${limit} ${b} a month and you have used them. Upgrade under Plan & credits.`);
      await db()`insert into ledger (client_id, delta, reason) values (${client.id}, 0, ${reason})`;
      try { return await job(); }
      catch (e) { await db()`insert into ledger (client_id, delta, reason) values (${client.id}, 0, ${`Refund: ${reason}`})`; throw e; }
    }
  }
  const pricing = (await getPricing()) ?? fail(503, 'Credits are not set up yet. Please contact support.');
  const cost = creditCost(pricing!, kind);
  const taken = await db()`update clients set credits = credits - ${cost} where id = ${client.id} and credits >= ${cost} returning id`;
  if (!taken.length) fail(402, `This needs ${cost} credit(s). Choose a plan under Plan & credits.`);
  await db()`insert into ledger (client_id, delta, reason) values (${client.id}, ${-cost}, ${reason})`;
  try { return await job(); }
  catch (e) { await addCredits(client.id, cost, `Refund: ${reason}`); throw e; }
}

export async function razorpay(path: string, body?: object) {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!id || !secret) fail(503, 'Payments are not set up yet');
  const res = await fetch(`${process.env.RAZORPAY_BASE_URL || 'https://api.razorpay.com/v1'}${path}`, {
    method: 'POST',
    headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) fail(502, `Payment service error: ${data?.error?.description ?? res.status}`);
  return data;
}

/** Razorpay webhook. Credits are granted only here, from a signed "charged" event. */
export async function razorpayWebhook(raw: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) fail(503, 'Webhook secret is not set');
  const want = createHmac('sha256', secret!).update(raw).digest('hex');
  if (signature.length !== want.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(want))) fail(401, 'Bad signature');
  const event = JSON.parse(raw);
  const sub = event.payload?.subscription?.entity;
  if (!sub?.id) return { ok: true };
  const [client] = await db()`select * from clients where id = ${Number(sub.notes?.client_id) || 0} and mode = 'diy'`;
  if (!client) return { ok: true };
  if (event.event === 'subscription.charged') {
    const [plan] = await db()`select * from plans where razorpay_plan_id = ${String(sub.plan_id)}`;
    const payment = event.payload?.payment?.entity?.id;
    if (!plan || !payment) return { ok: true };
    await addCredits(client.id, plan.credits, `${plan.name} subscription`, `rzp:${payment}`);
    await db()`update clients set sub_id = ${sub.id}, sub_status = 'active', plan_id = ${plan.id} where id = ${client.id}`;
  } else if (['subscription.cancelled', 'subscription.halted', 'subscription.completed', 'subscription.paused'].includes(event.event) && client.sub_id === sub.id) {
    await db()`update clients set sub_status = ${event.event.split('.')[1]} where id = ${client.id}`;
  }
  return { ok: true };
}

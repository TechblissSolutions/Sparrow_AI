'use client';
import { ask } from './dialog';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

const KIND: Record<string, string> = { text: 'Writing, planning or chat', blog: 'Blog or campaign pack', image: 'One image', analyse: 'Business analysis' };
const buys = (credits: number, costs: any) => costs ? (['image', 'text', 'blog'] as const).filter((k) => costs[k] > 0).map((k) => `${Math.floor(credits / costs[k])} ${k === 'image' ? 'images' : k === 'text' ? 'posts or plans' : 'blogs'}`).join(' · ') : '';
const allowance = (q: any) => q ? [q.blogs !== null && q.blogs !== undefined ? `${q.blogs} blogs` : '', q.posts !== null && q.posts !== undefined ? `${q.posts} posts` : ''].filter(Boolean).join(' + ') : '';
const values = (f: HTMLFormElement) => Object.fromEntries(new FormData(f));

function useBilling() {
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api('billing').then(setData).catch((e) => setMsg(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const run = async (job: () => Promise<any>, done = 'Saved') => {
    try { const r = await job(); await load(); setMsg(r?.warning || done); } catch (e) { setMsg((e as Error).message); }
  };
  return { data, msg, run };
}

/** Admin: what one action costs you, what you charge, and the subscription plans. */
export function PricingAdmin() {
  const { data, msg, run } = useBilling();
  if (!data) return <p className="muted">{msg || 'Loading…'}</p>;
  const p = data.pricing;
  const input = (name: string, label: string, value: unknown) => <label key={name}>{label}<input name={name} type="number" step="any" min="0" required defaultValue={value as number | undefined} /></label>;
  return (
    <>
      {msg && <div className="notice" role="status">{msg}</div>}
      <form className="card" onSubmit={(e) => { e.preventDefault(); const f = values(e.currentTarget); run(() => api('pricing', 'POST', f)); }}>
        <h2>Credit pricing</h2>
        <div className="muted">Enter your average API cost per action from your Gemini billing. Sign-ups stay closed until this is saved.</div>
        <div className="grid">
          {Object.entries(KIND).map(([k, label]) => input(k, `${label}: your API cost (₹)`, p?.apiCost[k]))}
          {input('creditValue', 'Value of 1 credit (₹)', p?.creditValue)}
          {input('markup', 'Markup (2 means twice your cost)', p?.markup)}
          {input('signupCredits', 'Free credits on sign-up', p?.signupCredits)}
        </div>
        <button className="primary" style={{ marginTop: 12 }}>Save pricing</button>
        {data.costs && <p>{Object.entries(KIND).map(([k, label]) => <span className="tag" key={k}>{label}: {data.costs[k]} credit(s)</span>)}</p>}
      </form>
      <form className="card" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = values(form); run(async () => { await api('plans', 'POST', f); form.reset(); }, 'Plan created'); }}>
        <h2>Monthly plans</h2>
        {!data.payments && <div className="muted">Razorpay keys are not set yet. You can still create plans now; they go live with Razorpay when the keys are added and someone subscribes.</div>}
        <div className="grid">
          <label>Plan name<input name="name" required /></label>
          <label>Price per month (₹)<input name="price_inr" type="number" min="1" required /></label>
          <label>Credits per month (images, chat, analysis)<input name="credits" type="number" min="1" required /></label>
          <label>Blogs per month<input name="blogs" type="number" min="0" placeholder="e.g. 4. Daily is 30. Blank = use credits" /></label>
          <label>Posts per month<input name="posts" type="number" min="0" placeholder="e.g. 10. Daily is 30. Blank = use credits" /></label>
        </div>
        <button className="primary" style={{ marginTop: 12 }}>Create plan</button>
      </form>
      <div className="grid">
        {data.plans.map((x: any) => (
          <div className="card" key={x.id}><h2>{x.name}</h2><p>₹{x.price_inr} a month · {x.credits} credits</p>
            <div className="muted">{allowance(x.quota) ? `Includes ${allowance(x.quota)} a month` : `No blog or post allowance. About ${buys(x.credits, data.costs)}`}</div>
            <form onSubmit={(e) => { e.preventDefault(); const f = values(e.currentTarget); run(() => api(`plans/${x.id}/quota`, 'POST', f), 'Allowance saved'); }}>
              <div className="grid2"><label>Blogs / month<input name="blogs" type="number" min="0" defaultValue={x.quota?.blogs ?? ''} /></label><label>Posts / month<input name="posts" type="number" min="0" defaultValue={x.quota?.posts ?? ''} /></label></div>
              <div className="row" style={{ marginTop: 8 }}><button className="primary">Save allowance</button><button type="button" onClick={async () => await ask('Stop offering this plan?', { ok: 'Stop offering', danger: true }) && run(() => api(`plans/${x.id}`, 'DELETE'), 'Plan removed')}>Stop offering</button></div>
            </form></div>
        ))}
      </div>
    </>
  );
}

/** DIY customer: balance, plans and usage. */
export function PlanAndCredits({ client }: { client: any }) {
  const { data, msg, run } = useBilling();
  if (!data) return <p className="muted">{msg || 'Loading…'}</p>;
  const active = client.sub_status === 'active';
  return (
    <>
      {msg && <div className="notice" role="status">{msg}</div>}
      <div className="card row between">
        <div><h2>{client.credits} credits</h2><div className="muted">Subscription: {active ? 'active' : client.sub_status}. Publishing needs an active subscription.</div></div>
        {active && <button onClick={async () => await ask('Cancel at the end of this billing cycle?', { ok: 'Cancel plan', cancel: 'Keep plan', danger: true }) && run(() => api('unsubscribe', 'POST'))}>Cancel subscription</button>}
      </div>
      {data.mine?.quota && <div className="card"><h2>This month on {data.mine.name}</h2>
        {(['blogs', 'posts'] as const).filter((k) => data.mine.quota[k] !== null && data.mine.quota[k] !== undefined).map((k) => <div key={k} className="bar"><span>{k}</span><i><em style={{ width: `${Math.min(100, (data.used[k] / Math.max(1, data.mine.quota[k])) * 100)}%` }} /></i><b>{data.used[k]}/{data.mine.quota[k]}</b></div>)}
        <div className="muted">Blogs and posts inside your allowance use no credits. The allowance renews each calendar month.</div></div>}
      <div className="grid" style={{ marginBottom: 16 }}>
        {data.plans.map((x: any) => (
          <div className="card" key={x.id}><h2>{x.name}</h2><p>₹{x.price_inr} a month · {x.credits} credits</p>
            {allowance(x.quota) ? <div><span className="tag approved">{allowance(x.quota)} a month</span><div className="muted">Plus {x.credits} credits for images and more</div></div> : buys(x.credits, data.costs) && <div className="muted">About {buys(x.credits, data.costs)}</div>}
            <button className="primary" disabled={active || !data.payments} onClick={() => run(async () => { const r = await api('subscribe', 'POST', { plan_id: x.id }); location.href = r.url; }, 'Opening the payment page')}>Subscribe</button></div>
        ))}
        {!data.plans.length && <p className="muted">Plans will appear here soon.</p>}
      </div>
      {data.costs && <div className="card"><h2>What actions cost</h2>{Object.entries(KIND).map(([k, label]) => <span className="tag" key={k}>{label}: {data.costs[k]}</span>)}</div>}
      <div className="card"><h2>Recent usage</h2>
        <table><tbody>{data.ledger.map((l: any, i: number) => <tr key={i}><td>{new Date(l.created_at).toLocaleDateString('en-IN')}</td><td>{l.reason}</td><td>{l.delta > 0 ? `+${l.delta}` : l.delta}</td></tr>)}</tbody></table>
        {!data.ledger.length && <p className="muted">Nothing yet.</p>}
      </div>
    </>
  );
}

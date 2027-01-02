'use client';
import { ask, askText } from './dialog';
import Reel from './Reel';
import { view } from './viewer';
import Icon from './Icon';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, jobSignal } from './api';
import { BrandDna, Chat, Overview, Studio } from './Extras';
import { Waiting } from './Waiting';
import { PlanAndCredits } from './Billing';

type Run = (label: string, job: () => Promise<unknown>) => Promise<void>;
type Props = { data: any; admin: boolean; run: Run; busy: boolean };

const STATUS: Record<string, string> = {
  planned: 'Planned', review: 'Ready for review', changes: 'Changes requested', approved: 'Approved',
  scheduling: 'Scheduling', scheduled: 'Scheduled', failed: 'Needs attention',
};
const PACK_LABELS: Record<string, string> = { ads: 'Ad copy', email: 'Email sequence', messages: 'WhatsApp and SMS', website: 'Website copy', video: 'Video scripts' };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const parts = (iso: string, tz: string) => {
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d),
    time: new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(d),
  };
};
const shift = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const monday = (date: string) => shift(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
const pretty = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const field = (f: HTMLFormElement) => Object.fromEntries(new FormData(f)) as Record<string, string>;

export default function Workspace({ id, admin }: { id: number; admin: boolean }) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState('Home');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [hide, setHide] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const [preset, setPreset] = useState('');
  const load = useCallback(async () => setData(await api(`clients/${id}`)), [id]);
  useEffect(() => {
    const note = new URLSearchParams(location.search).get('note'); // set after returning from LinkedIn or Meta
    if (note) { setTab('Accounts'); history.replaceState(null, '', location.pathname); }
    load().then(() => note && setMsg(note)).catch((e) => setMsg(e.message));
  }, [load]);

  const run: Run = async (label, job) => {
    const ctl = new AbortController(); stop.current = ctl; jobSignal.current = ctl.signal;
    setBusy(true); setStartedAt(Date.now()); setHide(false); setMsg(`${label}…`);
    try { const r: any = await job(); await load(); setMsg(r?.warning || `${label}: done`); }
    catch (e) {
      await load().catch(() => {});
      setMsg(ctl.signal.aborted ? `${label}: stopped. The server may still finish what it had started; it will show up here when it does.` : (e as Error).message);
    }
    finally { setBusy(false); if (stop.current === ctl) { stop.current = null; jobSignal.current = null; } }
  };

  if (!data) return <div className="wrap">{msg ? <div className="card"><p>{msg}</p><button className="primary" onClick={() => { setMsg(''); load().catch((e) => setMsg(e.message)); }}>Try again</button></div> : 'Loading…'}</div>;
  const diy = data.client.mode === 'diy';
  const manage = admin || diy; // DIY customers run their own workspace
  const tabs = ['Home', 'Calendar', 'Studio', 'Chat', 'Brand DNA', 'Accounts', 'Business & keywords', 'Campaign packs', ...(manage ? ['Settings'] : []), ...(diy && !admin ? ['Plan & credits'] : [])];
  const props = { data, admin: manage, run, busy };
  return (
    <main className="shell">
      <aside>
      <h1>{(data.client.brand.logo || data.client.brand.favicon) && <img className="mark" src={`/api/media/${data.client.brand.logo || data.client.brand.favicon}`} alt="" />}{data.client.name}</h1>
      {diy && <span className="tag approved">{data.client.credits} credits</span>}
      <div className="muted">{[data.client.website, `Times shown in ${data.client.timezone}`].filter(Boolean).join(' · ')}</div>
      <nav className="tabs" role="tablist">
        {tabs.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}><Icon name={t} />{t}</button>)}
      </nav>
      {busy && hide && <button className="working-chip" onClick={() => setHide(false)}>● Working: {msg.replace(/…$/, '')} · show</button>}
      </aside>
      {busy && <Waiting label={msg} startedAt={startedAt} hidden={hide} setHidden={setHide} onStop={() => stop.current?.abort()} />}
      <section className="stage" key={tab}>
      {msg && !busy && <div className="notice" role="status" key={msg}><span>{msg}</span><button aria-label="Dismiss" onClick={() => setMsg('')}>×</button></div>}
      {tab === 'Home' && <Overview {...props} go={setTab} start={(k: string) => { setPreset(k); setTab(k === 'plan' ? 'Calendar' : 'Studio'); }} />}
      {tab === 'Studio' && <Studio {...props} preset={preset} />}
      {tab === 'Chat' && <Chat {...props} />}
      {tab === 'Brand DNA' && <BrandDna {...props} />}
      {tab === 'Calendar' && <Calendar {...props} />}
      {tab === 'Accounts' && <Accounts {...props} />}
      {tab === 'Business & keywords' && <Business {...props} />}
      {tab === 'Campaign packs' && <Packs {...props} />}
      {tab === 'Settings' && manage && <Settings {...props} agency={admin && !diy} />}
      {tab === 'Settings' && admin && diy && <DiyAdmin {...props} />}
      {tab === 'Plan & credits' && <PlanAndCredits client={data.client} />}
      </section>
    </main>
  );
}

function Calendar({ data, admin, run, busy }: Props) {
  const tz = data.client.timezone;
  const today = parts(new Date().toISOString(), tz).date;
  const first = data.posts.find((p: any) => parts(p.scheduled_at, tz).date >= today);
  const [week, setWeek] = useState(monday(first ? parts(first.scheduled_at, tz).date : today));
  const [open, setOpen] = useState<number | null>(null);
  const [planning, setPlanning] = useState(false);
  // The picture shown on a calendar entry: the approved design, or the first one written.
  const art = (p: any) => {
    const mine = data.versions.filter((v: any) => v.post_id === p.id && v.media_id);
    return (mine.find((v: any) => v.id === p.selected_version_id) ?? mine[0])?.media_id;
  };
  const [clearing, setClearing] = useState(false);
  const [clearDay, setClearDay] = useState(today);
  const clear = async (scope: 'day' | 'week' | 'all', what: string) => await ask(`Remove all unscheduled posts ${what}? This cannot be undone.`, { title: 'Reset calendar', ok: 'Remove posts', danger: true })
    && run('Clearing the calendar', () => api(`clients/${data.client.id}/calendar-reset`, 'POST', { scope, date: scope === 'week' ? week : clearDay }));
  const post = data.posts.find((p: any) => p.id === open);
  const active = data.accounts.filter((a: any) => a.active);
  const pending = data.posts.filter((p: any) => p.status === 'planned' || p.status === 'changes');
  const review = data.posts.filter((p: any) => p.status === 'review');
  const approved = data.posts.filter((p: any) => p.status === 'approved');

  // One request per post and per image keeps each call inside the hosting time limit.
  const writeAll = () => run('Writing posts and images', async () => {
    const failures: string[] = [];
    for (const p of pending) {
      try {
        await api(`posts/${p.id}/write`, 'POST');
        const fresh = await api(`clients/${data.client.id}`);
        for (const v of fresh.versions.filter((v: any) => v.post_id === p.id)) await api(`versions/${v.id}/image`, 'POST');
      } catch (e) { failures.push(`${p.topic}: ${(e as Error).message}`); }
    }
    if (failures.length) throw new Error(`${failures.length} failed. ${failures[0]}`);
  });

  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}>
        <div className="row">
          <button onClick={() => setWeek(shift(week, -7))} aria-label="Previous week">←</button>
          <strong>{pretty(week)} – {pretty(shift(week, 6))}</strong>
          <button onClick={() => setWeek(shift(week, 7))} aria-label="Next week">→</button>
          <span className="muted">{review.length} to review · {approved.length} approved</span>
        </div>
        <div className="row">
          {approved.length > 0 && <button disabled={busy} onClick={async () => await ask(`Schedule ${approved.length} approved post(s) for publishing?`, { ok: 'Schedule' }) && run('Scheduling approved posts', async () => {
            for (const p of approved) await api(`posts/${p.id}/schedule`, 'POST');
          })}>Schedule all approved</button>}
          {admin && pending.length > 0 && <button disabled={busy} onClick={writeAll}>Write {pending.length} pending with images</button>}
          {admin && <button onClick={() => setClearing(!clearing)}>Reset calendar</button>}
          {admin && <button className="primary" onClick={() => setPlanning(!planning)}>Plan content</button>}
        </div>
      </div>

      {clearing && admin && (
        <div className="card">
          <h3>Reset calendar</h3>
          <div className="muted">Removes planned, review and approved posts. Scheduled and published posts stay.</div>
          <div className="row" style={{ marginTop: 10 }}>
            <input type="date" value={clearDay} onChange={(e) => setClearDay(e.target.value)} aria-label="Day to clear" style={{ width: 'auto' }} />
            <button disabled={busy || !clearDay} onClick={() => clear('day', `on ${pretty(clearDay)}`)}>Clear this day</button>
            <button disabled={busy} onClick={() => clear('week', `in the week of ${pretty(week)}`)}>Clear week shown</button>
            <button disabled={busy} onClick={() => clear('all', 'in the whole calendar')}>Clear everything</button>
          </div>
        </div>
      )}

      {planning && admin && (
        <form className="card" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const start = String(f.get('start'));
          const weeks = Number(f.get('weeks'));
          run(weeks > 1 ? 'Planning the month' : 'Planning the week', async () => {
            for (let w = 0; w < weeks; w++) {
              await api(`clients/${data.client.id}/plan`, 'POST', {
                start: shift(start, w * 7), time: f.get('time'), days: f.getAll('day').map(Number), account_ids: f.getAll('account').map(Number),
                blog_every: f.get('blog_every'), week_no: Math.floor(Date.parse(`${shift(start, w * 7)}T00:00:00Z`) / (7 * 864e5)), remember: f.has('remember'),
              });
            }
            setWeek(monday(start)); setPlanning(false);
          });
        }}>
          <div className="grid">
            <label>Week starting<input type="date" name="start" required defaultValue={shift(monday(today), 7)} /></label>
            <label>Publish time<input type="time" name="time" defaultValue="10:00" required /></label>
            <label>How far<select name="weeks"><option value="1">One week</option><option value="2">Two weeks</option><option value="4">Four weeks</option><option value="8">Eight weeks</option></select></label>
          </div>
          <label>Days</label>
          <div className="checks">{DAYS.map((d, i) => <label key={d}><input type="checkbox" name="day" value={i} defaultChecked={i < 5} />{d}</label>)}</div>
          <label>Channels</label>
          <div className="checks">
            {active.map((a: any) => <label key={a.id}><input type="checkbox" name="account" value={a.id} defaultChecked />{a.platform}: {a.name}</label>)}
          </div>
          <div className="grid">
            <label>Blog frequency<select name="blog_every" defaultValue={data.client.strategy?.blog_every ?? 'weekly'}><option value="none">No blogs</option><option value="daily">Daily (on each chosen day)</option><option value="weekly">Weekly</option><option value="biweekly">Every 2 weeks</option><option value="monthly">Monthly</option></select></label>
          </div>
          <label className="checks"><input type="checkbox" name="remember" defaultChecked />Use this blog frequency for autopilot too</label>
          <button className="primary" disabled={busy}>Create calendar</button>
        </form>
      )}

      <div className="cal">
        {DAYS.map((d, i) => {
          const date = shift(week, i);
          const items = data.posts.filter((p: any) => parts(p.scheduled_at, tz).date === date);
          return (
            <section className={`day ${date === today ? 'today' : ''}`} key={d}>
              <header>{d} {pretty(date)}</header>
              {items.map((p: any) => (
                <button className={`item ch-${p.channel}`} key={p.id} onClick={() => setOpen(p.id)} aria-pressed={open === p.id}>
                  {art(p) && <img src={`/api/media/${art(p)}`} alt="" loading="lazy" />}
                  <b><Icon name={p.channel} size={14} />{p.channel} <time>{parts(p.scheduled_at, tz).time}</time></b>
                  <em>{p.topic}</em><span className={`tag ${p.status}`}>{STATUS[p.status]}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
      {!data.posts.length && <p className="muted">{admin ? 'No content yet. Analyse the business, connect accounts, then plan a week.' : 'Your content calendar will appear here once your team prepares it.'}</p>}
      {post && <Post key={post.id} post={post} data={data} admin={admin} run={run} busy={busy} close={() => setOpen(null)} />}
    </>
  );
}

function Post({ post, data, admin, run, busy, close }: Props & { post: any; close: () => void }) {
  const tz = data.client.timezone;
  const when = parts(post.scheduled_at, tz);
  const account = data.accounts.find((a: any) => a.id === post.account_id);
  const versions = data.versions.filter((v: any) => v.post_id === post.id);
  const locked = ['scheduling', 'scheduled'].includes(post.status);
  const [note, setNote] = useState('');
  return (
    <section className="card" style={{ marginTop: 16 }}>
      <div className="row between"><h2>{post.topic}</h2><button onClick={close}>Close</button></div>
      <div className="muted">{post.channel}{account ? ` · ${account.name}` : ''} · {pretty(when.date)}, {when.time} · <span className={`tag ${post.status}`}>{STATUS[post.status]}</span></div>
      <p>{post.angle}</p>
      <div>{post.keywords.map((k: string) => <span className="tag" key={k}>{k}</span>)}</div>
      {post.client_note && <div className="flag">Requested change: {post.client_note}</div>}
      {post.error && <div className="flag">{post.error}</div>}
      {post.external_id === 'queued' && <p>Queued. Sparrow AI publishes it at the scheduled time. {admin && <button disabled={busy} onClick={() => run('Cancelling', () => api(`posts/${post.id}/unschedule`, 'POST'))}>Cancel scheduling</button>}</p>}
      {post.external_url && <p><a href={post.external_url} target="_blank" rel="noreferrer">Open the post preview</a></p>}

      <div className="versions" style={{ marginTop: 12 }}>
        {versions.map((v: any) => <Version key={v.id} v={v} client={data.client} post={post} admin={admin} run={run} busy={busy} locked={locked} />)}
      </div>
      {!versions.length && <p className="muted">Versions are not written yet.</p>}

      {!locked && (
        <>
          {versions.length > 0 && <>
            <label htmlFor="note">Ask for changes</label>
            <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should be different?" />
          </>}
          <div className="row" style={{ marginTop: 8 }}>
            {versions.length > 0 && <button disabled={busy || !note.trim()} onClick={() => run('Sending your change request', async () => { await api(`posts/${post.id}/changes`, 'POST', { note }); setNote(''); })}>Send change request</button>}
            {admin && <button disabled={busy} onClick={() => run('Writing versions', () => api(`posts/${post.id}/write`, 'POST', { note }))}>{versions.length ? 'Rewrite versions' : 'Write versions'}</button>}
            {['approved', 'failed'].includes(post.status) && post.selected_version_id && (
              <button className="primary" disabled={busy} onClick={async () => await ask('Schedule the approved version for publishing?', { ok: 'Schedule' }) && run('Scheduling', () => api(`posts/${post.id}/schedule`, 'POST'))}>Schedule for publishing</button>
            )}
          </div>
          {admin && (
            <form className="row" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); const f = field(e.currentTarget); run('Moving the post', () => api(`posts/${post.id}`, 'PATCH', f)); }}>
              <input style={{ width: 170 }} type="date" name="date" defaultValue={when.date} aria-label="Date" />
              <input style={{ width: 130 }} type="time" name="time" defaultValue={when.time} aria-label="Time" />
              <button disabled={busy}>Move</button>
              <button type="button" disabled={busy} onClick={async () => await ask('Delete this post?', { ok: 'Delete', danger: true }) && run('Deleting', async () => { await api(`posts/${post.id}`, 'DELETE'); close(); })}>Delete</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}

function Version({ v, client, post, admin, run, busy, locked }: { v: any; client: any; post: any; admin: boolean; run: Run; busy: boolean; locked: boolean }) {
  const [edit, setEdit] = useState(false);
  const chosen = post.selected_version_id === v.id;
  const c = v.content;
  return (
    <article className={`version${chosen ? ' chosen' : ''}`}>
      <div className="row between"><h3>{v.label}</h3>{chosen && <span className="tag approved">Selected</span>}</div>
      {v.media_id && <button type="button" className="zoomable" title="View full size" onClick={() => view(`/api/media/${v.media_id}`, c.title ?? 'Design', `design-${v.id}.png`)}><img src={`/api/media/${v.media_id}`} alt={c.image_prompt} /></button>}
      {v.media_id && <Reel media={v.media_id} name={`reel-${v.id}`} copy={c} brand={{ name: client.name, site: client.website, logo: client.brand.logo || client.brand.favicon }} />}
      {edit ? (
        <form onSubmit={(e) => { e.preventDefault(); const f = field(e.currentTarget); run('Saving', async () => { await api(`versions/${v.id}`, 'PATCH', f); setEdit(false); }); }}>
          {post.channel === 'blog' && <input name="title" defaultValue={c.title} aria-label="Title" />}
          <textarea name="body" defaultValue={c.body} rows={14} aria-label="Post text" />
          <div className="row"><button className="primary" disabled={busy}>Save</button><button type="button" onClick={() => setEdit(false)}>Cancel</button></div>
        </form>
      ) : (
        <>
          {c.title && <strong>{c.title}</strong>}
          <div className="copy">{c.body}</div>
          {c.cta && <div className="muted">CTA: {c.cta}</div>}
          <div className="muted">{(c.hashtags ?? []).map((h: string) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}</div>
        </>
      )}
      {v.flags.map((f: string) => <div className="flag" key={f}>{f}</div>)}
      {!locked && !edit && (
        <div className="row" style={{ marginTop: 10 }}>
          <button className="primary" disabled={busy || chosen} onClick={() => run('Approving', () => api(`posts/${post.id}/approve`, 'POST', { version_id: v.id }))}>{chosen ? 'Approved' : 'Approve this version'}</button>
          <button onClick={() => setEdit(true)}>Edit text</button>
          {admin && <button disabled={busy} onClick={async () => {
            const prompt_ = await askText('Describe the image you want', c.image_prompt, { rows: 5, title: 'Image brief', ok: 'Create image' });
            if (prompt_ !== null) run('Creating the image', () => api(`versions/${v.id}/image`, 'POST', { prompt: prompt_ }));
          }}>{v.media_id ? 'New image' : 'Add image'}</button>}
        </div>
      )}
    </article>
  );
}

function Accounts({ data, run, busy, admin }: Props) {
  const c = data.client;
  const diy = c.mode === 'diy';
  return (
    <>
      <div className="card row between">
        <div><h2>Direct connection</h2><div className="muted">Sign in on LinkedIn or Facebook and approve access. No other software is needed.</div></div>
        <div className="row">
          {data.networks.linkedin ? <a className="btn" href={`/api/oauth/linkedin/start?client=${c.id}`}>Connect LinkedIn profile</a> : <span className="muted">LinkedIn is not set up yet</span>}
          {data.networks.meta ? <a className="btn" href={`/api/oauth/meta/start?client=${c.id}`}>Connect Facebook & Instagram</a> : <span className="muted">Facebook and Instagram are not set up yet</span>}
        </div>
      </div>
      {diy && <div className="card"><h2>Website</h2><div className="muted">Add your website and WordPress details under Settings to publish blogs.</div></div>}
      {!diy && <div className="card row between">
        <div><h2>Social accounts</h2><div className="muted">Connect your accounts, then refresh this list. Your passwords are never entered here.</div></div>
        <div className="row">
          {c.connect_url
            ? <a className="btn" href={c.connect_url} target="_blank" rel="noreferrer">Connect an account</a>
            : <span className="muted">{admin ? 'Add the connect link in Settings' : 'Ask your account manager for the connect link'}</span>}
          <button className="primary" disabled={busy} onClick={() => run('Refreshing accounts', () => api(`clients/${c.id}/sync-accounts`, 'POST'))}>Refresh list</button>
        </div>
      </div>}
      {data.accounts.filter((a: any) => a.active).map((a: any) => (
        <form className="card" key={a.id} onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = field(form);
          const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
          run('Studying the writing style', () => (async () => api(`accounts/${a.id}`, 'POST', {
            owner_type: f.owner_type, owner_title: f.owner_title, owner_industry: f.owner_industry, past_posts: file ? await file.text() : f.past_posts,
          }))());
        }}>
          <h3>{a.name} <span className="tag">{a.platform}</span><span className="tag">{a.past_count} past posts</span>{a.provider === 'direct' && <>
            <span className="tag approved">Direct{a.token_expires ? `, until ${new Date(a.token_expires).toLocaleDateString('en-IN')}` : ''}</span>
            <button type="button" disabled={busy} onClick={async () => await ask('Disconnect this account?', { ok: 'Disconnect', danger: true }) && run('Disconnecting', () => api(`accounts/${a.id}`, 'DELETE'))}>Disconnect</button></>}</h3>
          <div className="grid">
            <label>Who does this account belong to?
              <select name="owner_type" defaultValue={a.owner_type === 'unknown' ? '' : a.owner_type}>
                <option value="">Detect from job title</option><option value="company">The company</option>
                <option value="cxo">A founder or CXO</option><option value="employee">An employee</option>
              </select>
            </label>
            <label>Owner&apos;s job title<input name="owner_title" defaultValue={a.owner_title} placeholder="Founder and CEO, CTO, Head of Sales" /></label>
            <label>Industry<input name="owner_industry" defaultValue={a.voice?.persona?.industry ?? ''} placeholder="e.g. SaaS, hospital, real estate" /></label>
          </div>
          <p className="muted">Posts are written at this profile&apos;s level: a CXO gets point-of-view posts, a tech leader gets technical depth, a non-tech leader gets their own industry&apos;s issues.</p>
          <label>Past posts (paste 5 to 20, with a line of --- between them)<textarea name="past_posts" /></label>
          <label>Or upload the LinkedIn data export file (Shares.csv)<input type="file" name="file" accept=".csv,.txt" /></label>
          {a.voice.summary && <p><strong>Writing style:</strong> {a.voice.summary} <span className="muted">Topics: {(a.voice.topics ?? []).join(', ')}</span></p>}
          <button disabled={busy} style={{ marginTop: 10 }}>Save and analyse</button>
        </form>
      ))}
      {!data.accounts.some((a: any) => a.active) && <p className="muted">No accounts connected yet.</p>}
    </>
  );
}

function Business({ data, admin, run, busy }: Props) {
  const c = data.client;
  const p = c.profile;
  return (
    <>
      {admin && (
        <form className="card" onSubmit={(e) => { e.preventDefault(); const f = field(e.currentTarget); run('Analysing the business', () => api(`clients/${c.id}/analyse`, 'POST', f)); }}>
          <h2>Analyse the business</h2>
          <label>Business summary (optional if the website says enough)<textarea name="summary" defaultValue={/\[placeholder\]/i.test(p.summary ?? '') ? '' : p.summary} /></label>
          <button className="primary" disabled={busy}>Read website and build keywords</button>
        </form>
      )}
      {p.summary && (
        <div className="card">
          <h2>{p.company_name}</h2><p>{p.summary}</p>
          <p><strong>Audience:</strong> {p.audience}</p><p><strong>Value:</strong> {p.value_proposition}</p>
          <div>{(p.offerings ?? []).map((o: string) => <span className="tag" key={o}>{o}</span>)}</div>
        </div>
      )}
      {c.keywords.length > 0 && (
        <div className="card"><h2>Keywords</h2><table><thead><tr><th>Keyword</th><th>Intent</th><th>Use</th></tr></thead>
          <tbody>{c.keywords.map((k: any) => <tr key={k.keyword}><td>{k.keyword}</td><td>{k.intent}</td><td>{k.use}</td></tr>)}</tbody></table></div>
      )}
      <div className="card"><h2>Current headlines used for planning</h2>
        {c.trends.length ? <ul>{c.trends.map((t: any) => <li key={t.link}><a href={/^https?:/.test(t.link) ? t.link : '#'} target="_blank" rel="noreferrer">{t.title}</a> <span className="muted">{t.date}</span></li>)}</ul> : <p className="muted">No headlines loaded.</p>}
      </div>
    </>
  );
}

function Packs({ data, admin, run, busy }: Props) {
  return (
    <>
      {admin && (
        <form className="card" onSubmit={(e) => { e.preventDefault(); const f = field(e.currentTarget); run('Writing the pack', () => api(`clients/${data.client.id}/packs`, 'POST', f)); }}>
          <div className="grid">
            <label>Type<select name="kind">{Object.entries(PACK_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Extra instructions<input name="note" /></label>
          </div>
          <button className="primary" disabled={busy} style={{ marginTop: 12 }}>Generate</button>
        </form>
      )}
      {data.packs.map((p: any) => (
        <details className="card" key={p.id}><summary><strong>{PACK_LABELS[p.kind]}</strong> <span className="muted">{new Date(p.created_at).toLocaleDateString('en-IN')}</span></summary>
          <div className="copy">{p.body}</div><button onClick={() => navigator.clipboard.writeText(p.body)}>Copy</button></details>
      ))}
      {!data.packs.length && <p className="muted">No packs yet.</p>}
    </>
  );
}

function DiyAdmin({ data, run, busy }: Props) {
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); const f = field(e.currentTarget); run('Updating the subscriber', () => api(`clients/${data.client.id}/credits`, 'POST', f)); }}>
      <h2>Subscriber account</h2>
      <div className="muted">{data.logins.map((l: any) => l.email).join(', ')} · {data.client.credits} credits · subscription {data.client.sub_status}</div>
      <div className="grid">
        <label>Add or remove credits<input name="delta" type="number" defaultValue={0} /></label>
        <label>Publishing access<select name="access"><option value="">Leave as it is</option><option value="on">Switch on (paid outside Razorpay)</option><option value="off">Switch off</option></select></label>
      </div>
      <button className="primary" disabled={busy} style={{ marginTop: 12 }}>Apply</button>
    </form>
  );
}

function Settings({ data, run, busy, agency }: Props & { agency: boolean }) {
  const c = data.client;
  const save = (label: string, body: unknown) => run(label, () => api(`clients/${c.id}`, 'PATCH', body));
  const input = (name: string, label: string, value = '', type = 'text', placeholder = '') =>
    <label key={name}>{label}<input name={name} type={type} defaultValue={value} placeholder={placeholder} autoComplete="off" /></label>;
  const submit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return field(e.currentTarget); };
  return (
    <>
      <form className="card" onSubmit={(e) => { const f = submit(e); save('Saving', {
        name: f.name, website: f.website, timezone: f.timezone, brand: { colours: f.colours.split(',').map((s) => s.trim()).filter(Boolean) },
        strategy: { goal: f.goal, tone: f.tone, style: f.style, notes: f.notes, blog_words: Number(f.blog_words) || 1100, language: f.language, autopilot: f.autopilot === 'on', client_studio: f.client_studio === 'on' },
      }); }}>
        <h2>Client and strategy</h2>
        <div className="grid">
          {input('name', 'Name', c.name)}{input('website', 'Website', c.website)}{input('timezone', 'Timezone', c.timezone)}
          {input('colours', 'Client brand colours', (c.brand.colours ?? []).join(', '), 'text', '#112233, #445566')}
          {input('goal', 'Content goal', c.strategy.goal, 'text', 'Awareness or engagement')}
          {input('tone', 'Brand tone', c.strategy.tone, 'text', 'Professional or friendly')}
          {input('style', 'Writing style', c.strategy.style, 'text', 'Practical, value-first teaching')}
          {input('blog_words', 'Blog length (words)', String(c.strategy.blog_words ?? 1100), 'number')}
        </div>
        <label>Standing instructions<textarea name="notes" defaultValue={c.strategy.notes} /></label>
        <div className="grid">{input('language', 'Content language', c.strategy.language, 'text', 'English')}</div>
        {agency && <div className="checks" style={{ marginTop: 10 }}>
          <label><input type="checkbox" name="autopilot" defaultChecked={c.strategy.autopilot === true} />Autopilot: draft next week automatically (never publishes)</label>
          <label><input type="checkbox" name="client_studio" defaultChecked={c.strategy.client_studio === true} />Client can create in Studio</label>
        </div>}
        <button className="primary" disabled={busy}>Save</button>
      </form>
      <form className="card" onSubmit={(e) => save('Saving connections', submit(e))}>
        <h2>{agency ? 'GoHighLevel and WordPress' : 'Your WordPress website'}</h2>
        <div className="grid">
          {agency && <>{input('ghl_location_id', 'GHL location ID', c.ghl_location_id)}
          {input('ghl_token', `GHL private integration token ${c.has_ghl_token ? '(saved)' : ''}`, '', 'password', c.has_ghl_token ? 'Leave blank to keep' : '')}
          {input('ghl_user_id', 'GHL user ID (post author)', c.ghl_user_id)}
          {input('ghl_calendar_id', 'GHL content calendar ID (optional)', c.ghl_calendar_id)}
          {input('connect_url', 'Social connect link shown to the client', c.connect_url, 'url')}</>}
          {input('wp_url', 'WordPress site address', c.wp_url, 'url')}
          {input('wp_user', 'WordPress user', c.wp_user)}
          {input('wp_pass', `WordPress application password ${c.has_wp_pass ? '(saved)' : ''}`, '', 'password', c.has_wp_pass ? 'Leave blank to keep' : '')}
        </div>
        <button className="primary" disabled={busy} style={{ marginTop: 12 }}>Save connections</button>
      </form>
      {agency && <form className="card" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = field(form); run('Saving the client login', async () => { await api(`clients/${c.id}/logins`, 'POST', f); form.reset(); }); }}>
        <h2>Client login</h2>
        <div className="muted">Existing: {data.logins.map((l: any) => l.email).join(', ') || 'none'}. Reusing an email resets its password.</div>
        <div className="grid">{input('email', 'Email', '', 'email')}{input('password', 'Password (10+ characters)', '', 'password')}</div>
        <button className="primary" disabled={busy} style={{ marginTop: 12 }}>Create or reset</button>
      </form>}
    </>
  );
}

'use client';
import Trending from './Trending';
import { LOOKS } from '@/lib/looks';
import type { Idea } from '@/lib/trends';
import { ask, askText, notify } from './dialog';
import { useState } from 'react';
import { api } from './api';
import { IMAGE_MODELS, STUDIO_LANGUAGES } from '@/lib/models';
import Tilt from './Tilt';
import Icon from './Icon';
import CountUp from './CountUp';
import Occasions from './Occasions';
import Reel from './Reel';
import { view } from './viewer';
import { Fun, Skeletons } from './Waiting';

type Run = (label: string, job: () => Promise<unknown>) => Promise<void>;
type Props = { data: any; admin: boolean; run: Run; busy: boolean };
const fields = (f: HTMLFormElement) => Object.fromEntries(new FormData(f)) as Record<string, string>;
const tomorrow = () => new Date(Date.now() + 864e5).toISOString().slice(0, 10);
const dataUrl = (file: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(file); });
const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const KINDS: { id: string; label: string; hint: string; aspect: string; ph: string }[] = [
  { id: 'linkedin', label: 'LinkedIn post', hint: 'Hook, story and a designed image', aspect: '1:1', ph: 'What should the post say? A lesson, an offer, a customer problem you solve.' },
  { id: 'instagram', label: 'Instagram post', hint: 'Caption, hashtags and a post-ready design', aspect: '4:5', ph: 'The offer, launch or idea. Only include facts that are true.' },
  { id: 'facebook', label: 'Facebook post', hint: 'Friendly post with a creative', aspect: '1:1', ph: 'What do you want people to know or do?' },
  { id: 'festival', label: 'Festival greeting', hint: 'Hindi and other Indian languages', aspect: '1:1', ph: 'Festival or occasion, e.g. Chhath Puja' },
  { id: 'reel', label: 'Reel script', hint: 'Scene-by-scene short video script', aspect: '9:16', ph: 'Topic of the video, e.g. 3 mistakes small businesses make with email' },
  { id: 'whatsapp', label: 'WhatsApp message', hint: 'Broadcast text with a creative', aspect: '1:1', ph: 'Offer or update for your customers' },
  { id: 'email', label: 'Marketing email', hint: 'Subject, preview and body', aspect: '16:9', ph: 'Campaign, offer or announcement' },
  { id: 'ad', label: 'Ad creative', hint: 'Three angles with headlines', aspect: '1:1', ph: 'Product, audience and the one thing to promise' },
];
const FESTIVALS = ['Diwali', 'Holi', 'Eid', 'Raksha Bandhan', 'Navratri', 'Chhath Puja', 'Christmas', 'New Year', 'Independence Day'];

export function Overview({ data, admin, run, busy, go, start }: Props & { go: (tab: string) => void; start: (kind: string) => void }) {
  const posts = data.posts;
  const count = (s: string[]) => posts.filter((p: any) => s.includes(p.status)).length;
  const week = posts.filter((p: any) => { const d = Date.parse(p.scheduled_at) - Date.now(); return d > 0 && d < 7 * 864e5; });
  const channels = [...new Set<string>(posts.map((p: any) => p.channel))];
  const stats: [string, number, string][] = [
    ['Waiting for review', count(['review']), 'Calendar'], ['Approved', count(['approved']), 'Calendar'],
    ['Scheduled', count(['scheduled']), 'Calendar'], ['Studio designs', data.creatives.length, 'Studio'],
  ];
  const b = data.client.brand;
  const steps: [string, boolean, string][] = [
    ['Business analysed', !!data.client.profile?.summary, 'Business & keywords'],
    ['Logo added', !!(b.logo || b.favicon), 'Brand DNA'],
    ['Brand guideline ready', !!b.guide, 'Brand DNA'],
    ['Social account connected', data.accounts.some((a: any) => a.active), 'Accounts'],
    ['First design created', data.creatives.length > 0, 'Studio'],
    ['First calendar planned', posts.length > 0, 'Calendar'],
  ];
  const done = steps.filter((x) => x[1]).length;
  const recent = data.creatives.filter((c: any) => c.media_id).slice(0, 6);
  return (
    <>
      <Occasions data={data} run={run} busy={busy} done={() => go('Studio')} allowed={admin || data.client.mode === 'diy' || data.client.strategy?.client_studio === true} />
      <div className="tiles">
        {[...KINDS, { id: 'plan', label: 'Plan the week', hint: 'Posts and blogs on a calendar' }].map((k) => (
          <Tilt key={k.id}><button className={`tile k-${k.id}`} onClick={() => start(k.id)}><i><Icon name={k.id} size={20} /></i><b>{k.label}</b><span>{k.hint}</span></button></Tilt>
        ))}
      </div>
      <div className="pipeline">
        {stats.map(([label, n, tab]) => <button key={label} onClick={() => go(tab)}><span className="num"><CountUp to={n} /></span><span>{label}</span></button>)}
      </div>
      {recent.length > 0 && <div className="card"><div className="row between"><h2>Recent designs</h2><button onClick={() => go('Studio')}>Open Studio</button></div>
        <div className="strip">{recent.map((c: any) => <button key={c.id} className="thumb" onClick={() => go('Studio')}><img src={`/api/media/${c.media_id}`} alt={c.content.headline ?? 'Design'} /></button>)}</div></div>}
      <div className="grid">
        {done < steps.length && <div className="card"><div className="row between"><h2>Getting set up</h2><span className="tag approved">{done} of {steps.length}</span></div>
          <div className="meter"><i style={{ width: `${(done / steps.length) * 100}%` }} /></div>
          {steps.map(([label, ok, tab]) => <button key={label} className={`check ${ok ? 'ok' : ''}`} onClick={() => go(tab)}><span aria-hidden>{ok ? '✓' : '○'}</span>{label}</button>)}
        </div>}
        <div className="card"><h2>Next 7 days</h2>
          {week.length ? week.map((p: any) => <div key={p.id} className="line"><b>{new Date(p.scheduled_at).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: data.client.timezone })}</b> {p.channel}: {p.topic}</div>)
            : <><p className="muted">Nothing planned for the coming week.</p><button className="primary" onClick={() => start('plan')}>Plan the week</button></>}
        </div>
        <div className="card"><h2>Content by channel</h2>
          {channels.map((c) => {
            const n = posts.filter((p: any) => p.channel === c).length;
            return <div key={c} className="bar"><span>{c}</span><i><em style={{ width: `${(n / posts.length) * 100}%` }} /></i><b>{n}</b></div>;
          })}
          {!channels.length && <p className="muted">Nothing yet.</p>}
          <p className="muted">These count content produced here. Reach and engagement are not connected.</p>
        </div>
        <div className="card"><h2>Did you know?</h2><Fun every={12000} /></div>
      </div>
    </>
  );
}

function GuideCard({ data, run, busy }: Pick<Props, 'data' | 'run' | 'busy'>) {
  const g = data.client.brand.guide;
  const p = g?.palette ?? {};
  const keys = ['primary', 'secondary', 'accent', 'dark', 'light'];
  const post = (body: object) => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'guide', ...body });
  return (
    <div style={{ marginTop: 14 }}>
      <h3>Brand guideline</h3>
      <div className="muted">Every design follows these colours and logo rules. They are read from the logo the first time you generate. Edit them to lock your own.</div>
      {g && <div className="muted">{g.logo?.has_tagline ? `The logo carries a motto${g.tagline ? `: "${g.tagline}"` : ''}. It is kept when it stays readable, otherwise only the symbol and name are used.` : 'The logo has no motto line.'}</div>}
      <form onSubmit={(e) => { e.preventDefault(); const f = fields(e.currentTarget); run('Saving the guideline', () => post({ palette: Object.fromEntries(keys.map((k) => [k, f[k]])), tagline: f.tagline, logo_use: f.logo_use })); }}>
        <div className="grid">
          {keys.map((k) => <label key={k}>{k[0].toUpperCase() + k.slice(1)}<div className="row"><span style={{ width: 28, height: 28, borderRadius: 8, background: p[k] ?? '#ddd', border: '1px solid #0002' }} /><input name={k} defaultValue={p[k] ?? ''} pattern="#[0-9A-Fa-f]{6}" placeholder="#7C1FA0" /></div></label>)}
          <label>Motto<input name="tagline" maxLength={80} defaultValue={g?.tagline ?? ''} /></label>
          <label>Logo on designs<select name="logo_use" defaultValue={g?.logo_use ?? 'auto'}><option value="auto">Auto (recommended)</option><option value="full">Whole logo with motto</option><option value="mark">Symbol and name only</option></select></label>
        </div>
        <div className="row">
          <button disabled={busy}>Save guideline</button>
          <button type="button" disabled={busy} onClick={() => run('Reading the logo', () => post({ rebuild: true, reset: true }))}>Rebuild from logo</button>
        </div>
      </form>
    </div>
  );
}

export function BrandDna({ data, admin, run, busy }: Props) {
  const d = data.client.dna;
  const marks = (
    <div className="card"><h2>Logo and favicon</h2>
      <div className="muted">Picked up from the website. Check them, and upload your own if either is wrong.</div>
      {admin && <button style={{ marginTop: 10 }} disabled={busy} onClick={() => run('Searching the website', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'detect' }))}>Find from website</button>}
      <div className="row" style={{ marginTop: 10, alignItems: 'flex-start' }}>
        {(['logo', 'favicon'] as const).map((k) => (
          <div key={k}>
            <div className="markbox">{data.client.brand[k] ? <img src={`/api/media/${data.client.brand[k]}`} alt={`${data.client.name} ${k}`} /> : <span>No {k} found</span>}</div>
            {admin && <label>Replace {k}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon" disabled={busy} onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => run(`Saving the ${k}`, () => api(`clients/${data.client.id}/marks`, 'POST', { kind: k, file: reader.result }));
              reader.readAsDataURL(file);
            }} /></label>}
          </div>
        ))}
      </div>
      {admin && <div style={{ marginTop: 14 }}>
        <h3>White logo for dark designs</h3>
        <div className="muted">Upload the light version of this brand's logo, with a transparent background. With it, designs rotate between light and dark looks.</div>
        {data.client.brand.logo_light && <div className="markbox" style={{ background: '#1C1420' }}><img src={`/api/media/${data.client.brand.logo_light}`} alt="White logo" /></div>}
        <label>Choose a white logo<input type="file" accept="image/png,image/webp,image/svg+xml" disabled={busy} onChange={(e) => {
          const file = e.target.files?.[0]; if (!file) return;
          const reader = new FileReader();
          reader.onload = () => run('Saving the white logo', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'logo_light', file: reader.result }));
          reader.readAsDataURL(file);
        }} /></label>
        {data.client.brand.logo_light && <button disabled={busy} onClick={() => run('Removing the white logo', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'logo_light', remove: true }))}>Remove white logo</button>}
      </div>}
      {admin && <GuideCard data={data} run={run} busy={busy} />}
      {admin && <form key={JSON.stringify(data.client.brand.author ?? {})} style={{ marginTop: 14 }} onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget, f = fields(form), photo = (form.elements.namedItem('photo') as HTMLInputElement).files?.[0]; if (photo && photo.size >= 3_000_000) return notify('That photo is over 3 MB. Please choose a smaller one.', 'Photo too large'); const file = photo ? await dataUrl(photo) : ''; run('Saving the person', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'author', name: f.name, title: f.title, file })); }}>
        <h3>Who signs LinkedIn posts</h3>
        <div className="muted">Shown on the Hard truth, Sketch infographic and Hot take styles. Leave the name empty to sign as the company.</div>
        {data.client.brand.author?.photo && <div className="markbox"><img src={`/api/media/${data.client.brand.author.photo}`} alt="Photo of the person" /></div>}
        <div className="grid">
          <label>Name<input name="name" maxLength={40} defaultValue={data.client.brand.author?.name ?? ''} /></label>
          <label>Title<input name="title" maxLength={60} defaultValue={data.client.brand.author?.title ?? ''} placeholder="Managing Director" /></label>
          <label>Photo (under 3 MB)<input name="photo" type="file" accept="image/png,image/jpeg,image/webp" /></label>
        </div>
        <button disabled={busy}>Save</button>
      </form>}
      {admin && <form style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); const f = fields(e.currentTarget); run('Saving the footer and services', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'frame', services: f.services, about: f.about })); }}>
        <h3>Services and about line</h3>
        <div className="muted">Shown on every design. The footer uses the website and contact details saved for this brand.</div>
        <label>Services, up to 6, separated by commas<input name="services" defaultValue={(data.client.brand.services ?? []).join(', ')} placeholder="CRM, Funnels, Email & SMS, Automation, Booking" /></label>
        <label>What the company does, in one line<input name="about" maxLength={90} defaultValue={data.client.brand.about ?? ''} /></label>
        <button disabled={busy}>Save</button>
      </form>}
      {admin && <div style={{ marginTop: 14 }}>
        <h3>Style reference</h3>
        <div className="muted">Upload one of this brand's best posts. New designs follow its layout and finish.</div>
        {data.client.brand.style_ref && <div className="markbox"><img src={`/api/media/${data.client.brand.style_ref}`} alt="Style reference" /></div>}
        <label>Upload reference post<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => run('Saving the style reference', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'style', file: reader.result }));
          reader.readAsDataURL(file);
        }} /></label>
        {data.client.brand.style_ref && <button disabled={busy} onClick={() => run('Removing the style reference', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'style', remove: true }))}>Remove reference</button>}
      </div>}
      {admin && <div style={{ marginTop: 14 }}>
        <h3>Footer corner logos</h3>
        <div className="muted">Upload partner or product logos one at a time, up to 4 in each corner, with a transparent or white background. Without logos, the corners show icons for your services.</div>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          {(['left', 'right'] as const).map((side) => { const ids: string[] = data.client.brand.corners?.[side] ?? []; return (
            <div key={side}>
              <div className="row">{ids.map((m) => <div key={m} className="markbox"><img src={`/api/media/${m}`} alt={`${side} corner logo`} /></div>)}</div>
              <label>Add to {side} corner<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={busy || ids.length >= 4} onChange={(e) => {
                const file = e.target.files?.[0]; if (!file) return;
                const reader = new FileReader();
                reader.onload = () => run('Saving the logo', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'corner', side, file: reader.result }));
                reader.readAsDataURL(file);
              }} /></label>
              {ids.length > 0 && <button disabled={busy} onClick={() => run('Clearing the corner', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'corner', side, remove: true }))}>Clear {side} corner</button>}
            </div>); })}
        </div>
      </div>}
      {admin && <form key={JSON.stringify(data.client.brand.contact ?? {})} style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); const f = fields(e.currentTarget); run('Saving contact details', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'contact', ...f })); }}>
        <h3>Footer on every image</h3>
        <div className="muted">Phone and email are read from your website once. Check them; what you type here is kept.</div>
        <button type="button" disabled={busy} onClick={() => run('Reading the website', () => api(`clients/${data.client.id}/marks`, 'POST', { kind: 'fetch-contact' }))}>Fetch from website</button>
        <div className="grid">
          <label>Address or city<input name="address" maxLength={70} defaultValue={data.client.brand.contact?.address ?? ''} /></label>
          <label>Phone<input name="phone" maxLength={25} defaultValue={data.client.brand.contact?.phone ?? ''} /></label>
          <label>Email<input name="email" maxLength={50} defaultValue={data.client.brand.contact?.email ?? ''} /></label>
        </div>
        <button disabled={busy}>Save contact details</button>
      </form>}
    </div>
  );
  if (!d.voice) return <>{marks}<p className="muted">{admin ? 'Analyse the business (Business & keywords) to build the Brand DNA.' : 'Your Brand DNA is being prepared.'}</p></>;
  const list = (title: string, items: string[] = []) => (
    <Tilt className="card" max={5}><h3>{title}</h3><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></Tilt>
  );
  return (
    <>
      {marks}
      <div className="card"><h2>Voice</h2><p>{d.voice}</p><h2>Visual style</h2><p>{d.visual_style}</p>
        <div className="row">{(data.client.brand.colours ?? []).map((c: string) => <span key={c} className="swatch" style={{ background: c }} title={c} />)}</div>
      </div>
      <div className="grid" style={{ marginBottom: 16 }}>
        {list('Customer pain points (hypotheses)', d.pain_points)}{list('Buying triggers (hypotheses)', d.buying_triggers)}{list('Always', d.do)}{list('Never', d.dont)}
      </div>
      <form className="card row" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = fields(form); run('Updating the Brand DNA', async () => { await api(`clients/${data.client.id}/dna`, 'POST', f); form.reset(); }); }}>
        <input name="feedback" style={{ flex: 1, minWidth: 220 }} required placeholder="Tell it in plain words, e.g. less corporate, more playful" aria-label="Feedback on the Brand DNA" />
        <button className="primary" disabled={busy}>Update</button>
      </form>
    </>
  );
}

export function Studio({ data, admin, run, busy, preset }: Props & { preset?: string }) {
  const allowed = admin || data.client.strategy.client_studio === true;
  const brand = data.client.brand;
  const first = KINDS.find((k) => k.id === preset) ?? KINDS[0];
  const [kind, setKind] = useState(first.id);
  const [aspect, setAspect] = useState(first.aspect);
  const [brief, setBrief] = useState('');
  const [language, setLanguage] = useState('English');
  const [reference, setReference] = useState('');
  const [model, setModel] = useState<string>(brand.image_model ?? '');
  const [logoAt, setLogoAt] = useState<string>(brand.logo_position ?? 'auto');
  const [level, setLevel] = useState<string>(brand.text_level ?? 'minimal');
  const [textMode, setTextMode] = useState<string>(brand.text_mode ?? 'app');
  const [pending, setPending] = useState(0);
  const current = KINDS.find((k) => k.id === kind) ?? KINDS[0];
  const choose = (k: (typeof KINDS)[number]) => { setKind(k.id); setAspect(k.aspect); };
  const image = (id: number, size = aspect) => api(`creatives/${id}/image`, 'POST', { aspect: size, reference, logo_position: logoAt, text_level: level, text_mode: textMode, ...(admin ? { model } : {}) });
  const [look, setLook] = useState('');
  const submit = (e: React.FormEvent) => { e.preventDefault(); make({ kind, brief, language, look }, aspect); };
  const fromIdea = (x: Idea) => { setAspect('4:5'); make({ kind: 'social', brief: x.brief, language, look: x.look }, '4:5'); };
  const make = async (body: { kind: string; brief: string; language: string; look: string }, size: string) => {
    let ids: number[] = [];
    setPending(3);
    await run('Writing the copy', async () => { ids = (await api(`clients/${data.client.id}/creatives`, 'POST', body)).ids; });
    setPending(0);
    if (!ids.length) return;
    setPending(ids.length);
    // The copy shows up first. The images are drawn side by side and appear as they finish.
    await run('Designing the images', async () => {
      const res = await Promise.allSettled(ids.map((id) => image(id, size)));
      const bad = res.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
      if (bad) throw bad.reason;
    });
    setPending(0);
  };
  return (
    <>
    {allowed && <Trending clientId={data.client.id} paid={data.client.mode === 'diy'} busy={busy} create={fromIdea} />}
    <div className="split">
      {allowed ? (
        <form className="card studio-form" onSubmit={submit}>
          <h2>Create something new</h2>
          <div className="chips" role="radiogroup" aria-label="What to create">
            {KINDS.map((k) => <button type="button" role="radio" aria-checked={kind === k.id} className={`chip ${kind === k.id ? 'on' : ''}`} key={k.id} onClick={() => choose(k)}>{k.label}</button>)}
          </div>
          <div className="muted">{current.hint}</div>
          {!['festival', 'email', 'reel'].includes(kind) && <label>Style<select value={look} onChange={(e) => setLook(e.target.value)}><option value="">Mix: a different style for each option</option>{LOOKS.map((l) => <option key={l.id} value={l.id}>{l.name}: {l.hint}</option>)}</select></label>}
          <label>Brief<textarea value={brief} onChange={(e) => setBrief(e.target.value)} placeholder={current.ph} /></label>
          {kind === 'festival' && <div className="chips">{FESTIVALS.map((f) => <button type="button" className="chip small" key={f} onClick={() => setBrief(f)}>{f}</button>)}</div>}
          <div className="grid2">
            <label>Language<select value={language} onChange={(e) => setLanguage(e.target.value)}>{STUDIO_LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select></label>
            <label>Image size<select value={aspect} onChange={(e) => setAspect(e.target.value)}><option value="1:1">Square 1:1</option><option value="4:5">Feed 4:5</option><option value="9:16">Story or Reel 9:16</option><option value="16:9">Wide 16:9</option></select></label>
            <label>Words on the image<select value={textMode} onChange={(e) => setTextMode(e.target.value)}><option value="app">Printed by Sparrow (exact spelling)</option><option value="model">Drawn by the AI</option></select></label>
            <label>Text amount<select value={level} onChange={(e) => setLevel(e.target.value)}><option value="minimal">Headline and one line</option><option value="detailed">With points and button</option></select></label>
            <label>Logo on image<select value={logoAt} onChange={(e) => setLogoAt(e.target.value)}><option value="auto">Auto (recommended)</option><option value="top-left">Top left</option><option value="top-center">Top centre</option><option value="top-right">Top right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option><option value="none">No logo</option></select></label>
            {admin && <label>Image model<select value={model} onChange={(e) => setModel(e.target.value)}>{IMAGE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
          </div>
          <label>Product photo (optional, under 3 MB)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const file = e.target.files?.[0]; setReference(file && file.size < 3_000_000 ? await dataUrl(file) : ''); if (file && file.size >= 3_000_000) { e.target.value = ''; await notify('That photo is over 3 MB. Please choose a smaller one.', 'Photo too large'); } }} /></label>
          {!brand.logo && !brand.favicon && logoAt !== 'none' && <p className="muted">No logo saved yet. Add it under Brand DNA.</p>}
          <button className="primary" disabled={busy || (kind === 'festival' && !brief.trim())} style={{ width: '100%', marginTop: 14 }}>Generate {current.label.toLowerCase()}</button>
        </form>
      ) : <p className="muted">Designs your team creates appear here.</p>}
      <div className="gallery">
        {busy && pending > 0 && <div className="card fun-card"><h3>While you wait</h3><Fun /></div>}
        {pending > 0 && busy && <Skeletons count={pending} />}
        {!data.creatives.length && !busy && <div className="card empty"><h2>Your designs appear here</h2><p className="muted">Pick a type on the left, write a short brief and press Generate. You get three options to choose from.</p></div>}
        {data.creatives.map((c: any) => <CreativeCard key={c.id} c={c} data={data} allowed={allowed} run={run} busy={busy} working={busy && pending > 0 && !c.media_id} redo={() => run('Creating the image', () => image(c.id))} />)}
      </div>
    </div>
    </>
  );
}

function CreativeCard({ c, data, allowed, run, busy, redo, working }: { c: any; data: any; allowed: boolean; run: Run; busy: boolean; redo: () => void; working?: boolean }) {
  const x = c.content;
  const accounts = data.accounts.filter((a: any) => a.active);
  const text = c.kind === 'email'
    ? [`Subject: ${x.subject}`, `Preview: ${x.preheader}`, '', x.headline, ...(x.paragraphs ?? []), x.cta].join('\n')
    : [x.headline, x.primary_text, x.cta, (x.hashtags ?? []).join(' ')].filter(Boolean).join('\n');
  const html = () => `<h1>${esc(x.headline)}</h1>\n${(x.paragraphs ?? []).map((p: string) => `<p>${esc(p)}</p>`).join('\n')}\n<p><strong>${esc(x.cta)}</strong></p>`;
  return (
    <Tilt className="version" max={4}>
      <div className="row between"><h3>{x.label}</h3><span className="tag">{x.channel ?? c.kind}</span></div>
      {working && <div className="shimmer img" />}
      {c.media_id && <button type="button" className="zoomable" title="View full size" onClick={() => view(`/api/media/${c.media_id}`, x.headline ?? 'Design', `design-${c.id}.png`)}><img src={`/api/media/${c.media_id}`} alt={x.image_prompt} /></button>}
      {(x.issues ?? []).map((i: string) => <div className="flag" key={i}>Image: {i}</div>)}
      {c.kind === 'email' && <><div className="muted">Subject: {x.subject}</div><div className="muted">{x.preheader}</div></>}
      <strong>{x.headline}</strong>
      <div className="copy">{c.kind === 'email' ? (x.paragraphs ?? []).join('\n\n') : x.primary_text}</div>
      {x.cta && <span className="tag approved">{x.cta}</span>}
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={() => navigator.clipboard.writeText(text)}>Copy text</button>
        {c.kind === 'email' && <button onClick={() => navigator.clipboard.writeText(html())}>Copy HTML</button>}
        {c.media_id && <a className="btn" href={`/api/media/${c.media_id}`} download={`design-${c.id}.png`}>Download</a>}
        {allowed && <button disabled={busy} onClick={redo}>New image</button>}
        {allowed && <button disabled={busy} onClick={async () => await ask('Delete this design?', { ok: 'Delete', danger: true }) && run('Deleting', () => api(`creatives/${c.id}`, 'DELETE'))}>Delete</button>}
      </div>
      {c.media_id && c.kind !== 'email' && <Reel media={c.media_id} name={`reel-${c.id}`} copy={x} brand={{ name: data.client.name, site: data.client.website, logo: data.client.brand.favicon || data.client.brand.logo }} />}
      {allowed && c.kind !== 'email' && accounts.length > 0 && (
        <form className="row" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); const f = fields(e.currentTarget); run('Adding to the calendar', () => api(`creatives/${c.id}/calendar`, 'POST', f)); }}>
          <select name="account_id" aria-label="Account">{accounts.map((a: any) => <option key={a.id} value={a.id}>{a.platform}: {a.name}</option>)}</select>
          <input type="date" name="date" required defaultValue={tomorrow()} aria-label="Date" />
          <input type="time" name="time" required defaultValue="10:00" aria-label="Time" />
          <button disabled={busy}>Add to calendar</button>
        </form>
      )}
    </Tilt>
  );
}

export function Chat({ data, admin, run, busy }: Props) {
  const [text, setText] = useState('');
  const send = (message: string) => run('Thinking', async () => { await api(`clients/${data.client.id}/chat`, 'POST', { message }); setText(''); });
  return (
    <div className="card">
      <div className="thread">
        {!data.chats.length && <div className="row">{['What should we post next week?', 'Give me campaign ideas for our main offer', 'Which keywords should the next blog target?'].map((q) => <button key={q} disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>}
        {data.chats.map((m: any) => (
          <div key={m.id} className={`bubble ${m.role}`}>
            {m.body}
            {m.ideas.map((i: any) => (
              <div className="idea" key={i.topic}><b>{i.channel}</b> {i.topic}
                {admin && <button disabled={busy} onClick={async () => { const date = await askText('Publish date', tomorrow(), { type: 'date', title: 'Add to calendar', ok: 'Add' }); if (date) run('Adding the idea', () => api(`clients/${data.client.id}/ideas`, 'POST', { ...i, date, time: '10:00' })); }}>Add to calendar</button>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} style={{ flex: 1, minWidth: 200 }} placeholder="Ask about your marketing" aria-label="Message" />
        <button className="primary" disabled={busy || !text.trim()}>Send</button>
      </form>
    </div>
  );
}

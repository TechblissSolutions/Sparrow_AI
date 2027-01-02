'use client';
import { useEffect, useState } from 'react';
import { api } from './api';
import { askText, notify } from './dialog';
import Tilt from './Tilt';
import { PricingAdmin } from './Billing';

export default function ClientList() {
  const [clients, setClients] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<'agency' | 'diy' | 'pricing'>('agency');
  const shown = clients?.filter((c) => c.mode === view);
  useEffect(() => { api('clients').then(setClients).catch((e) => setError(e.message)); }, []);
  async function remove(c: any) {
    const warning = `This permanently deletes ${c.name}: all posts, pictures, brand details and logins.`
      + (c.scheduled ? ` ${c.scheduled} post(s) already scheduled in GoHighLevel or WordPress will still go out unless you remove them there.` : '')
      + (c.mode === 'diy' ? ' Any paid subscription is cancelled at once.' : '');
    const typed = await askText(`${warning} Type "${c.name}" to confirm.`, '', { title: 'Delete workspace', ok: 'Delete', danger: true });
    if (typed === null) return;
    try {
      await api(`clients/${c.id}`, 'DELETE', { confirm: typed });
      setClients((list) => list!.filter((x) => x.id !== c.id));
      setError('');
    } catch (e) { await notify((e as Error).message, 'Not deleted'); }
  }
  return (
    <main className="wrap">
      <h1>Workspaces</h1>
      <div className="row" style={{ marginBottom: 16 }} role="tablist">
        {([['agency', 'Clients'], ['diy', 'Subscribers'], ['pricing', 'Plans & credits']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'primary' : ''} onClick={() => setView(k)}>
            {label}{k !== 'pricing' && clients ? ` (${clients.filter((c) => c.mode === k).length})` : ''}
          </button>
        ))}
      </div>
      {view === 'pricing' ? <PricingAdmin /> : <>
      {view === 'agency' && <form className="card row" onSubmit={async (e) => {
        e.preventDefault();
        try { const r = await api('clients', 'POST', Object.fromEntries(new FormData(e.currentTarget))); location.href = `/admin/clients/${r.id}`; }
        catch (err) { setError((err as Error).message); }
      }}>
        <input style={{ flex: 1, minWidth: 200 }} name="name" placeholder="Client name" aria-label="Client name" required />
        <input style={{ flex: 1, minWidth: 200 }} name="website" placeholder="Website" aria-label="Website" />
        <button className="primary">Add client</button>
      </form>}
      {error && <p className="error">{error}</p>}
      <div className="grid">
        {shown?.map((c) => (
          <div key={c.id} className="client-cell"><Tilt max={9}><a className="card client" href={`/admin/clients/${c.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <h2>{(c.favicon || c.logo) && <img className="mark" src={`/api/media/${c.favicon || c.logo}`} alt="" />}{c.name}</h2><div className="muted">{c.website || 'No website yet'}</div>
            {c.mode === 'diy' && <div className="muted">{c.credits} credits · subscription {c.sub_status}</div>}
            <div style={{ marginTop: 10 }}>
              <span className="tag review">{c.in_review} to review</span><span className="tag changes">{c.changes} changes asked</span><span className="tag scheduled">{c.scheduled} scheduled</span>
            </div>
          </a></Tilt>
            <button type="button" className="client-delete" onClick={() => remove(c)} aria-label={`Delete ${c.name}`}>Delete</button>
          </div>
        ))}
      </div>
      {shown && !shown.length && <p className="muted">{view === 'agency' ? 'Add your first client to begin.' : 'People who sign up on their own appear here.'}</p>}
      </>}
    </main>
  );
}

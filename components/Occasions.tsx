'use client';
import { ask } from './dialog';
import { api } from './api';
import { upcoming, type Occasion } from '@/lib/occasions';

type Run = (label: string, job: () => Promise<unknown>) => Promise<void>;
const when = (o: Occasion) => (o.days === 0 ? 'is today' : o.days === 1 ? 'is tomorrow' : `is in ${o.days} days`);

/** "New Year is in 2 days. Want posts?" One click writes three greetings and designs them. */
export default function Occasions({ data, run, busy, done }: { data: any; run: Run; busy: boolean; done: () => void }) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: data.client.timezone }).format(new Date());
  const list = upcoming(today).slice(0, 3);
  if (!list.length) return null;
  const create = async (o: Occasion) => {
    if (!(await ask(`Create 3 ${o.name} posts with designs? This uses your text and image credits.`, { title: `${o.name} posts`, ok: 'Create posts' }))) return;
    run(`Creating ${o.name} posts`, async () => {
      const { ids } = await api(`clients/${data.client.id}/creatives`, 'POST', { kind: 'festival', brief: o.brief });
      done();
      const failed: string[] = [];
      for (const id of ids) {
        try { await api(`creatives/${id}/image`, 'POST', { aspect: '4:5' }); }
        catch (e) { failed.push((e as Error).message); }
      }
      if (failed.length) throw new Error(`${failed.length} design(s) failed. ${failed[0]}`);
    });
  };
  return (
    <div className="card">
      <h2>Coming up</h2>
      {list.map((o) => (
        <div key={o.date + o.name} className="row between" style={{ marginTop: 8 }}>
          <span><b>{o.name}</b> {when(o)} <span className="muted">({new Date(`${o.date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })})</span></span>
          <button className={o.days <= 7 ? 'primary' : ''} disabled={busy} onClick={() => create(o)}>Create posts</button>
        </div>
      ))}
    </div>
  );
}

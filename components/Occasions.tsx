'use client';
import { ask } from './dialog';
import { api } from './api';
import { upcoming, type Occasion } from '@/lib/occasions';

type Run = (label: string, job: () => Promise<unknown>) => Promise<void>;
const when = (o: Occasion) => (o.days === 0 ? 'is today' : o.days === 1 ? 'is tomorrow' : `is in ${o.days} days`);

/** The top of Home: the next occasion as a tear-off calendar page, one click from finished posts. */
export default function Occasions({ data, run, busy, done, allowed }: { data: any; run: Run; busy: boolean; done: () => void; allowed: boolean }) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: data.client.timezone }).format(new Date());
  const list = upcoming(today).slice(0, 3);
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
  const next = allowed ? list[0] : undefined;
  const day = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' });
  return (
    <div className="stagehead">
      <div className="stagehead-copy">
        <h2>{next ? <>{next.name} {when(next)}</> : 'What are we making today?'}</h2>
        <p>{next ? 'Get three greetings in your brand, designed and ready to review.' : 'Pick a format below. Sparrow writes it and designs it in your brand.'}</p>
        {next && <button className="glow" disabled={busy} onClick={() => create(next)}>Create posts</button>}
        {allowed && list.length > 1 && <div className="later">
          {list.slice(1).map((o) => <button key={o.date + o.name} disabled={busy} onClick={() => create(o)} title={`Create ${o.name} posts`}><b>{o.name}</b> {day(o.date, { day: 'numeric', month: 'short' })}</button>)}
        </div>}
      </div>
      {next && <div className="leaf" aria-hidden>
        <span>{day(next.date, { month: 'long' })}</span>
        <b>{day(next.date, { day: 'numeric' })}</b>
        <span>{day(next.date, { weekday: 'long' })}</span>
      </div>}
    </div>
  );
}

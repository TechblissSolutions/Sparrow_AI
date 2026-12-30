'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { lookOf } from '@/lib/looks';
import type { Idea, Trending as Found } from '@/lib/trends';

/** Ready templates about what is going on in the client's market. One tap creates the designs. */
export default function Trending({ clientId, paid, busy, create }: { clientId: number; paid: boolean; busy: boolean; create: (idea: Idea) => void }) {
  const [data, setData] = useState<Found | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('loading');
  const [error, setError] = useState('');
  const asked = useRef(0);
  const load = async (body: { peek?: boolean; refresh?: boolean }) => {
    const turn = ++asked.current;
    setState('loading');
    try {
      let found: Found | null = (await api(`clients/${clientId}/trending`, 'POST', body)).trending;
      // Workspaces that pay per use only spend when they ask.
      if (!found && body.peek && !paid) found = (await api(`clients/${clientId}/trending`, 'POST', {})).trending;
      if (turn === asked.current) { setData(found); setState('idle'); }
    } catch (e) { if (turn === asked.current) { setError((e as Error).message); setState('failed'); } }
  };
  useEffect(() => { load({ peek: true }); }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="trending" aria-label="Post ideas">
      <div className="row between">
        <h2>{data && !data.live ? 'Ideas for your audience' : 'What’s going on in your market'}</h2>
        {state !== 'loading' && <button onClick={() => load(data ? { refresh: true } : {})}>{data ? 'Fresh ideas' : 'Show ideas'}</button>}
      </div>
      {data && !data.live && <p className="muted">Live search is not connected, so these come from your brand profile, not from current trends.</p>}
      {state === 'failed' && <p className="flag">{error}</p>}
      <div className="ideas">
        {state === 'loading' && [0, 1, 2].map((i) => <div className="template shimmer" key={i} />)}
        {state !== 'loading' && data?.ideas.map((x) => (
          <article className={`template look-${x.look}`} key={x.title}>
            <div className="mini" aria-hidden><i /><i /><i /><i /></div>
            <span className="tag">{lookOf(x.look)?.name}</span>
            <h3>{x.title}</h3>
            <p>{x.why}</p>
            {x.source && <a href={x.source.link} target="_blank" rel="noreferrer">Source: {x.source.title}</a>}
            <button className="primary" disabled={busy} onClick={() => create(x)}>Create this</button>
          </article>
        ))}
      </div>
    </section>
  );
}

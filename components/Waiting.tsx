'use client';
import { useEffect, useRef, useState } from 'react';

type Card = { tag: string; text: string };
const CARDS: Card[] = [
  { tag: 'Fun fact', text: 'The first banner ad went live in 1994 on HotWired. It said: "Have you ever clicked your mouse right here? You will."' },
  { tag: 'Fun fact', text: 'The first email was sent in 1971 by Ray Tomlinson, who also picked the @ sign for addresses.' },
  { tag: 'Fun fact', text: 'LinkedIn launched in May 2003. Instagram arrived in October 2010. Facebook added the Like button in 2009.' },
  { tag: 'Fun fact', text: 'The QR code was invented in 1994 by Denso Wave in Japan to track car parts.' },
  { tag: 'Fun fact', text: 'Honey found in ancient Egyptian tombs is still safe to eat. Honey almost never spoils.' },
  { tag: 'Fun fact', text: 'Octopuses have three hearts, and two of them stop when they swim.' },
  { tag: 'Fun fact', text: 'A group of flamingos is called a flamboyance.' },
  { tag: 'Fun fact', text: 'Botanically, a banana is a berry, but a strawberry is not.' },
  { tag: 'Design tip', text: 'Orange and blue sit opposite each other on the colour wheel. That is why they look so striking together.' },
  { tag: 'Design tip', text: 'Squint at your design. Whatever you can still read is what your audience sees first.' },
  { tag: 'Design tip', text: 'White space is not wasted space. It tells the eye where to look.' },
  { tag: 'Writing tip', text: 'Put the point in the first line. On LinkedIn and Instagram, most people decide in about eight words.' },
  { tag: 'Writing tip', text: 'One post, one idea. If you need the word "also", it is probably two posts.' },
  { tag: 'Writing tip', text: 'Write the way your customer talks, then cut a third of the words.' },
  { tag: 'Joke', text: 'Why do designers never get lost? They always follow the grid.' },
  { tag: 'Joke', text: 'Why did the marketer bring a ladder to work? To reach a higher engagement rate.' },
  { tag: 'Joke', text: 'I asked the AI for a quiet weekend. It sent me a content calendar.' },
  { tag: 'Joke', text: 'A copywriter walks into a bar. Then another one walks in, and fixes the first line.' },
  { tag: 'Joke', text: 'Why was the font so calm? It had no serifs to worry about.' },
  { tag: 'Joke', text: 'My to-do list and I have an agreement: it keeps growing and I keep scrolling.' },
];

const pick = (not = -1) => { let i = Math.floor(Math.random() * CARDS.length); if (i === not) i = (i + 1) % CARDS.length; return i; };

/** Something to read while the AI works: a fun fact, a tip or a joke, changing every few seconds. */
export function Fun({ every = 7000 }: { every?: number }) {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  useEffect(() => { setI(pick()); }, []);
  useEffect(() => { const t = setInterval(() => { setI((x) => pick(x)); setN((x) => x + 1); }, every); return () => clearInterval(t); }, [every]);
  const c = CARDS[i];
  return (
    <div className="fun" key={`${i}-${n}`}>
      <span className="tag approved">{c.tag}</span>
      <p>{c.text}</p>
      <button type="button" onClick={() => setI((x) => pick(x))}>Another one</button>
    </div>
  );
}

/** Floating progress that lives above every tab, so switching screens never restarts it. Opens as a small card; – shrinks it to a pill, × hides it (the work carries on and a chip in the sidebar brings it back). Drag it anywhere. */
export function Waiting({ label, startedAt, hidden, setHidden, onStop }: { label: string; startedAt: number; hidden: boolean; setHidden: (v: boolean) => void; onStop: () => void }) {
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(true);
  const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { setOpen(true); }, [startedAt]);
  void tick;
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem('waiting_pos') ?? 'null'); if (v && typeof v.x === 'number') setPos(v); } catch { /* default spot */ } }, []);
  if (hidden) return null;
  const steps = ['Reading your brand guideline', 'Writing and designing', 'Checking the result', 'Almost there'];
  const step = Math.min(steps.length - 1, Math.floor(sec / 20));
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const r = box.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const r = box.current!.getBoundingClientRect();
    const x = Math.min(Math.max(0, e.clientX - d.dx), window.innerWidth - r.width);
    const y = Math.min(Math.max(0, e.clientY - d.dy), window.innerHeight - r.height);
    if (Math.abs(x - r.left) + Math.abs(y - r.top) > 2) d.moved = true;
    setPos({ x, y });
  };
  const up = () => {
    const d = drag.current; drag.current = null;
    if (d?.moved) { try { localStorage.setItem('waiting_pos', JSON.stringify(pos)); } catch { /* not saved */ } }
    else if (d && !open) setOpen(true);
  };
  const style: React.CSSProperties = pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : {};
  return (
    <div ref={box} className={`waiting ${open ? 'open' : 'pill'}`} style={style} role="status" aria-live="polite">
      <div className="waiting-bar" onPointerDown={down} onPointerMove={move} onPointerUp={up} title="Drag to move">
        <span className="spin" aria-hidden />
        <strong>{open ? label.replace(/…$/, '') : `${sec}s`}</strong>
        {open && <span className="muted">{sec}s</span>}
        <button type="button" className="stop" aria-label="Stop" title="Stop this job" onClick={onStop}>■</button>
        {open && <button type="button" aria-label="Minimise" onClick={() => setOpen(false)}>–</button>}
        <button type="button" aria-label="Hide" onClick={() => setHidden(true)}>×</button>
      </div>
      {open && <>
        <div className="progress"><i /></div>
        <div className="muted">{steps[step]}. Good images can take a minute or two.</div>
        <Fun />
      </>}
    </div>
  );
}

export function Skeletons({ count = 3 }: { count?: number }) {
  return <>{Array.from({ length: count }, (_, i) => <div className="version skeleton" key={i}><div className="shimmer img" /><div className="shimmer l1" /><div className="shimmer l2" /><div className="shimmer l3" /></div>)}</>;
}

import { currentUser } from '@/lib/auth';
import { getPricing } from '@/lib/billing';
import { upcoming } from '@/lib/occasions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sparrow by Techbliss', description: 'Social posts, designs and reels in your own brand, planned on one calendar.', robots: { index: true, follow: true } };

const STEPS = [
  ['Say what you need', 'A short brief, or one tap on the next festival.'],
  ['Sparrow designs it', 'Copy and artwork with your logo, colours and contact footer.'],
  ['You approve', 'Ask for changes until it is right. Nothing goes out without your yes.'],
  ['It goes on the calendar', 'Schedule approved posts, or download them as images and 9-second reels.'],
];

/** The public front door. It never redirects, and still opens if the database is unreachable. */
export default async function Home() {
  const user = await currentUser().catch(() => null);
  const signups = await getPricing().catch(() => null);
  const dashboard = user ? (user.role === 'admin' ? '/admin' : '/portal') : null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const next = upcoming(today, 90).slice(0, 3);
  const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <div className="site">
      <header className="site-top">
        <span className="brand">Sparrow<small>by Techbliss</small></span>
        <a className="btn ghost" href={dashboard ?? '/login'}>{dashboard ? 'Open dashboard' : 'Sign in'}</a>
      </header>
      <section className="site-hero">
        <div>
          <h1>Your brand’s posts, ready before the festival</h1>
          <p>Sparrow writes and designs social posts with your own logo, colours and contact details, then puts them on one calendar.</p>
          <div className="row">
            <a className="btn glow" href={dashboard ?? (signups ? '/signup' : '/login')}>{dashboard ? 'Open dashboard' : signups ? 'Create your workspace' : 'Sign in'}</a>
          </div>
        </div>
        {next.length > 0 && <div className="fan" aria-label="Coming festivals and occasions">
          {next.map((o, i) => (
            <figure key={o.date + o.name} className={`poster p${i}`}>
              <time>{short(o.date)}</time>
              <strong>{o.name}</strong>
              <figcaption><span>Your logo</span><span>Your number and website</span></figcaption>
            </figure>
          ))}
        </div>}
      </section>
      <ol className="site-steps">
        {STEPS.map(([title, text]) => <li key={title}><h2>{title}</h2><p>{text}</p></li>)}
      </ol>
      <footer className="site-foot">Sparrow by Techbliss Solutions</footer>
    </div>
  );
}

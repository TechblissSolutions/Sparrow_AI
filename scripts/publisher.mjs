// Calls the publish queue once a minute. Use locally, or on any always-on machine.
const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
if (!process.env.CRON_SECRET) throw new Error('Set CRON_SECRET');
const tick = async () => {
  try {
    const res = await fetch(`${base}/api/publish-due`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    console.log(new Date().toLocaleTimeString(), res.status, await res.text());
  } catch (e) { console.log(new Date().toLocaleTimeString(), 'Cannot reach the app:', e.message); }
};
await tick();
setInterval(tick, 60_000);

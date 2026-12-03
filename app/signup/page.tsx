'use client';
import { useState } from 'react';
import { api } from '@/components/api';

export default function Signup() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main className="cover solo">
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError('');
        try { await api('signup', 'POST', Object.fromEntries(new FormData(e.currentTarget))); location.href = '/portal'; }
        catch (err) { setError((err as Error).message); setBusy(false); }
      }}>
        <div className="brand">Sparrow<small>by Techbliss</small></div>
        <h1 style={{ marginTop: 18 }}>Create your workspace</h1>
        <div className="muted">Connect your website and social accounts, and create with Sparrow AI.</div>
        <label htmlFor="business">Business name</label><input id="business" name="business" required />
        <label htmlFor="website">Website</label><input id="website" name="website" placeholder="yourbusiness.com" />
        <label htmlFor="name">Your name</label><input id="name" name="name" autoComplete="name" />
        <label htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="username" />
        <label htmlFor="password">Password (10+ characters)</label><input id="password" name="password" type="password" minLength={10} required autoComplete="new-password" />
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? 'Creating…' : 'Create workspace'}</button>
        <p className="muted">Already registered? <a href="/login">Sign in</a></p>
      </form>
    </main>
  );
}

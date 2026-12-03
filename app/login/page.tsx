'use client';
import { useState } from 'react';
import { api } from '@/components/api';

export default function Login() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main className="cover">
      <div className="scene" aria-hidden>
        <div className="orb a" /><div className="orb b" />
        <div className="deck">{['Social', 'Blog', 'Ads', 'Email'].map((x, i) => <div className="slab" key={x} style={{ ['--i' as string]: i }}>{x}</div>)}</div>
      </div>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError('');
        try {
          const r = await api('login', 'POST', Object.fromEntries(new FormData(e.currentTarget)));
          location.href = r.role === 'admin' ? '/admin' : '/portal';
        } catch (err) { setError((err as Error).message); setBusy(false); }
      }}>
        <div className="brand">Sparrow<small>by Techbliss</small></div>
        <h1 style={{ marginTop: 18 }}>Welcome back</h1>
        <div className="muted">Your AI creative team.</div>
        <label htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="username" />
        <label htmlFor="password">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" />
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="muted">New here? <a href="/signup">Create your own workspace</a></p>
      </form>
    </main>
  );
}

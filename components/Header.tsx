'use client';
import { api } from './api';

// Official logo files are not in the brand kit yet, so this is a text lockup.
export default function Header({ home, label }: { home: string; label: string }) {
  return (
    <header className="top">
      <a className="brand" href={home}>Sparrow AI</a>
      <span className="spacer" />
      {label === 'Admin' ? <a className="btn" href={home} title="All clients">All clients</a> : <span className="who">{label}</span>}
      <button onClick={async () => { await api('logout', 'POST'); location.href = '/login'; }}>Sign out</button>
    </header>
  );
}

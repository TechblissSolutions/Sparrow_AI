'use client';
// Shown instead of a blank crash screen when a page fails.
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="cover solo">
      <div className="card">
        <div className="brand">Sparrow<small>by Techbliss</small></div>
        <h1 style={{ marginTop: 18 }}>This page did not load</h1>
        <p className="muted">Your work is saved. Try again, and if it keeps happening, wait a few minutes.</p>
        <button onClick={reset}>Try again</button>
        <p className="muted"><a href="/">Go to the start</a></p>
      </div>
    </main>
  );
}

'use client';
import { useState } from 'react';

const SECONDS = 9;
const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
// Instagram wants MP4; browsers that cannot record it give WebM.
const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

const PAD = 80;
/** The two costly effects, blur and shadow, drawn once and reused on every frame. */
function prepare(img: HTMLImageElement, W: number, H: number) {
  // Background: the same picture, tiny then stretched back, which softens it cheaply.
  const back = document.createElement('canvas');
  back.width = W / 4; back.height = H / 4;
  const b = back.getContext('2d')!;
  const cover = Math.max(back.width / img.width, back.height / img.height) * 1.15;
  b.filter = 'blur(10px) brightness(0.55)';
  b.drawImage(img, (back.width - img.width * cover) / 2, (back.height - img.height * cover) / 2, img.width * cover, img.height * cover);
  const fit = Math.min(W / img.width, H / img.height);
  const card = document.createElement('canvas');
  card.width = Math.round(img.width * fit) + PAD * 2; card.height = Math.round(img.height * fit) + PAD * 2;
  const c = card.getContext('2d')!;
  c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 50;
  c.drawImage(img, PAD, PAD, card.width - PAD * 2, card.height - PAD * 2);
  return { back, card };
}

/** One frame of the reel: the finished design, revealed and moved. Nothing on the design is redrawn. */
function draw(x: CanvasRenderingContext2D, { back, card }: ReturnType<typeof prepare>, t: number) {
  const W = x.canvas.width, H = x.canvas.height;
  const zoom = 1 + t * 0.012;
  x.drawImage(back, (W - W * zoom) / 2, (H - H * zoom) / 2, W * zoom, H * zoom);
  // The design rises in, is uncovered from top to bottom, then comes slowly closer.
  const scale = 0.9 + 0.1 * ease(t / (SECONDS - 1));
  const w = (card.width - PAD * 2) * scale, h = (card.height - PAD * 2) * scale, left = (W - w) / 2, top = (H - h) / 2 + (1 - ease(t / 1.2)) * 140;
  const shown = ease(t / 2.4), pad = PAD * scale;
  x.save();
  x.beginPath();
  x.rect(left - pad, top - pad, w + pad * 2, h * shown + pad * (shown < 1 ? 1 : 2));
  x.clip();
  x.drawImage(card, left - pad, top - pad, w + pad * 2, h + pad * 2);
  x.beginPath();
  x.rect(left, top, w, h * shown);
  x.clip();
  // A band of light passes over it twice.
  for (const start of [3, 6.5]) {
    const p = (t - start) / 1.4;
    if (p < 0 || p > 1) continue;
    const gx = left - w * 0.5 + p * w * 2;
    const g = x.createLinearGradient(gx - w * 0.18, top, gx + w * 0.18, top + h * 0.25);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,244,214,0.38)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(left, top, w, h);
  }
  x.restore();
  if (shown < 1) { x.fillStyle = 'rgba(255,224,160,0.9)'; x.fillRect(left, top + h * shown - 4, w, 4); }
  // Small gold sparks float upwards.
  for (let i = 0; i < 46; i++) {
    const seed = (i * 97) % 101 / 101, speed = 70 + ((i * 53) % 89);
    const y = H - ((t * speed + seed * H * 3) % (H + 60)), px = ((i * 211) % W) + Math.sin(t * 1.3 + i) * 24;
    x.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(t * 2 + i));
    x.fillStyle = '#FFE3A3';
    x.beginPath(); x.arc(px, y, 2 + (i % 4), 0, Math.PI * 2); x.fill();
  }
  x.globalAlpha = 1;
}

async function record(src: string, progress: (p: number) => void) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1920;
  const x = canvas.getContext('2d')!;
  const type = TYPES.find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot record video. Use an up to date Chrome, Edge or Safari.');
  const art = prepare(img, canvas.width, canvas.height);
  draw(x, art, 0);
  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 10_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((done) => { recorder.onstop = () => done(); });
  recorder.start();
  await new Promise<void>((done) => {
    const started = performance.now();
    const step = () => {
      const t = (performance.now() - started) / 1000;
      draw(x, art, Math.min(t, SECONDS));
      progress(Math.min(1, t / SECONDS));
      if (t < SECONDS) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
  recorder.stop();
  await stopped;
  return { url: URL.createObjectURL(new Blob(chunks, { type })), ext: type.startsWith('video/mp4') ? 'mp4' : 'webm' };
}

/** Turns a finished design into a 9 second vertical video, in the browser. */
export default function Reel({ media, name }: { media: string; name: string }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [video, setVideo] = useState<{ url: string; ext: string; of: string } | null>(null);
  const [error, setError] = useState('');
  const make = async () => {
    setError(''); setVideo(null); setProgress(0);
    try { setVideo({ ...(await record(`/api/media/${media}`, setProgress)), of: media }); }
    catch (e) { setError((e as Error).message); }
    setProgress(null);
  };
  return (
    <div style={{ marginTop: 10 }}>
      <button type="button" disabled={progress !== null} onClick={make}>{progress === null ? 'Make 9s reel' : `Making reel ${Math.round(progress * 100)}%, keep this tab open`}</button>
      {error && <div className="flag">{error}</div>}
      {video?.of === media && <>
        <video src={video.url} controls autoPlay muted loop playsInline style={{ width: '100%', maxWidth: 270, display: 'block', margin: '10px 0', borderRadius: 14 }} />
        <a className="btn" href={video.url} download={`${name}.${video.ext}`}>Download reel ({video.ext.toUpperCase()})</a>
      </>}
    </div>
  );
}

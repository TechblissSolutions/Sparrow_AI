/** A 9 second reel drawn on a canvas: hook, points one at a time, the design, end card. Runs in the browser. */
export const SECONDS = 9;
export const W = 1080, H = 1920;

export type Brand = { name: string; site: string; logo?: CanvasImageSource & { width: number; height: number } };
export type Story = { hook: string; sub: string; points: { title: string; line: string }[]; cta: string };

const tidy = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const short = (t: string, max: number) => (t.length <= max ? t : `${t.slice(0, max).replace(/\s+\S*$/, '')}…`);

/** The scenes, taken only from words the post already has. Nothing new is written. */
export function storyOf(c: any): Story {
  const d = c.diagram ?? {};
  let points: Story['points'] = [];
  if (d.cards?.length) points = d.cards.map((k: any) => ({ title: tidy(k.title), line: (k.rows ?? []).map(tidy).filter(Boolean).slice(0, 3).join(' · ') }));
  else if (d.left?.lines?.length && d.right?.lines?.length) points = d.right.lines.map((l: any, i: number) => ({ title: tidy(l), line: d.left.lines[i] ? `Instead of: ${tidy(d.left.lines[i])}` : '' }));
  else if (d.labels?.length) points = d.labels.map((l: any) => ({ title: tidy(l), line: '' }));
  if (!points.length) {
    // Plain posts: the short lines of the caption, leaving out links, hashtags and contact lines.
    points = String(c.primary_text ?? c.body ?? '').split(/\n+|(?<=[.!?।])\s+/).map(tidy)
      .filter((l) => l.length >= 12 && l.length <= 70 && !/#|https?:|www\.|@|\+?\d[\d\s-]{8,}/.test(l))
      .slice(0, 3).map((l) => ({ title: l.replace(/^(\d+[.)]|[-•→✅])\s*/u, ''), line: '' }));
  }
  const headline = tidy(c.headline || c.title);
  return {
    hook: short(headline || points[0]?.title || '', 90),
    sub: short(tidy(c.subline || c.support), 90),
    points: points.filter((p) => p.title && p.title !== headline).slice(0, 4),
    cta: short(tidy(c.cta), 34),
  };
}

/** When each scene starts, in seconds. The sound is timed from the same list. */
export function timeline(story: Story) {
  const n = story.points.length;
  const hook = 0, first = n ? 2.1 : 0, design = n ? 6.3 : 3, end = 7.8;
  const points = story.points.map((_, i) => first + (i * (design - first)) / n);
  return { hook, points, design, end, cuts: [...points, design, end] };
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const out = (t: number) => 1 - (1 - clamp(t)) ** 3;
const back = (t: number) => { const u = clamp(t) - 1; return 1 + 2.7 * u ** 3 + 1.7 * u ** 2; };
const FONT = "'DM Sans', 'Noto Sans Devanagari', system-ui, sans-serif";
const font = (size: number, weight = 700) => `${weight} ${size}px ${FONT}`;

function wrap(x: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[][] = [[]];
  for (const word of text.split(' ')) {
    const line = lines[lines.length - 1];
    if (line.length && x.measureText([...line, word].join(' ')).width > width) lines.push([word]);
    else line.push(word);
  }
  return lines;
}

/** The largest size at which the words fit the width in the number of lines allowed. */
function fit(x: CanvasRenderingContext2D, text: string, width: number, max: number, size: number) {
  for (; size > 40; size -= 6) {
    x.font = font(size);
    const lines = wrap(x, text, width);
    if (lines.length <= max && lines.every((l) => x.measureText(l.join(' ')).width <= width)) return { size, lines };
  }
  x.font = font(size);
  return { size, lines: wrap(x, text, width) };
}

/** The strongest colour in the design, so the reel matches the brand. */
export function accentOf(img: CanvasImageSource) {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, 48, 48);
  const d = x.getImageData(0, 0, 48, 48).data;
  const bins = new Array(24).fill(0);
  for (let i = 0; i < d.length; i += 4) {
    const max = Math.max(d[i], d[i + 1], d[i + 2]), min = Math.min(d[i], d[i + 1], d[i + 2]), gap = max - min;
    if (gap < 70 || max < 110) continue;
    const h = max === d[i] ? ((d[i + 1] - d[i + 2]) / gap + 6) % 6 : max === d[i + 1] ? (d[i + 2] - d[i]) / gap + 2 : (d[i] - d[i + 1]) / gap + 4;
    bins[Math.floor(h * 4) % 24] += gap;
  }
  const best = bins.indexOf(Math.max(...bins));
  return bins[best] ? `hsl(${best * 15 + 7}, 95%, 60%)` : 'hsl(42, 95%, 60%)';
}

/** The blurred backdrop, made once: blur is too slow to repeat on every frame. */
export function backdrop(img: CanvasImageSource & { width: number; height: number }) {
  const c = document.createElement('canvas');
  c.width = W / 8; c.height = H / 8;
  const x = c.getContext('2d')!;
  const s = Math.max(c.width / img.width, c.height / img.height) * 1.3;
  x.filter = 'blur(8px) saturate(1.6) brightness(0.7)';
  x.drawImage(img, (c.width - img.width * s) / 2, (c.height - img.height * s) / 2, img.width * s, img.height * s);
  return c;
}

export type Art = { img: CanvasImageSource & { width: number; height: number }; back: CanvasImageSource; accent: string; story: Story; brand: Brand };

function scenery(x: CanvasRenderingContext2D, a: Art, t: number) {
  const zoom = 1.08 + 0.05 * Math.sin(t * 0.7);
  x.fillStyle = '#05070f';
  x.fillRect(0, 0, W, H);
  // Only a hint of the design, so the backdrop stays dark behind white designs too.
  x.globalAlpha = 0.15;
  x.drawImage(a.back, (W - W * zoom) / 2 + Math.sin(t * 0.9) * 30, (H - H * zoom) / 2, W * zoom, H * zoom);
  x.globalAlpha = 1;
  const gx = W * (0.5 + 0.4 * Math.sin(t * 0.8)), gy = H * (0.3 + 0.2 * Math.cos(t * 0.6));
  const g = x.createRadialGradient(gx, gy, 0, gx, gy, 900);
  g.addColorStop(0, a.accent.replace('hsl(', 'hsla(').replace(')', ', 0.28)'));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // A grid that keeps travelling towards the viewer.
  x.strokeStyle = 'rgba(255,255,255,0.07)';
  x.lineWidth = 2;
  for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo(W / 2 + (i - 6) * 40, H * 0.72); x.lineTo(W / 2 + (i - 6) * 420, H); x.stroke(); }
  for (let i = 0; i < 8; i++) {
    const p = ((i + t * 1.6) % 8) / 8, y = H * 0.72 + p * p * H * 0.28;
    x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke();
  }
}

/** Words that land one after another; the last part sits on a marker in the brand colour. */
function slam(x: CanvasRenderingContext2D, a: Art, text: string, t: number, top: number, max = 160, rows = 4) {
  const { size, lines } = fit(x, text, W - 200, rows, max);
  const count = lines.flat().length, marked = count > 1 ? Math.min(3, Math.max(1, Math.round(count * 0.3))) : 0;
  const step = Math.min(0.14, 0.9 / count), space = x.measureText(' ').width;
  let n = 0, y = top;
  x.textBaseline = 'alphabetic';
  for (const line of lines) {
    let left = 90;
    for (const word of line) {
      const at = t - n * step, hot = n >= count - marked;
      const width = x.measureText(word).width;
      if (at > 0) {
        const s = 1 + 0.6 * (1 - back(at / 0.28));
        x.save();
        x.globalAlpha = clamp(at / 0.1);
        x.translate(left + width / 2, y - size * 0.35);
        x.scale(s, s);
        if (hot) {
          x.fillStyle = a.accent;
          x.fillRect(-width / 2 - 14, -size * 0.52, (width + 28) * out(at / 0.25), size * 1.04);
        }
        x.fillStyle = hot ? '#07090f' : '#fff';
        x.fillText(word, -width / 2, size * 0.35);
        x.restore();
      }
      left += width + space;
      n++;
    }
    y += size * 1.18;
  }
  return y;
}

function hook(x: CanvasRenderingContext2D, a: Art, t: number) {
  const { size, lines } = fit(x, a.story.hook, W - 200, 4, 160);
  const top = (H - lines.length * size * 1.18) / 2 - 80 + size;
  const y = slam(x, a, a.story.hook, t + 0.3, top);
  if (a.story.sub && t > 0.9) {
    const sub = fit(x, a.story.sub, W - 200, 3, 54);
    x.globalAlpha = out((t - 0.9) / 0.4);
    x.fillStyle = 'rgba(255,255,255,0.82)';
    sub.lines.forEach((l, i) => x.fillText(l.join(' '), 90, y + 40 + i * sub.size * 1.3 + (1 - out((t - 0.9) / 0.4)) * 40));
    x.globalAlpha = 1;
  }
}

function point(x: CanvasRenderingContext2D, a: Art, i: number, t: number) {
  const p = a.story.points[i], n = a.story.points.length;
  x.save();
  x.globalAlpha = 0.9 * out(t / 0.2);
  x.font = font(520);
  x.lineWidth = 5;
  x.strokeStyle = a.accent;
  x.textBaseline = 'alphabetic';
  x.strokeText(String(i + 1), 80 - (1 - out(t / 0.35)) * 500, 760);
  x.restore();
  const y = slam(x, a, p.title, t, 960, 140, 3);
  if (p.line && t > 0.35) {
    const q = out((t - 0.35) / 0.3);
    const body = fit(x, p.line, W - 280, 3, 56);
    const tall = body.lines.length * body.size * 1.35 + 70;
    x.globalAlpha = q;
    x.fillStyle = 'rgba(255,255,255,0.09)';
    x.beginPath(); x.roundRect(90 + (1 - q) * 120, y - 40, W - 180, tall, 26); x.fill();
    x.fillStyle = a.accent;
    x.fillRect(90 + (1 - q) * 120, y - 40, 12, tall);
    x.fillStyle = '#fff';
    body.lines.forEach((l, k) => x.fillText(l.join(' '), 140 + (1 - q) * 120, y + 30 + k * body.size * 1.35));
    x.globalAlpha = 1;
  }
  x.font = font(40);
  x.fillStyle = 'rgba(255,255,255,0.6)';
  x.fillText(`${i + 1} of ${n}`, 90, 1640);
}

/** The finished design, whole: it drops in large and settles, then keeps moving closer. */
function design(x: CanvasRenderingContext2D, a: Art, t: number) {
  const s = Math.min((W - 80) / a.img.width, (H - 420) / a.img.height);
  const scale = s * (1 + 0.35 * (1 - out(t / 0.45)) + 0.012 * t);
  const w = a.img.width * scale, h = a.img.height * scale;
  x.save();
  x.translate(W / 2, H / 2);
  x.rotate(-0.04 * (1 - out(t / 0.45)));
  x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 60;
  x.drawImage(a.img, -w / 2, -h / 2, w, h);
  x.restore();
}

function ending(x: CanvasRenderingContext2D, a: Art, t: number) {
  const { brand, story } = a;
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  let y = 640;
  if (brand.logo) {
    const s = 260 / Math.max(brand.logo.width, brand.logo.height), k = back(t / 0.4);
    x.save();
    x.translate(W / 2, y);
    x.scale(k, k);
    x.fillStyle = '#fff';
    x.beginPath(); x.roundRect(-170, -170, 340, 340, 60); x.fill();
    x.drawImage(brand.logo, -(brand.logo.width * s) / 2, -(brand.logo.height * s) / 2, brand.logo.width * s, brand.logo.height * s);
    x.restore();
    y += 320;
  } else y += 160;
  const name = fit(x, brand.name, W - 180, 2, 90);
  x.fillStyle = '#fff';
  name.lines.forEach((l, i) => x.fillText(l.join(' '), W / 2, y + i * name.size * 1.2));
  y += name.lines.length * name.size * 1.2 + 70;
  if (story.cta) {
    x.font = font(52);
    const width = Math.min(W - 160, x.measureText(story.cta).width + 120), k = 1 + 0.035 * Math.sin(t * 9);
    x.save();
    x.translate(W / 2, y);
    x.scale(k, k);
    x.fillStyle = a.accent;
    x.beginPath(); x.roundRect(-width / 2, -62, width, 124, 62); x.fill();
    x.fillStyle = '#07090f';
    x.fillText(story.cta, 0, 18, width - 60);
    x.restore();
    y += 180;
  }
  if (brand.site) { x.font = font(46, 500); x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillText(brand.site, W / 2, y); }
  x.textAlign = 'left';
}

/** One frame at time t. The same time always gives the same picture. */
export function draw(x: CanvasRenderingContext2D, a: Art, t: number) {
  const tl = timeline(a.story);
  scenery(x, a, t);
  const starts = [tl.hook, ...tl.points.filter((p) => p > 0), tl.design, tl.end];
  const start = starts.filter((s) => s <= t).pop() ?? 0;
  const local = t - start;
  x.save();
  // Every cut arrives with a fast sideways whip and a small shake.
  if (start > 0) x.translate((1 - out(local / 0.2)) * W * 0.6 + (local < 0.3 ? Math.sin(local * 90) * 10 * (1 - local / 0.3) : 0), 0);
  if (start === tl.end) ending(x, a, local);
  else if (start === tl.design) design(x, a, local);
  else if (start === tl.hook) hook(x, a, local);
  else point(x, a, tl.points.indexOf(start), local);
  x.restore();
  if (start > 0 && local < 0.14) { x.fillStyle = `rgba(255,255,255,${0.45 * (1 - local / 0.14)})`; x.fillRect(0, 0, W, H); }
  // One bar per scene along the top.
  const width = (W - 120 - (starts.length - 1) * 12) / starts.length;
  starts.forEach((s, i) => {
    const next = starts[i + 1] ?? SECONDS, left = 60 + i * (width + 12);
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(left, 110, width, 8);
    x.fillStyle = '#fff'; x.fillRect(left, 110, width * clamp((t - s) / (next - s)), 8);
  });
}

/** A short beat made in the browser: kick and hat at 120 a minute, a whoosh into each cut. No licensed music. */
export function beat(ctx: BaseAudioContext, to: AudioNode, at: number, cuts: number[]) {
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(to);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const hit = (when: number, length: number, level: number, source: AudioScheduledSourceNode, via: AudioNode, rise = 0.005) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(level, when + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, when + length);
    via.connect(g); g.connect(master);
    source.start(when); source.stop(when + length + 0.02);
  };
  const tone = (when: number, from: number, end: number, length: number, level: number, type: OscillatorType = 'sine') => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, when);
    o.frequency.exponentialRampToValueAtTime(end, when + length);
    hit(when, length, level, o, o);
  };
  const hiss = (when: number, length: number, level: number, kind: BiquadFilterType, from: number, end: number, rise?: number) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    f.type = kind;
    f.frequency.setValueAtTime(from, when);
    f.frequency.exponentialRampToValueAtTime(end, when + length);
    s.connect(f);
    hit(when, length, level, s, f, rise);
  };
  const bass = [55, 55, 65.4, 49];
  for (let i = 0; i < SECONDS * 2; i++) {
    const when = at + i / 2;
    tone(when, 150, 45, 0.22, 0.9);
    hiss(when + 0.25, 0.06, 0.18, 'highpass', 7000, 9000);
    tone(when + 0.25, bass[Math.floor(i / 4) % 4], bass[Math.floor(i / 4) % 4], 0.22, 0.22, 'triangle');
  }
  for (const c of cuts) if (c > 0.3) { hiss(at + c - 0.25, 0.4, 0.35, 'bandpass', 400, 5000, 0.25); tone(at + c, 90, 35, 0.35, 0.8); }
}

// Instagram wants MP4; browsers that cannot record it give WebM.
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export type Source = { media: string; copy: any; brand: { name: string; site?: string; logo?: string } };

async function load(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

type Props = { media: string; name: string; copy: any; brand: { name: string; site?: string; logo?: string } };

export async function record({ media, copy, brand }: Source, audio: AudioContext | null, progress: (p: number) => void) {
  const img = await load(media);
  // A logo that fails to load must not stop the reel.
  const logo = brand.logo ? await load(brand.logo).catch(() => undefined) : undefined;
  await Promise.all([document.fonts.load("700 100px 'DM Sans'"), document.fonts.load("500 50px 'DM Sans'")]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d')!;
  const type = TYPES.find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot record video. Use an up to date Chrome, Edge or Safari.');
  const site = String(brand.site ?? '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/.*$/, '');
  const art: Art = { img, back: backdrop(img), accent: accentOf(img), story: storyOf(copy), brand: { name: brand.name, site, logo } as Brand };
  draw(x, art, 0);
  const stream = canvas.captureStream(30);
  const out = audio?.createMediaStreamDestination();
  if (out) stream.addTrack(out.stream.getAudioTracks()[0]);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((done) => { recorder.onstop = () => done(); });
  recorder.start();
  if (audio && out) beat(audio, out, audio.currentTime + 0.02, timeline(art.story).cuts);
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

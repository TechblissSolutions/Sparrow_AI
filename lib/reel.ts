/** A 9 second reel drawn on a canvas: hook, points one at a time, the design, end card. Runs in the browser. */
export const SECONDS = 9;
export const W = 1080, H = 1920;

export type Brand = { name: string; site: string; logo?: CanvasImageSource & { width: number; height: number } };
export type Story = { hook: string; sub: string; points: { title: string; line: string }[]; cta: string; type: string };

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
    type: tidy(d.type) || 'picture',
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
  for (; size > 34; size -= 4) {
    x.font = font(size);
    const lines = wrap(x, text, width);
    if (lines.length <= max && lines.every((l) => x.measureText(l.join(' ')).width <= width)) return { size, lines };
  }
  x.font = font(size);
  return { size, lines: wrap(x, text, width) };
}

export type Colours = { primary: string; warm: string };

/** The strongest cool and warm colour in the design, so the reel wears the same colours as the post. */
export function coloursOf(img: CanvasImageSource): Colours {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data;
  const found = { primary: [0, 0, 0, 0], warm: [0, 0, 0, 0] };
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]], max = Math.max(r, g, b), gap = max - Math.min(r, g, b);
    if (gap < 110 || max < 130) continue;
    const sum = found[r > b ? 'warm' : 'primary'];
    sum[0] += r * gap; sum[1] += g * gap; sum[2] += b * gap; sum[3] += gap;
  }
  const hex = (s: number[], or: string) => (s[3] > 2000 ? `#${s.slice(0, 3).map((v) => Math.round(v / s[3]).toString(16).padStart(2, '0')).join('')}` : or);
  return { primary: hex(found.primary, '#048cdc'), warm: hex(found.warm, '#fc9c04') };
}

export type Art = { img: CanvasImageSource & { width: number; height: number }; colours: Colours; seed: number; story: Story; brand: Brand };

const INK = '#12395f';

/** A glossy block of coloured glass. */
function glass(x: CanvasRenderingContext2D, left: number, top: number, w: number, h: number, colour: string, r = 30) {
  x.save();
  x.shadowColor = colour; x.shadowBlur = 45; x.shadowOffsetY = 18;
  x.fillStyle = colour;
  x.beginPath(); x.roundRect(left, top, w, h, r); x.fill();
  x.restore();
  const shine = x.createLinearGradient(0, top, 0, top + h);
  shine.addColorStop(0, 'rgba(255,255,255,0.34)');
  shine.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  shine.addColorStop(1, 'rgba(255,255,255,0.2)');
  x.fillStyle = shine;
  x.beginPath(); x.roundRect(left + 5, top + 5, w - 10, h - 10, Math.max(4, r - 5)); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 3;
  x.beginPath(); x.roundRect(left + 2, top + 2, w - 4, h - 4, r - 2); x.stroke();
}

function glint(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, colour: string) {
  x.fillStyle = colour;
  x.beginPath();
  x.moveTo(cx, cy - r);
  for (const [qx, qy, ex, ey] of [[0.14, -0.14, 1, 0], [0.14, 0.14, 0, 1], [-0.14, 0.14, -1, 0], [-0.14, -0.14, 0, -1]]) x.quadraticCurveTo(cx + qx * r, cy + qy * r, cx + ex * r, cy + ey * r);
  x.fill();
}

/** A white stage with the brand's two lights, glints and a lit floor. */
function scenery(x: CanvasRenderingContext2D, a: Art, t: number) {
  const { primary, warm } = a.colours;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W, H);
  const pool = (cx: number, cy: number, r: number, colour: string) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `${colour}66`);
    g.addColorStop(1, `${colour}00`);
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
  };
  pool(W * (0.85 + 0.1 * Math.sin(t * 0.8)), 160, 900, primary);
  pool(W * 0.1, H * (0.62 + 0.05 * Math.cos(t * 0.7)), 700, warm);
  pool(W / 2, 1600, 620, primary);
  x.strokeStyle = `${primary}66`; x.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    const p = ((i + t * 0.8) % 3) / 3;
    x.globalAlpha = 1 - p;
    x.beginPath(); x.ellipse(W / 2, 1620, 220 + p * 520, 36 + p * 90, 0, 0, Math.PI * 2); x.stroke();
  }
  x.globalAlpha = 1;
  for (let i = 0; i < 9; i++) {
    const n = (a.seed + i * 137) % 1000, pulse = 0.5 + 0.5 * Math.sin(t * 3 + i);
    glint(x, i % 2 ? 30 + (n % 90) : W - 30 - (n % 90), 200 + ((n * 7) % 1450), 10 + pulse * 18, i % 3 ? primary : warm);
  }
}

/** Logo on top, contact bar below: the same on every scene. */
function frame(x: CanvasRenderingContext2D, a: Art) {
  const { brand, colours } = a;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const logo = brand.logo, wide = logo ? logo.width / logo.height > 2 : false;
  if (logo) {
    const s = Math.min((wide ? 520 : 150) / logo.width, 150 / logo.height);
    x.globalCompositeOperation = 'multiply';
    x.drawImage(logo, W / 2 - (logo.width * s) / 2, 160, logo.width * s, logo.height * s);
    x.globalCompositeOperation = 'source-over';
  }
  if (!wide) { x.fillStyle = INK; x.font = font(46); x.fillText(brand.name, W / 2, logo ? 350 : 240, W - 160); }
  x.fillStyle = colours.warm;
  x.fillRect(0, H - 150, W, 10);
  x.fillStyle = colours.primary;
  x.fillRect(0, H - 140, W, 140);
  x.fillStyle = '#fff'; x.font = font(48);
  x.fillText(brand.site || brand.name, W / 2, H - 70, W - 120);
  x.textAlign = 'left';
  x.textBaseline = 'alphabetic';
}

/** Words that rise into place one after another, centred. Returns the height used. */
function words(x: CanvasRenderingContext2D, text: string, t: number, top: number, colour: string, size: number, rows: number) {
  const f = fit(x, text, W - 160, rows, size), space = x.measureText(' ').width, step = Math.min(0.09, 0.6 / Math.max(1, text.split(' ').length));
  x.textBaseline = 'alphabetic';
  x.fillStyle = colour;
  let n = 0;
  f.lines.forEach((line, row) => {
    let left = W / 2 - x.measureText(line.join(' ')).width / 2;
    for (const word of line) {
      const at = clamp((t - n++ * step) / 0.3);
      x.globalAlpha = at;
      x.fillText(word, left, top + f.size + row * f.size * 1.16 + (1 - back(at)) * 60);
      left += x.measureText(word).width + space;
    }
  });
  x.globalAlpha = 1;
  return f.lines.length * f.size * 1.16;
}

/** The picture of the design itself, without its headline and footer, slowly moving. */
function hero(x: CanvasRenderingContext2D, a: Art, t: number, top: number, height: number) {
  const { img } = a, sy = img.height * 0.3, sh = img.height * 0.56;
  const zoom = 1.04 + 0.04 * t, side = a.seed % 2 ? 1 : -1;
  const s = Math.max((W - 100) / img.width, height / sh) * zoom;
  x.save();
  x.shadowColor = 'rgba(10,50,100,0.35)'; x.shadowBlur = 50; x.shadowOffsetY = 20;
  x.fillStyle = '#fff';
  x.beginPath(); x.roundRect(50, top, W - 100, height, 44); x.fill();
  x.shadowColor = 'transparent';
  x.clip();
  x.drawImage(img, 0, sy, img.width, sh, W / 2 - (img.width * s) / 2 + side * (t * 18 - 30), top + height / 2 - (sh * s) / 2, img.width * s, sh * s);
  x.restore();
}

/** One object for each point, built the way its kind of diagram reads. `shown` is how many have arrived. */
function objects(x: CanvasRenderingContext2D, a: Art, shown: number, local: number) {
  const { points, type } = a.story, { primary, warm } = a.colours, n = points.length;
  const label = (text: string, left: number, top: number, w: number, h: number, colour: string) => {
    const f = fit(x, text, w - 50, 3, 54);
    x.fillStyle = colour; x.textAlign = 'center'; x.textBaseline = 'middle';
    f.lines.forEach((l, i) => x.fillText(l.join(' '), left + w / 2, top + h / 2 + (i - (f.lines.length - 1) / 2) * f.size * 1.15));
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  };
  for (let i = 0; i < shown; i++) {
    const p = back(i === shown - 1 ? local / 0.4 : 1), colour = i === n - 1 ? warm : primary;
    if (type === 'funnel') {
      const w = 940 - i * (420 / Math.max(1, n - 1)), top = 780 + i * 210;
      glass(x, (W - w * p) / 2, top, w * p, 180, colour, 90);
      label(points[i].title, (W - w) / 2, top, w, 180, '#fff');
    } else if (type === 'stairs') {
      const h = 170, top = 1440 - i * 220, left = 70 + i * (220 / Math.max(1, n - 1));
      glass(x, left, top + (1 - p) * 300, 720, h, colour);
      label(points[i].title, left, top + (1 - p) * 300, 720, h, '#fff');
    } else {
      const top = 800 + i * 210, left = 80 + (1 - p) * (i % 2 ? 900 : -900);
      glass(x, left, top, 920, 180, '#ffffff');
      x.strokeStyle = `${primary}77`; x.lineWidth = 3;
      x.beginPath(); x.roundRect(left, top, 920, 180, 30); x.stroke();
      glass(x, left + 30, top + 42, 96, 96, colour, 48);
      x.fillStyle = '#fff'; x.font = font(52); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(type === 'versus' ? '\u2713' : type === 'leak' ? '!' : String(i + 1), left + 78, top + 92);
      x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      label(points[i].title, left + 150, top, 750, 180, INK);
    }
  }
}

/** One frame at time t. The same time always gives the same picture. */
export function draw(x: CanvasRenderingContext2D, a: Art, t: number) {
  const tl = timeline(a.story), { story, colours } = a;
  const picture = story.type === 'picture' || story.type === 'system';
  scenery(x, a, t);
  if (t >= tl.end) {
    const local = t - tl.end;
    words(x, story.cta || story.hook, local, 640, colours.warm, 110, 4);
    const k = back(local / 0.4) * (1 + 0.03 * Math.sin(t * 9));
    x.save(); x.translate(W / 2, 1300); x.scale(k, k);
    glass(x, -360, -75, 720, 150, colours.primary, 75);
    x.fillStyle = '#fff'; x.font = font(52); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(a.brand.site || a.brand.name, 0, 4, 660);
    x.restore();
  } else if (t >= tl.design) {
    // The finished post, whole.
    const local = t - tl.design, s = Math.min((W - 60) / a.img.width, 1300 / a.img.height) * (1 + 0.25 * (1 - out(local / 0.4)) + 0.01 * local);
    x.save(); x.shadowColor = 'rgba(10,50,100,0.4)'; x.shadowBlur = 60;
    x.drawImage(a.img, W / 2 - (a.img.width * s) / 2, 1080 - (a.img.height * s) / 2, a.img.width * s, a.img.height * s);
    x.restore();
  } else {
    const shown = tl.points.filter((p) => p <= t).length, first = tl.points[0] ?? tl.design;
    if (picture) hero(x, a, t, 880, 820);
    if (t < first || !shown) {
      const h = words(x, story.hook, t + 0.3, 420, colours.warm, 104, 3);
      if (story.sub && t > 0.7) words(x, story.sub, t - 0.7, 420 + h + 10, colours.primary, 50, 2);
    } else {
      words(x, story.hook, 9, 420, colours.warm, 66, 2);
      if (picture) {
        // The newest point sits on glass across the picture.
        const local = t - tl.points[shown - 1], p = back(local / 0.35);
        glass(x, 90, 1520 + (1 - p) * 500, 900, 180, shown === tl.points.length ? colours.warm : colours.primary);
        words(x, story.points[shown - 1].title, local, 1535 + (1 - p) * 500, '#fff', 58, 2);
      } else objects(x, a, shown, t - tl.points[shown - 1]);
    }
  }
  frame(x, a);
  // A flash of light on every cut.
  const cut = [...tl.cuts].filter((c) => c <= t).pop();
  if (cut !== undefined && t - cut < 0.12) { x.fillStyle = `rgba(255,255,255,${0.5 * (1 - (t - cut) / 0.12)})`; x.fillRect(0, 0, W, H); }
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
  const story = storyOf(copy);
  const art: Art = { img, colours: coloursOf(img), seed: [...story.hook].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), story, brand: { name: brand.name, site, logo } as Brand };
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

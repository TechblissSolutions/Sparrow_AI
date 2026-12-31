// A second look at every generated design before it is saved.
import { askVision } from './ai';
import type { Copy } from './artwork';
import type { Guide } from './guide';

export type Review = { pass: boolean; issues: string[] };

export async function reviewDesign(img: { mime: string; data: Buffer }, copy: Copy, guide: Guide, aspect: string, setting = ''): Promise<Review> {
  if (process.env.IMAGE_REVIEW === 'off') return { pass: true, issues: [] };
  const lines = [copy.headline, copy.subline, ...(copy.points ?? []), copy.festival ? '' : copy.cta].map((x) => String(x ?? '').trim()).filter(Boolean);
  const out = await askVision<any>(`You are a strict creative director reviewing a social media design before it is published. Format ${aspect}.
${lines.length ? `The ONLY text allowed on the design, each line exactly once and spelled exactly (check every letter and every Devanagari or other script sign): ${lines.map((l) => `"${l}"`).join(' | ')}.` : 'The design must contain no text at all.'}
Fail it for any of these: a required line missing, misspelled or repeated; any extra words, numbers, fake logos, badges or partner marks; writing or scribbles on a whiteboard, screen or paper inside the picture; text in the top 20% or bottom 9% of the canvas, or touching the edges; low contrast text; the picture sitting inside a box, card or frame instead of filling the canvas; a pasted-on flat colour panel (a clean smooth sky or studio backdrop behind a hero object is correct); a hard horizontal edge or band across the picture; ${setting ? `a background that does not show this industry (${setting}), such as a landmark, a generic city view or an unrelated place; ` : ''} distorted hands, faces or objects; ${guide.palette ? `colours far from the brand colours ${Object.values({ p: guide.palette.primary, s: guide.palette.secondary, a: guide.palette.accent }).join(', ')}` : 'a muddy or clashing colour mix'}.
Reply with JSON only: {"pass":true or false,"issues":["short, specific fixes, at most 4"]}`, [{ mime: img.mime, data: img.data.toString('base64') }]);
  // If the check itself cannot run, the design is kept rather than blocked.
  if (!out) return { pass: true, issues: [] };
  const issues = (Array.isArray(out.issues) ? out.issues : []).map((x: unknown) => String(x).slice(0, 140)).slice(0, 4);
  return { pass: out.pass === true && !issues.length, issues };
}

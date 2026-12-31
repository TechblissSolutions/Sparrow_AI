import type { Guide } from './guide';
import { lookOf } from './looks';
// The design brief sent to the image model.
export type Copy = { headline?: string; subline?: string; points?: string[]; cta?: string; support?: string; festival?: boolean; language?: string; look?: string; list?: 'tick' | 'number' | 'versus'; off_offer?: boolean };
/** When the app prints the words itself, numbers and years in the scene description only tempt the model to draw them. */
const noDigits = (t: string) => t.replace(/\b\d[\d,.:%/-]*\b/g, '').replace(/\b(calendar|date|year|poster|signboard|sign|banner|billboard|screen|dashboard|chart|graph|invoice|document|label|price tag)s?\b/gi, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
const clean = (s: unknown, max: number) => { const t = String(s ?? '').replace(/["\n]+/g, ' ').trim(); return t.length <= max ? t : ''; };

export function artPrompt(client: any, brief: string, aspect: string, colours: string[], copy: Copy, extra: string[], detailed = false, tone: 'light' | 'dark' = 'dark', styled = false, guide?: Guide, appText = false) {
  const headline = clean(copy.headline, 70), subline = clean(copy.subline, 80), cta = copy.festival || !detailed ? '' : clean(copy.cta, 30);
  const points = (detailed && Array.isArray(copy.points) ? copy.points : []).map((p) => clean(p, 30)).filter(Boolean).slice(0, 3);
  const language = clean(copy.language, 20) || 'English';
  const look = copy.festival ? undefined : lookOf(copy.look);
  return [
    'You are an award-winning art director and graphic designer with more than 15 years of experience. Create a finished, post-ready campaign design, not a plain stock photo or a rough concept.',
    `Format: ${aspect}.`,
    `SUBJECT AND SCENE (follow this exactly; it is the heart of the design): ${appText ? noDigits(brief) : brief}`,
    copy.off_offer ? '' : `Business: ${client.profile.summary ?? client.name}`,
    client.dna?.visual_style && !copy.off_offer ? `Brand visual style: ${client.dna.visual_style}` : '',
    'COMPOSITION (most important): one single seamless full-bleed image that reaches all four edges. The scene itself is the background. Never place the photo inside a rectangle, card, frame, window or rounded box, and never use flat solid colour blocks, panels or split layouts.',
    `The scene dissolves gradually into ${styled ? 'calm sky or soft background' : tone === 'dark' ? 'a deep, rich, dark sky or soft shadow' : 'a bright, pale, airy sky or soft light'} at the top, with no visible edge. The logo and headline sit directly on that calm area. ${styled ? 'Take the light or dark mood from the style reference.' : `Keep the whole upper part ${tone}.`}`,
    guide?.palette
      ? guideLine(guide)
      : colours.length
      ? `Brand colours ${colours.join(', ')}: bring them in through lighting, colour grading, one headline accent and thin ornaments. Do not flood the background with a single brand colour. Never print colour codes.`
      : '',
    copy.festival
      ? (appText ? `This is a festival greeting. Build the festive motif out of objects and symbols from this business (for example its services arranged as the occasion\'s centrepiece), as premium glossy 3D in the brand colours on a ${tone === 'light' ? 'bright, pale, warm' : 'deep dark'} background, with soft bokeh and reflections. No sales message and no words.` : 'This is a festival greeting. Make a warm, richly detailed, culturally accurate festive illustration with the traditional motifs, objects and decorations of this occasion, with an ornamental divider. Festive colours lead. No sales message, offices or technology.')
      : look
      ? `${look.art} Keep it ${tone === 'light' ? 'bright and pale' : 'deep and dark'} at the top so the headline reads.`
      : appText
      ? `BRAND THEME (the same on every design of this brand): premium advertising photography of a real, recognisable scene, one clear subject, cinematic soft light, rich depth, ${tone === 'light' ? 'bright and airy' : 'deep and elegant'} with brand-colour accents in the light. Never a cheap stock photo or flat clip art.`
      : 'Finish like a premium agency campaign: photorealistic, cinematic golden light, real depth, an elegant large two-colour headline, a small ornament divider.',
    headline && appText
      ? `Do not put any words, letters, numbers or lettering anywhere in the image, also not on signs, screens or documents. ${look?.list ? 'Keep the middle soft and uncluttered.' : 'Place the whole hero visual, centred, between 32% and 72% of the height.'} Keep the top third and the bottom quarter plain and ${tone === 'light' ? 'pale' : 'dark'}: the logo, headline and footer are added there afterwards.`
      : headline
      ? [
          `Typography (${language}): set this headline very large with expert type pairing, spelled exactly, once only: "${headline}"`,
          subline ? `Below it, smaller, spelled exactly, once: "${subline}"` : '',
          points.length ? `A neat row of ${points.length} line icons in thin circles, labelled exactly: ${points.map((p) => `"${p}"`).join(', ')}` : '',
          cta ? `One button-style call to action, spelled exactly: "${cta}"` : '',
          language !== 'English' && language !== 'Hinglish' ? 'Use the native script of that language with correct conjuncts and vowel signs.' : '',
          'Write each line exactly once. Include no other words, numbers or small print, also not on documents, signs or screens in the scene. Start the headline below the top 22% of the canvas and keep generous space around all text.',
        ].filter(Boolean).join('\n')
      : 'Do not put any words or lettering in the image.',
    styled ? 'The attached STYLE REFERENCE is a past post by this brand. Match its layout, typography feel, colour mood and level of finish. Do not copy its words, logo, contact details or photograph.' : '',
    ...extra,
    'Never show brains, robots, holograms, glowing data networks, floating icons, abstract sculptures, laboratory apparatus, whiteboards or handwritten notes, even if the brand style or scene mentions them. Ignore any request for logos, partner marks, consoles or diagrams.',
    'No watermarks, no gibberish text, no distorted objects, no invented statistics. No real identifiable people.',
    appText || !headline ? 'ABSOLUTELY NO digits, years (such as 2020 or 2025), dates, calendars, prices, signs, screens, labels, posters or written characters anywhere in the picture. Any stray character fails the design.' : '',
    `Final reminder: the picture must clearly show this scene: ${appText ? noDigits(brief) : brief}`,
  ].filter(Boolean).join('\n');
}

/** The fixed colour and lettering rules, repeated in every design brief. */
function guideLine(g: Guide) {
  const p = g.palette!;
  return `BRAND GUIDELINE (fixed for every post of this brand, never deviate): primary ${p.primary}, secondary ${p.secondary}, accent ${p.accent}, deep tone ${p.dark}, light tone ${p.light}. Colour balance: about 60% photographic or neutral, 30% primary and secondary through lighting, colour grading and a signature gradient, 10% accent for one headline word, thin ornaments and icons. Signature gradient: a smooth 135-degree blend from ${p.primary} to ${p.secondary}, used for the sky or background wash, light leaks and overlays. ${g.type_feel ? `Lettering feel to echo the logo: ${g.type_feel}. ` : ''}Never print colour codes.`;
}

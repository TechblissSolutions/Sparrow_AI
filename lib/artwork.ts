import type { Guide } from './guide';
import { lookOf } from './looks';
import { greetingIdea } from './themes';
// The design brief sent to the image model.
export type Diagram = { type: 'system' | 'leak' | 'stairs' | 'versus' | 'matrix' | 'equation' | 'funnel'; labels: string[]; note?: string; muted?: string; keyword?: string; cards?: { title?: string; tag?: string; rows?: string[] }[]; layer?: { title?: string; steps?: string[] }; left?: { title?: string; lines?: string[] }; right?: { title?: string; lines?: string[] } };
export type Copy = { variant?: number; diagram?: Diagram; headline?: string; subline?: string; points?: string[]; cta?: string; support?: string; festival?: boolean; language?: string; look?: string; list?: 'tick' | 'number' | 'versus'; off_offer?: boolean; serif?: boolean; subject?: string };
/** When the app prints the words itself, numbers and years in the scene description only tempt the model to draw them. */
const noDigits = (t: string) => t.replace(/\b\d[\d,.:%/-]*\b/g, '').replace(/\b(calendar|date|year|poster|signboard|sign|banner|billboard|screen|dashboard|chart|graph|invoice|document|label|price tag)s?\b/gi, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
const clean = (s: unknown, max: number) => { const t = String(s ?? '').replace(/["\n]+/g, ' ').trim(); return t.length <= max ? t : ''; };

/** The world every background of a brand is set in: its own industry, whatever the post is about. */
export function industry(client: any) {
  const what = [client.profile?.summary, (client.profile?.offerings ?? []).join(', ')].filter(Boolean).join(' Offerings: ').slice(0, 400);
  return `${what || client.name}${client.timezone === 'Asia/Kolkata' ? ' (located in India)' : ''}`;
}

/** Land, property and building trades are sold with open sky and greenery, not with a brand-colour wash over the whole picture. */
export const outdoors = (client: any) => /\b(plots?|land|warehous\w*|industrial|propert\w*|real estate|realty|construction|builders?|farm\w*|agri\w*|landscap\w*|resorts?|homestay|solar)\b/i.test(industry(client));
const NATURE = 'COLOURS (required): bright, true natural daylight colours, fresh and vivid: a clear blue sky that is very pale at the top with soft white clouds, rich green grass and trees, clean white and grey buildings. The brand colour appears only as a small accent on an object. No sepia, brown, orange or copper colour cast, no sunset and no night.';

/** How the hero artwork is styled for each kind of business. */
export function craft(client: any) {
  const what = industry(client);
  if (/\b(software|cloud|saas|cyber\w*|workspace|automation|AI|CRM|telephony|managed IT)\b/i.test(what)) return { tech: true, style: 'Bright high-gloss 3D render: glass and glossy enamel objects in the brand colours on a white reflective technology floor, glowing circuit lines, soft white light, a pale modern skyline far behind.' };
  if (/\b(laptops?|computers?|hardware|desktops?|printers?)\b/i.test(what)) return { tech: false, style: 'Premium product photography: realistic devices, carefully arranged equipment, studio lighting and tactile materials.' };
  if (/\b(industrial|warehous\w*|factor\w*|infrastructure|manufactur\w*)\b/i.test(what)) return { tech: false, style: 'Architectural precision, realistic industrial buildings, engineering detail, dramatic perspective and a sense of scale.' };
  if (outdoors(client)) return { tech: false, style: 'Architectural photography, premium materials, cinematic light and aspirational storytelling.' };
  return { tech: false, style: 'Commercial advertising photography with realistic materials and considered light.' };
}

/** The standing creative direction for every design of every brand. */
export const direction = (client: any) => `CREATIVE DIRECTION: you lead a premium advertising agency. The hero artwork is the advertisement: it must stop someone scrolling and stay impressive with all text removed. Build one original visual metaphor that joins what this business sells with the subject of the post. Compose in three layers: a FOREGROUND of relevant detail that frames the subject, a large, richly detailed HERO in the middle that dominates the canvas, and a BACKGROUND with atmosphere and depth. Every element must serve the idea. ${craft(client).style} Realistic materials and reflections, natural soft shadows, selective depth of field, a few subtle particles or bokeh, premium colour grading. Avoid empty, minimal or template layouts, flat vector art, clipart, cheap gradients, random decorations and clutter.`;

export const tradeOf = (client: any) => (outdoors(client) ? 'land' as const : craft(client).tech ? 'tech' as const : 'other' as const);

/** A greeting is the brand's own hero composite with a light touch of the occasion. Each option takes a different idea. */
export function greetingScene(client: any, occasion: string, n = 0) {
  const trade = tradeOf(client);
  const offering = trade === 'land' ? 'The offering shown is a small industrial park with modern warehouses, a wide internal road, a gate and green trees'
    : trade === 'tech' ? 'The setting is the everyday workplace of the businesses it serves. No land plots, buildings as products, keys or location pins'
    : "The offering shown is this business's own products or workplace";
  const touch = /new year/i.test(occasion) ? 'Golden first-morning sunlight breaks from behind it, with a few fine golden light specks in the air.'
    : /christmas/i.test(occasion) ? 'One small decorated Christmas tree with a star stands within the composition.'
    : /diwali|deepavali/i.test(occasion) ? 'A few small real clay diyas with marigold petals glow around its base.'
    : `One small, true-to-life symbol of ${occasion || 'the occasion'} sits within the composition.`;
  return `${greetingIdea(n, trade)}. ${offering}${client.timezone === 'Asia/Kolkata' ? ', in India' : ''}. ${touch} One bold, clean hero composite with real depth, like a premium advertisement.`;
}

export function artPrompt(client: any, brief: string, aspect: string, colours: string[], copy: Copy, extra: string[], detailed = false, tone: 'light' | 'dark' = 'dark', styled = false, guide?: Guide, appText = false) {
  const headline = clean(copy.headline, 70), subline = clean(copy.subline, 80), cta = copy.festival || !detailed ? '' : clean(copy.cta, 30);
  const points = (detailed && Array.isArray(copy.points) ? copy.points : []).map((p) => clean(p, 30)).filter(Boolean).slice(0, 3);
  const language = clean(copy.language, 20) || 'English';
  const look = copy.festival ? undefined : lookOf(copy.look);
  // A greeting's written scene tends to fill up with clocks, fireworks and odd sculptures, so it is replaced by a known recipe.
  const scene = copy.festival && appText ? greetingScene(client, headline, copy.variant) : brief;
  return [
    'You are an award-winning art director and graphic designer with more than 15 years of experience. Create a finished, post-ready campaign design, not a plain stock photo or a rough concept.',
    `Format: ${aspect}.`,
    `SUBJECT AND SCENE (follow this exactly; it is the heart of the design): ${appText ? noDigits(scene) : scene}`,
    `INDUSTRY BACKGROUND (required on every design, above any scene described): the hero object and everything around it belong to this business's own industry, so a viewer can tell the trade at a glance. The backdrop behind it may be clean sky or a smooth colour. Industry: ${industry(client)}. An occasion or topic happens in that place. Where the scene above names a landmark, monument, city skyline or other unrelated place, use an industry place instead${client.timezone === 'Asia/Kolkata' ? ', in India' : ''}. This is background only, not a sales message.`,
    client.dna?.visual_style && !copy.off_offer && !outdoors(client) ? `Brand visual style: ${client.dna.visual_style}` : '',
    'COMPOSITION (most important): one single seamless full-bleed image that reaches all four edges. The scene itself is the background. Never place the photo inside a rectangle, card, frame, window or rounded box, and never use flat solid colour blocks, panels or split layouts.',
    `The scene dissolves gradually into ${styled ? 'calm sky or soft background' : tone === 'dark' ? 'a deep, rich, dark sky or soft shadow' : 'a bright, pale, airy sky or soft light'} at the top, with no visible edge. The logo and headline sit directly on that calm area. ${styled ? 'Take the light or dark mood from the style reference.' : `Keep the whole upper part ${tone}.`}`,
    outdoors(client) && !styled
      ? NATURE
      : guide?.palette
      ? guideLine(guide)
      : colours.length
      ? `Brand colours ${colours.join(', ')}: bring them in through lighting, colour grading, one headline accent and thin ornaments. Do not flood the background with a single brand colour. Never print colour codes.`
      : '',
    copy.festival
      ? (appText ? 'This is a festival greeting: elegant and premium, with the hero composite as the single focus. Never build shapes out of produce, materials or flowers, and no rangoli, clocks, fireworks or lanterns. No sales message, no words and no company logos or brand marks.' : 'This is a festival greeting. A warm, richly detailed, culturally accurate festive scene set in a place from the industry above, with the traditional decorations of this occasion and an ornamental divider. No sales message.')
      : look
      ? `${look.list && craft(client).tech ? 'LOOK: an infographic backdrop: a smooth, rich brand-colour studio gradient with a few small, detailed 3D objects related to the subject along the edges and the bottom only, and a calm empty centre, because cards with text are added there.' : look.art} Keep it ${tone === 'light' ? 'bright and pale' : 'deep and dark'} at the top so the headline reads.`
      : appText
      ? `FINISH: premium campaign art, one clear subject, considered light, rich depth, ${tone === 'light' ? 'bright and airy' : 'deep and elegant'} with brand-colour accents. Follow the creative idea when one is given. Never a cheap stock photo or flat clip art.`
      : 'Finish like a premium agency campaign: photorealistic, cinematic golden light, real depth, an elegant large two-colour headline, a small ornament divider.',
    headline && appText
      ? copy.festival
        ? `Do not put any words, letters, numbers or lettering anywhere in the image. The top 45% is open, ${tone === 'light' ? 'pale' : 'dark'} sky or soft background with nothing rising into it: the logo and greeting go there. The hero composite is large and sits between 45% and 85% of the height; the setting continues to the bottom edge, and the lowest 14% holds only ground or soft background, because a slim footer fades in over it.`
        : `Do not put any words, letters, numbers or lettering anywhere in the image, also not on signs, screens or documents. ${look?.list ? 'Keep the middle soft and uncluttered.' : 'Make the hero artwork large: it fills the canvas from about 28% to 86% of the height, edge to edge in its setting.'} Keep only the top 27% calm and ${tone === 'light' ? 'pale' : 'dark'}, part of the same atmosphere, for the logo and headline. Continue the scene to the bottom edge; the lowest 14% holds only foreground ground or texture, because a slim footer fades in over it.`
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
    craft(client).tech ? 'Never show brains, humanoid robots, laboratory apparatus, whiteboards or handwritten notes. Ignore any request for logos or partner marks.' : 'Never show brains, robots, holograms, glowing data networks, floating icons, abstract sculptures, laboratory apparatus, whiteboards or handwritten notes, even if the brand style or scene mentions them. Ignore any request for logos, partner marks, consoles or diagrams.',
    craft(client).tech && !styled && !outdoors(client) ? `LOOK OF THIS BRAND (overrides any scene, metaphor or brand style above): a bright, clean, high-gloss 3D render in a white and pale blue space. Objects are glossy glass and enamel in ${colours.slice(0, 2).join(' and ') || 'the brand colours'}, lit with bright rims and small glints, on a reflective white floor with thin glowing circuit lines. Show the idea of the subject with modern digital objects only. Never wood, brass, copper, bronze, leather, paper, envelopes in trays, pipes, gears, antique or vintage machinery, dim rooms or dark backgrounds.` : '',
    'No watermarks, no gibberish text, no distorted objects, no invented statistics. No real identifiable people.',
    appText || !headline ? 'ABSOLUTELY NO digits, years (such as 2020 or 2025), dates, calendars, prices, signs, screens, labels, posters or written characters anywhere in the picture. Any stray character fails the design.' : '',
    `Final reminder: show this idea, set in a real place from the business's industry: ${appText ? noDigits(scene) : scene}`,
  ].filter(Boolean).join('\n');
}

/** The fixed colour and lettering rules, repeated in every design brief. */
function guideLine(g: Guide) {
  const p = g.palette!;
  return `BRAND GUIDELINE (fixed for every post of this brand, never deviate): primary ${p.primary}, secondary ${p.secondary}, accent ${p.accent}, deep tone ${p.dark}, light tone ${p.light}. Colour balance: about 60% photographic or neutral, 30% primary and secondary through lighting, colour grading and a signature gradient, 10% accent for one headline word, thin ornaments and icons. Signature gradient: a smooth 135-degree blend from ${p.primary} to ${p.secondary}, used for the sky or background wash, light leaks and overlays. ${g.type_feel ? `Lettering feel to echo the logo: ${g.type_feel}. ` : ''}Never print colour codes.`;
}

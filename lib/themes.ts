// A brand keeps its logo, colours and footer, but each design takes a different creative idea, so a feed never repeats itself.
type Tone = 'light' | 'dark';
export type Theme = { id: string; tone: Tone; serif?: boolean; scene: string };
// Each idea is one bold hero composite, built from what the business sells: the style its clients recognise as a finished advertisement.
const IDEAS: { id: string; serif?: boolean; scene: string }[] = [
  { id: 'slab', scene: 'a cut-out block of ground, with soil layers on its sides and fresh green on top, carrying a richly detailed 3D model of the offering, floating slightly above a soft shadow' },
  { id: 'marker', scene: 'one oversized glossy 3D symbol that a customer links to this offering at once (for land a metal location pin, for possession a key, for protection a shield), in brand colour and polished metal, standing over a real aerial or wide view of the place' },
  { id: 'hand', serif: true, scene: 'a real open human hand holding a finely detailed miniature of the offering, photographed large and close, with anatomically correct fingers' },
  { id: 'emblem', serif: true, scene: 'a premium 3D miniature grouping of the offering in brand colour and gold, standing on a low plinth in front of a real photograph of its own kind of place in bright daylight' },
  { id: 'key', scene: 'a large polished metal key lying across the frame, its teeth meeting a detailed miniature of the offering, a clear picture of taking possession or getting access' },
  { id: 'device', scene: 'a modern smartphone, held or standing, with the offering rising out of its blank glowing screen into three dimensions' },
];
export const THEMES = IDEAS.map((i) => i.id);
// Technology and service businesses sell no land or buildings, so their ideas come from how their customers work.
const TECH: typeof IDEAS = [
  { id: 'team', scene: 'a few large glossy 3D tiles in the brand colours (cloud, shield, envelope, chat and chart symbols) standing on a white reflective floor, joined by glowing circuit lines to one central processor chip' },
  { id: 'desk', scene: 'a sleek modern laptop on a white reflective platform, glossy 3D tiles in the brand colours floating out of its glowing screen and connected by lines of light' },
  { id: 'link', scene: 'two large glossy 3D puzzle pieces in the brand colours locking together, glowing circuit lines running from them across a white reflective floor' },
  { id: 'flow', scene: 'a glossy 3D ribbon of light in the brand colours carrying small glass tiles from a loose cluster on one side into a neat rising stack on the other' },
  { id: 'shield', scene: 'one oversized glossy 3D glass shield in the brand colours on a lit white platform, circuit lines spreading from its base' },
];
export type Trade = 'land' | 'tech' | 'other';
/** The ideas that make sense for a trade: a block of ground or a key would be odd for a business without property. */
const ideasFor = (trade: Trade) => (trade === 'tech' ? TECH : trade === 'other' ? IDEAS.filter((i) => i.id !== 'slab' && i.id !== 'key') : IDEAS);
/** Greetings use the same hero composites, one per option. The phone is left out: it reads as a sales post. */
export function greetingIdea(n: number, trade: Trade = 'land') {
  const ideas = ideasFor(trade).filter((i) => i.id !== 'device');
  return ideas[n % ideas.length].scene;
}

/** The next idea after the last one used. Light and dark take turns when the brand's logo can be read on both. */
export function nextTheme(last: unknown, tones: Tone[], variant?: number, trade: Trade = 'land'): Theme {
  const [id = '', was] = String(last ?? '').split(':');
  // Designs made side by side all see the same last idea, so each one's own number decides when it is known.
  const ideas = ideasFor(trade);
  const idea = ideas[(variant ?? ideas.findIndex((i) => i.id === id) + 1) % ideas.length];
  const tone = tones.length > 1 ? (was === 'light' ? 'dark' : 'light') : tones[0];
  return { id: idea.id, serif: idea.serif, tone, scene: idea.scene };
}

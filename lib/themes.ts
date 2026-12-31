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
/** Greetings use the same hero composites, one per option. The phone is left out: it reads as a sales post. */
export const greetingIdea = (n: number) => IDEAS.filter((i) => i.id !== 'device')[n % (IDEAS.length - 1)].scene;

/** The next idea after the last one used. Light and dark take turns when the brand's logo can be read on both. */
export function nextTheme(last: unknown, tones: Tone[], variant?: number): Theme {
  const [id = '', was] = String(last ?? '').split(':');
  // Designs made side by side all see the same last idea, so each one's own number decides when it is known.
  const idea = IDEAS[(variant ?? THEMES.indexOf(id) + 1) % IDEAS.length];
  const tone = tones.length > 1 ? (was === 'light' ? 'dark' : 'light') : tones[0];
  return { id: idea.id, serif: idea.serif, tone, scene: idea.scene };
}

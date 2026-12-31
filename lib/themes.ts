// A brand keeps its logo, colours and footer, but each design takes a different creative idea, so a feed never repeats itself.
type Tone = 'light' | 'dark';
export type Theme = { id: string; tone: Tone; serif?: boolean; scene: string };
// Every idea is a real photograph. Drawings, paper models and staged props looked unrelated to the business, so they are not used.
const IDEAS: { id: string; serif?: boolean; scene: string }[] = [
  { id: 'aerial', scene: 'a high drone view showing the true scale and layout of the place, clean geometry, roads and boundaries clearly visible' },
  { id: 'frontage', serif: true, scene: 'the finished property or workplace seen straight on from eye level, calm symmetrical architecture photography, magazine cover quality' },
  { id: 'inside', scene: 'standing inside, looking along the depth of the space towards the open daylight, strong leading lines' },
  { id: 'atwork', scene: 'the place in real use: one or two people and the vehicles or equipment of the trade doing ordinary work, natural documentary moment' },
  { id: 'detail', serif: true, scene: 'a close view of one real working feature of the offering, rich material texture, shallow depth of field, the wider place softly behind' },
  { id: 'corner', serif: true, scene: 'a low three-quarter angle from one corner, the subject large and confident against a wide open sky' },
];
export const THEMES = IDEAS.map((i) => i.id);

/** The next idea after the last one used. Light and dark take turns when the brand's logo can be read on both. */
export function nextTheme(last: unknown, tones: Tone[]): Theme {
  const [id = '', was] = String(last ?? '').split(':');
  const idea = IDEAS[(THEMES.indexOf(id) + 1) % IDEAS.length];
  const tone = tones.length > 1 ? (was === 'light' ? 'dark' : 'light') : tones[0];
  return { id: idea.id, serif: idea.serif, tone, scene: idea.scene };
}

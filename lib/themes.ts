// A brand keeps its logo, colours and footer, but each design takes a different creative idea, so a feed never repeats itself.
// The ideas follow current design trends (tactile craft, quiet luxury, poster-size type) and add some of the app's own.
type Tone = 'light' | 'dark';
export type Theme = { id: string; tone: Tone; serif?: boolean; scene: string };
const IDEAS: { id: string; serif?: boolean; scene: (dark: boolean) => string }[] = [
  { id: 'blueprint', scene: () => 'BLUEPRINT TO REALITY: one side of the scene is a fine hand-drawn architectural line drawing on paper that turns seamlessly, across the frame, into the finished place in real photography' },
  { id: 'lightlines', serif: true, scene: (dark) => `${dark ? 'LINES OF LIGHT: the whole subject drawn in fine luminous lines of the brand accent colour on a deep, calm backdrop, with soft reflections, elegant and precise' : 'INK AND COPPER: the whole subject drawn as a refined architectural illustration in fine lines of the brand colours on warm ivory paper, with soft washes and real paper grain'}` },
  { id: 'monument', scene: () => 'SCALE PLAY: one real object from the trade shown monumental and sculptural, a small real person beside it for scale, long clean shadows, a bold editorial advertisement' },
  { id: 'material', serif: true, scene: () => 'TACTILE CLOSE-UP: an extreme close view of a material or tool of the trade, rich texture you could touch, shallow depth of field, luxury magazine finish' },
  { id: 'papercraft', scene: () => 'PAPER CRAFT: the place built as a handmade layered paper-cut scene in the brand colours, matte texture and soft real shadows, warm and clearly made by hand' },
  { id: 'cover', serif: true, scene: () => 'ARCHITECTURE MAGAZINE COVER: calm symmetrical photography with strong geometry, one human figure, generous space, quiet luxury' },
];
export const THEMES = IDEAS.map((i) => i.id);

/** The next idea after the last one used. Light and dark take turns when the brand's logo can be read on both. */
export function nextTheme(last: unknown, tones: Tone[]): Theme {
  const [id = '', was] = String(last ?? '').split(':');
  const idea = IDEAS[(THEMES.indexOf(id) + 1) % IDEAS.length];
  const tone = tones.length > 1 ? (was === 'light' ? 'dark' : 'light') : tones[0];
  return { id: idea.id, serif: idea.serif, tone, scene: idea.scene(tone === 'dark') };
}

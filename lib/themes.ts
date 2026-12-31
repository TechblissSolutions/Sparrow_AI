// A brand keeps its logo, colours and footer, but its pictures do not all look alike: the look rotates from one design to the next.
export type Theme = { id: string; tone: 'light' | 'dark'; serif?: boolean; scene: string };

export const THEMES: Theme[] = [
  { id: 'daylight', tone: 'light', scene: 'bright, clean morning light, airy editorial photography, crisp detail and generous open space' },
  { id: 'dusk', tone: 'dark', serif: true, scene: 'blue hour or night, deep rich shadows, warm practical lights, cinematic and luxurious' },
  { id: 'detail', tone: 'light', serif: true, scene: 'a close, elegant detail of the trade in soft window light, shallow depth of field, fine magazine finish' },
  { id: 'golden', tone: 'dark', scene: 'golden hour, long warm shadows, a low dramatic angle, rich contrast in the brand colours' },
  { id: 'aerial', tone: 'light', scene: 'a wide view from a height in soft clear light, strong geometry and calm order' },
  { id: 'spotlight', tone: 'dark', serif: true, scene: 'one hero subject lit like a luxury advertisement against a deep, quiet background' },
];

/** The next look after the last one used, among those the brand's logo can be read on. */
export function nextTheme(last: unknown, tones: ('light' | 'dark')[]): Theme {
  const at = THEMES.findIndex((t) => t.id === last);
  const order = [...THEMES.slice(at + 1), ...THEMES.slice(0, at + 1)];
  return order.find((t) => tones.includes(t.tone))!;
}

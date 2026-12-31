// The post styles a creative can take. Each gives the image AI its own art direction, so designs stop looking alike.
export type Look = { id: string; name: string; hint: string; list?: 'tick' | 'number' | 'versus'; art: string; copy: string };

const SCENE = 'Real, high-end advertising photography set in India, natural skin and materials, one clear subject, soft cinematic light, shallow depth of field.';
export const LOOKS: Look[] = [
  { id: 'poster', name: 'Hero shot', hint: 'One real object, shot like a luxury advert', art: `LOOK: ${SCENE} A single everyday object from the customer's work (for example a phone, a laptop, a shop shutter, a delivery box) that stands for the problem or the result, large in frame on a deep brand-colour backdrop with dramatic side light.`, copy: 'The headline states the benefit or the pain in plain words.' },
  { id: 'photo', name: 'Real-life moment', hint: 'A business owner in their working day', art: `LOOK: ${SCENE} A candid moment of a business owner or team in their real workplace, with a clear emotion (relief, stress, pride). Editorial magazine quality, not a posed stock photo.`, copy: 'The headline names the moment the reader recognises.' },
  { id: 'question', name: 'Big question', hint: 'A question the reader has to answer', art: `LOOK: ${SCENE} A close-up portrait or telling detail that makes the viewer curious, simple uncluttered background in a deep brand colour.`, copy: 'The headline is a short question the reader can answer yes or no.' },
  { id: 'checklist', name: 'Checklist', hint: 'Save-worthy list of checks', list: 'tick', art: `LOOK: ${SCENE} A softly blurred real workplace related to the subject, calm and dark enough for text over it.`, copy: '"points" is exactly 3 practical checks of at most 5 everyday words each.' },
  { id: 'steps', name: 'Step by step', hint: 'A simple how-to', list: 'number', art: `LOOK: ${SCENE} A softly blurred scene of hands at work on the task, calm enough for text over it.`, copy: '"points" is exactly 3 steps in order, each at most 5 everyday words.' },
  { id: 'versus', name: 'Myth vs fact', hint: 'Correct a common belief', list: 'versus', art: `LOOK: ${SCENE} A softly blurred portrait of someone reconsidering, warm light from one side.`, copy: '"points" is exactly 2 entries of at most 8 everyday words each: first the common wrong belief, then what is actually true.' },
];

export const lookOf = (id: unknown) => LOOKS.find((l) => l.id === id);

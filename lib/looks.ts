// The post styles a creative can take. Each gives the image AI its own art direction, so designs stop looking alike.
export type Look = { id: string; name: string; hint: string; list?: 'tick' | 'number' | 'versus'; art: string; copy: string };

export const LOOKS: Look[] = [
  { id: 'poster', name: 'Bold object', hint: 'One striking object that stops the scroll', art: 'LOOK: one oversized, unexpected real object as a visual metaphor for the idea, shot like a luxury product advert. Dramatic single-direction light, hard shadows, a saturated brand-colour backdrop with depth, plenty of empty space. No laptops, handshakes, floating icons or generic networks.', copy: 'The headline is a short, surprising statement with tension in it.' },
  { id: 'photo', name: 'Real-life moment', hint: 'An editorial photo of people at work', art: 'LOOK: candid editorial photograph of a believable moment in the customer\'s working day in India, natural window light, shallow depth of field, honest expressions, 35mm documentary feel. Not 3D, not an illustration, not a posed stock photo.', copy: 'The headline names the moment the reader recognises.' },
  { id: 'question', name: 'Big question', hint: 'A question the reader has to answer', art: 'LOOK: graphic, high-contrast still life with one small telling detail, bold flat brand colour, strong diagonal shadow, magazine cover energy. Minimal and confident.', copy: 'The headline is a direct question to the reader that can be answered yes or no.' },
  { id: 'checklist', name: 'Checklist', hint: 'Save-worthy list of checks', list: 'tick', art: 'LOOK: quiet, softly blurred background texture related to the subject, in the brand colours. No central object: a list is printed over the middle.', copy: '"points" is exactly 4 practical checks of at most 6 words each.' },
  { id: 'steps', name: 'Step by step', hint: 'A simple how-to', list: 'number', art: 'LOOK: calm background with gentle leading lines that suggest progress, soft focus, brand colours. No central object: numbered steps are printed over the middle.', copy: '"points" is exactly 4 steps in order, each at most 6 words.' },
  { id: 'versus', name: 'Myth vs fact', hint: 'Correct a common belief', list: 'versus', art: 'LOOK: calm background split by light, warmer on one side and cooler on the other, no hard panel. No central object: text is printed over the middle.', copy: '"points" is exactly 2 entries of at most 9 words each: first the common wrong belief, then what is actually true.' },
];

export const lookOf = (id: unknown) => LOOKS.find((l) => l.id === id);

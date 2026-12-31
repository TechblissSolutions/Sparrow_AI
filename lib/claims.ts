// The writer is told not to invent results or figures. This catches the common ways it does anyway.
const NUMBER = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)';
const CLAIMS = [
  /\b(?:we|i)(?: \w+ly)? (?:stopped|booked|watched|eliminated|doubled|tripled|saved|cut|helped|grew|built|replaced|automated|closed|increased|reduced|generated|scaled)\b/g,
  new RegExp(`\\b${NUMBER}(?:\\s*%|\\s+percent\\b|x\\b|[\\s+-]+(?:extra |more |fewer )?(?:sales )?(?:seconds|minutes|hours?|days|weeks|months|years|times|clicks|leads|clients|meetings)\\b)`, 'g'),
  /\bsince (?:19|20)\d\d\b/g,
  /[₹$]\s?\d[\d,.]*|\b(?:thousands|lakhs|crores|millions|doubled|tripled)\b/g,
];

/** Returns the figures and "we did" claims in a piece of writing that the source material does not state. */
export function invented(text: string, source: string): string[] {
  const body = text.toLowerCase().replace(/^[ \t]*\d+[.)][ \t]+/gm, '');
  const known = source.toLowerCase();
  return [...new Set(CLAIMS.flatMap((re) => body.match(re) ?? []))].filter((m) => !known.includes(m.replace(/s$/, '')));
}

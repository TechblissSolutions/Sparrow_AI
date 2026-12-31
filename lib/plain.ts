/** Social networks show markdown as typed, so bold marks and headings are removed from post text. */
export const plain = (s: string) => s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '$1').replace(/^[ \t]*#{1,6}[ \t]+/gm, '');

export function plainPost<T>(post: T): T {
  const out: any = { ...post };
  for (const k of ['primary_text', 'body', 'headline', 'subline', 'support', 'cta', 'subject', 'preheader']) if (typeof out[k] === 'string') out[k] = plain(out[k]);
  for (const k of ['points', 'paragraphs']) if (Array.isArray(out[k])) out[k] = out[k].map((x: unknown) => (typeof x === 'string' ? plain(x) : x));
  return out;
}

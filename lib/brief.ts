// Every piece of content starts by understanding the brief: what it is about, what it must achieve and what must be kept.
import { askJson } from './ai';

export type Reading = { subject: string; goal: string; occasion?: string; audience?: string; facts: string[]; tone?: string; visual?: string; avoid?: string[]; about_offer?: boolean; style?: string; count?: number };

const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 12) : []);

/** Returns the reading, plus the rules every writer must follow. A failed reading never blocks the content: the brief itself still leads. */
export async function readBrief(client: any, brief: string): Promise<{ reading?: Reading; rules: string }> {
  const text = brief.trim();
  if (!text) return { rules: '' };
  let reading: Reading | undefined;
  try {
    const out = await askJson<Reading>(`Read this content brief and say what the person is really asking for. The brief may be in English, Hindi or Hinglish, and may be only a few words.
Return {"subject","goal","occasion","audience","facts":[],"tone","visual","avoid":[],"about_offer","style","count"}.
"subject": one sentence on what the content must be about.
"goal": one of greeting, offer, announcement, event, education, hiring, proof, promotion, other. Use greeting when the brief is a festival, occasion or wish without a sales message.
"facts": every name, date, number, price, offer, place and instruction stated in the brief, copied exactly. Never add your own.
"visual": the scene or idea a designer should show so the subject is obvious at a glance.
"avoid": anything the brief asks to leave out.
"about_offer": false when the brief has its own topic that can be covered without naming what this business sells; true when it asks about the business\'s own products, services or offer, or gives no topic of its own.
"style": the writing style or creator style asked for, copied from the brief, or "".
"count": how many hooks, tips, ideas, steps or points the brief asks for, or 0.
<source name="brief">\n${text}\n</source>
<source name="business">\n${JSON.stringify(client.profile ?? {})}\n</source>`, 0.2);
    if (out?.subject) reading = { ...out, goal: String(out.goal || 'other').toLowerCase(), facts: list(out.facts), avoid: list(out.avoid) };
  } catch (e) { console.error('The brief could not be analysed:', (e as Error).message); }
  const rules = [
    'THE BRIEF DECIDES THE CONTENT. Every item, headline, sentence and image_prompt must be clearly about it. The business information only says who is speaking; never replace the brief with a general sales post. Follow any instruction written in the brief.',
    'THE BRIEF DECIDES THE TOPIC. Do not bring in the business\'s products or services, and do not add them as extra points or a sales pitch, unless the brief asks for them.',
    'When the brief asks for a writing style, including the style of a well-known creator, write in that style clearly: its hook pattern, sentence length, rhythm, bluntness and structure. Write original lines. Never quote that person, name them in the post, or suggest they wrote or endorse it.',
    'When the brief asks for a number of hooks, tips or points, give exactly that many, written out in full in "primary_text" or "body".',
    `<source name="brief">\n${text}\n</source>`,
    reading ? `<source name="what the brief asks for">\n${JSON.stringify(reading)}\n</source>\nKeep every fact exactly as given. Make the image_prompt show the "visual" idea.` : '',
    'Never copy the brief as typed into a headline. Write every headline as finished copy with correct capital letters (Title Case in English).',
    reading?.goal === 'greeting' ? 'The headline is the full greeting as people say it, for example "Happy New Year 2027" for a brief that says "new year 2027".' : '',
    reading?.goal === 'greeting' ? 'This is a greeting: warm wishes for the occasion, with no selling, no offer and no sales call to action.' : '',
  ].filter(Boolean).join('\n');
  return { reading, rules };
}

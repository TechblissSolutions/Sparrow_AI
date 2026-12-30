import { askJson, webSearch } from './ai';
import { readBrief } from './brief';
import { db } from './db';

/** Phrases that make a post read as machine-written. Found ones are rewritten, never shipped. */
export const BANNED = [
  'delve', 'in today\'s digital landscape', 'in today\'s fast-paced', 'leverage', 'robust', 'it\'s worth noting', 'it is worth noting', 'game-changer', 'game changer',
  'unlock the power', 'unlock', 'elevate', 'seamless', 'look no further', 'in the ever-evolving', 'ever-evolving', 'navigate the complexities', 'tapestry', 'testament to',
  'cutting-edge', 'revolutionize', 'dive into', 'harness the power', 'at the end of the day', 'in conclusion', 'moreover', 'furthermore', 'paradigm', 'holistic', 'synergy',
];
const FIGURE = /\d[\d,.]*\s?%|[₹$€£]\s?\d[\d,.]*|\d[\d,.]*\s?(?:lakh|crore|million|billion)\b/gi;
const flat = (s: string) => s.toLowerCase().replace(/[\s,]/g, '');
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

function syllables(w: string) {
  const m = w.toLowerCase().replace(/[^a-z]/g, '').replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, m?.length ?? 1);
}
/** Flesch Reading Ease of the running text only (headings, tables and links are not prose). */
export function flesch(md: string) {
  const prose = md.split('\n').filter((l) => l.trim() && !/^(#|\||<|>|-{3,})/.test(l.trim())).join(' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '');
  const sentences = prose.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 3);
  const w = prose.split(/\s+/).filter((x) => /[a-z]/i.test(x));
  if (!sentences.length || !w.length) return 100;
  const syl = w.reduce((n, x) => n + syllables(x), 0);
  return Math.round(206.835 - 1.015 * (w.length / sentences.length) - 84.6 * (syl / w.length));
}

const shingles = (s: string) => { const w = words(s); const out = new Set<string>(); for (let i = 0; i + 5 <= w.length; i++) out.add(w.slice(i, i + 5).join(' ')); return out; };
/** Share of this article's 5-word runs that already appear in another text. */
export function overlap(article: string, other: string) {
  const a = shingles(article), b = shingles(other);
  if (!a.size) return 0;
  let hit = 0; for (const x of a) if (b.has(x)) hit++;
  return hit / a.size;
}

const clean = (s: string, max: number) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max); const i = cut.lastIndexOf(' ');
  return (i > 0 ? cut.slice(0, i) : cut).replace(/[,;:\-–—]+$/, '').trim();
};
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);

type Outline = { seo_title: string; meta_description: string; slug: string; h1: string; sections: { h2: string; h3s?: string[] }[]; faq: string[]; tags: string[]; gaps?: string[]; hook?: string };
type Article = { title: string; seo_title: string; meta_description: string; slug: string; excerpt?: string; tags?: string[]; body: string; image_prompt: string; flags?: string[] };

/** Everything the article is allowed to state as fact. */
const corpusOf = (...parts: unknown[]) => flat(parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p ?? ''))).join(' '));

/** Drops any sentence that carries a percentage, money or "lakh/crore/million" figure that none of the supplied sources contain. */
export function stripUnverified(md: string, corpus: string) {
  const removed: string[] = [];
  const lines = md.split('\n').map((line) => {
    if (!line.trim() || /^(#|\||<|>)/.test(line.trim())) return line;
    const parts = line.split(/(?<=[.!?])\s+/);
    const kept = parts.filter((s) => {
      const figs = s.match(FIGURE) ?? [];
      const bad = figs.filter((f) => !corpus.includes(flat(f)));
      if (bad.length) { removed.push(bad[0].trim()); return false; }
      return true;
    });
    return kept.join(' ');
  });
  return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n'), removed };
}

/** Keeps only links to the client's site or to pages we actually found; anything else becomes plain text. */
export function onlyAllowedLinks(md: string, allowed: string[]) {
  const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const ok = new Set(allowed.map(host).filter(Boolean));
  const urls = new Set(allowed);
  let dropped = 0;
  const text = md.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, a, u) => {
    if (urls.has(u) || (host(u) && ok.has(host(u)) && urls.has(u))) return m;
    dropped++; return a;
  });
  return { text, dropped };
}

/** FAQ must sit directly before the conclusion. */
export function faqBeforeConclusion(md: string) {
  const parts = md.split(/(?=^##\s)/m);
  const faq = parts.findIndex((p) => /^##\s*(frequently asked|faq)/i.test(p));
  const end = parts.findIndex((p) => /^##[^\n]*conclusion/i.test(p));
  if (faq > -1 && end > -1 && faq > end) { const [f] = parts.splice(faq, 1); parts.splice(parts.findIndex((p) => /^##[^\n]*conclusion/i.test(p)), 0, f); }
  return parts.join('');
}

export function qualityIssues(a: Article, keyword: string, priorTexts: { title: string; text: string }[], sourceText: string) {
  const issues: string[] = [];
  const low = a.body.toLowerCase();
  const found = BANNED.filter((b) => new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(low));
  if (found.length) issues.push(`Machine-sounding phrases to rewrite in plain words: ${found.slice(0, 8).join(', ')}`);
  const fl = flesch(a.body);
  if (fl < 55) issues.push(`Reads too dense (reading ease ${fl}, aim for 60+): shorter sentences, everyday words`);
  const kw = keyword.toLowerCase();
  const n = kw ? low.split(kw).length - 1 : 0;
  const density = (n / Math.max(1, words(a.body).length)) * 100;
  if (kw && (density < 0.6 || density > 2.2)) issues.push(`Keyword "${keyword}" density is ${density.toFixed(1)}% (aim 0.8-2%)`);
  if (kw && !words(a.body).slice(0, 110).join(' ').includes(kw)) issues.push(`Keyword "${keyword}" must appear in the first 100 words`);
  if (kw && !a.seo_title.toLowerCase().includes(kw)) issues.push(`SEO title must contain "${keyword}"`);
  if (a.seo_title.length > 60) issues.push(`SEO title is ${a.seo_title.length} characters; keep it under 60`);
  if (kw && !(a.body.match(/^##\s.*$/gm) ?? []).some((h) => h.toLowerCase().includes(kw))) issues.push(`At least one ## heading must contain "${keyword}"`);
  for (const p of priorTexts) {
    const o = overlap(a.body, p.text);
    if (o > 0.12) issues.push(`Repeats ${Math.round(o * 100)}% of the earlier post "${p.title}": use new examples and wording`);
  }
  void sourceText;
  return issues;
}

async function priorBlogs(clientId: number, postId: number) {
  const rows = await db()`select v.content from posts p join versions v on v.post_id = p.id
    where p.client_id = ${clientId} and p.channel = 'blog' and p.id <> ${postId} order by p.id desc limit 60`;
  const seen = new Set<string>();
  return rows.map((r: any) => ({ title: String(r.content?.title ?? ''), text: String(r.content?.body ?? '') }))
    .filter((r) => r.title && !seen.has(r.title) && seen.add(r.title));
}

const block = (name: string, v: unknown) => `<${name}>\n${typeof v === 'string' ? v : JSON.stringify(v ?? {})}\n</${name}>`;

export const HUMAN_RULES = `HUMAN WRITING RULES (non-negotiable):
- Write like a practitioner explaining to a smart colleague: first person plural ("we see", "in our work") only for experience stated in the business profile; never invent clients, case studies or results.
- Sentences average 10-15 words, none over 25. One idea each. Vary the rhythm. Everyday words ("use", "help", "show").
- Open with the reader's real problem in one concrete sentence. No scene-setting, no "in today's world".
- Be specific: name the tool, the step, the price band only if supplied, the common mistake. Replace every vague claim with a concrete detail or delete it.
- Banned: ${BANNED.slice(0, 18).join(', ')}, and any filler transition like "moreover" or "in conclusion".
- No lists of three adjectives, no rhetorical question openers, no "whether you are X or Y" sentences, no summary that repeats the intro.
- Every number, percentage, price, date or named study must come from the supplied sources. If it is not there, state the idea without the number.`;

export async function writeBlog(client: any, post: any, trends: any[], note: string) {
  const keyword: string = post.keywords?.[0] || post.topic;
  const wordsWanted = Number(client.strategy.blog_words) || 1100;
  const [serp, prior]: [{ title: string; link: string; snippet: string }[], { title: string; text: string }[]] = await Promise.all([webSearch(keyword), priorBlogs(client.id, post.id)]);
  const results = serp.slice(0, 8);
  const siteLinks: string[] = client.website ? [String(client.website)] : [];
  const allowed = [...siteLinks, ...results.map((r) => r.link), ...(trends ?? []).map((t: any) => t.link).filter(Boolean)];
  const sources = { competitors: results.map((r, i) => ({ n: i + 1, title: r.title, snippet: r.snippet, url: r.link })), headlines: trends };
  const facts = corpusOf(client.profile, client.strategy, client.dna, sources, note, post.topic, post.angle);
  const used = prior.slice(0, 40).map((p) => p.title);
  const { rules } = await readBrief(client, [post.topic, post.angle, note].filter(Boolean).join('\n'));

  const outline = await askJson<Outline>(`Plan the SEO outline for one blog article.
Return {"seo_title","meta_description","slug","h1","hook","sections":[{"h2","h3s":[]}],"faq":[],"tags":[],"gaps":[]}.
${rules}
Primary keyword: ${keyword}. Other keywords: ${(post.keywords ?? []).slice(1).join(', ')}. Topic: ${post.topic}. Angle: ${post.angle}.
Search intent first: what does someone typing the keyword need answered? Cover what the competitor results below miss ("gaps"), do not copy their structure.
seo_title: under 60 characters, contains the keyword near the start. meta_description: 150-160 characters, contains the keyword, states the benefit, no clickbait. slug: short, keyword-led. h1: natural, contains the keyword.
4-6 sections of ## headings (one contains the keyword; the last is the conclusion), 3-5 FAQ questions people really ask, 4-6 tags.
Titles already published for this business (do not repeat their topic or angle): ${used.join(' | ') || 'none'}.
${block('business', client.profile)}
${block('competitors and headlines', sources)}`, 0.4, true);

  const draft = await askJson<Article>(`Write a publish-ready blog article of about ${wordsWanted} words in Markdown, following this outline.
Return {"title","body","excerpt","image_prompt"}.
${rules}
${HUMAN_RULES}
Primary keyword: ${keyword} (use it naturally 0.8-2%: in the first 100 words, in one ## heading, in the conclusion). Other keywords: ${(post.keywords ?? []).slice(1).join(', ')}.
Topic: ${post.topic}. Angle: ${post.angle}. Hook idea: ${outline.hook ?? ''}.
Outline: ${JSON.stringify({ h1: outline.h1, sections: outline.sections, faq: outline.faq, gaps: outline.gaps })}
Structure: the title is the only H1 (do not repeat it in the body). Short ## and ### sections, practical steps, one comparison table in Markdown pipes where it helps, a "## Frequently Asked Questions" section (each question as ###, 3-4 sentence specific answer) placed directly BEFORE the "## Conclusion" that ends with one clear next step.
Answer the main question in the first two paragraphs. Make every section useful on its own.
Links: use at most 3 Markdown links, only to URLs in the allowed list.
Allowed URLs: ${allowed.join(', ') || 'none'}.
image_prompt: ${'a 60-100 word art direction of a finished editorial hero image for this article (concept, subject, composition, lighting). No wording, logos or brand names.'}
${block('business', client.profile)}
${block('strategy', client.strategy)}
${block('brand DNA', client.dna)}
${block('sources you may use for facts', sources)}
${block('change request', note || 'none')}`, 0.7, true);

  const edited = await askJson<{ body: string; flags: string[] }>(`You are the fact-check and human-voice editor. Edit this article and return {"body","flags"}.
1. Fact check: for every statistic, price, date, law, named study, company or product claim, keep it only if the business profile or the sources support it. Otherwise delete the claim or restate the idea without the number. Never add new facts.
2. Voice: rewrite any sentence that sounds machine-written (see rules), keep it plain and specific. Do not change headings, the table, links or the FAQ-before-conclusion order.
3. Keep the length within 10% and every Markdown element.
"flags": short points a human should still verify (empty if none).
${HUMAN_RULES}
${block('business', client.profile)}
${block('sources', sources)}
${block('article', draft.body)}`, 0.3, true);

  let article: Article = {
    title: clean(String(draft.title || outline.h1 || post.topic), 110),
    seo_title: clean(String(outline.seo_title || draft.title || post.topic), 60),
    meta_description: String(outline.meta_description || '').trim(),
    slug: slugOf(String(outline.slug || outline.seo_title || post.topic)),
    excerpt: String(draft.excerpt || '').trim(),
    tags: (outline.tags ?? []).map((t) => String(t).trim()).filter(Boolean).slice(0, 6),
    body: String(edited.body || draft.body),
    image_prompt: String(draft.image_prompt || ''),
    flags: [...(edited.flags ?? [])],
  };

  // One repair pass for anything the code checks find, then the checks run again and the rest is shown to the reviewer.
  const issues = qualityIssues(article, keyword, prior, facts);
  if (issues.length) {
    const fixed = await askJson<{ body: string; seo_title?: string; meta_description?: string }>(`Fix the article so it passes these checks. Return {"body","seo_title","meta_description"}.
Problems:
${issues.map((i) => `- ${i}`).join('\n')}
Keep every heading, the table, links, facts and the FAQ-before-conclusion order. Do not add new facts or numbers.
${HUMAN_RULES}
${block('seo_title', article.seo_title)}
${block('meta_description', article.meta_description)}
${block('article', article.body)}`, 0.4, true);
    if (fixed.body && fixed.body.length > article.body.length * 0.7) article.body = fixed.body;
    if (fixed.seo_title) article.seo_title = clean(fixed.seo_title, 60);
    if (fixed.meta_description) article.meta_description = fixed.meta_description;
  }

  // Deterministic last pass: these are enforced in code, not left to the model.
  const strippedFigs = stripUnverified(article.body, facts);
  article.body = strippedFigs.text;
  const links = onlyAllowedLinks(article.body, allowed);
  article.body = faqBeforeConclusion(links.text).replace(/^#\s+.*\n+/, '');
  article.meta_description = clean(article.meta_description.replace(/\s+/g, ' '), 160);
  if (!article.excerpt) article.excerpt = article.meta_description;
  const rest = qualityIssues(article, keyword, prior, facts);
  const flags = [...(article.flags ?? [])];
  if (strippedFigs.removed.length) flags.push(`Removed ${strippedFigs.removed.length} figure(s) no source supported (${strippedFigs.removed.slice(0, 3).join(', ')})`);
  if (links.dropped) flags.push(`Removed ${links.dropped} link(s) to pages that were not found in the research`);
  if (article.meta_description.length < 120) flags.push(`Meta description is short (${article.meta_description.length} characters): aim for 150-160`);
  if (!results.length) flags.push('No live search results were available (SERPER_API_KEY not set): facts are limited to the business profile');
  flags.push(...rest.map((r) => `SEO/quality: ${r}`));
  return { ...article, label: 'Article', flags, quality: { reading_ease: flesch(article.body), words: words(article.body).length, sources: results.length, checked_against: prior.length } };
}

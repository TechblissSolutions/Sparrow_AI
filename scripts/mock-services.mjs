// Stand-ins for Gemini, GHL, news search and WordPress, for testing without real keys.
import { createServer } from 'node:http';
import { deflateSync, crc32 } from 'node:zlib';

function png(w, h) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([124 + (x * 100) / w, 31 + (y * 90) / h, 160 - (x * 60) / w], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export const calls = [];
let reviews = 0;
export const models = [];
function gemini(model, body) {
  if (/banana|image/.test(model)) return { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: png(320, 400).toString('base64') } }] } }] };
  const p = body.contents[0].parts[0].text;
  let out;
  if (p.startsWith('Analyse this company logo')) out = { kind: 'lockup', has_tagline: true, tagline: 'Sample motto', tagline_height_ratio: 0.08, mark_box: [0, 0, 1, 0.8], type_feel: 'bold geometric sans' };
  else if (p.startsWith('You are a strict creative director')) { reviews++; out = process.env.MOCK_REVIEW_FAIL && reviews === 1 ? { pass: false, issues: ['headline misspelled'] } : { pass: true, issues: [] }; }
  else if (p.startsWith("Describe this brand's DNA")) out = { voice: 'Plain and helpful (test data).', visual_style: 'Clean desk scenes', pain_points: ['Setup takes time'], buying_triggers: ['Moving provider'], do: ['Be specific'], dont: ['Overpromise'] };
  else if (p.startsWith('Update the brand DNA')) out = { voice: 'Playful (test data).', visual_style: 'Bright', pain_points: [], buying_triggers: [], do: [], dont: [] };
  else if (p.startsWith('Read this content brief')) { const b = p.split('<source name="brief">\n')[1].split('\n</source>')[0]; out = { subject: 'Read: ' + b, goal: /new year/i.test(b) ? 'greeting' : 'offer', facts: [b], visual: 'Test visual', ...(/AI business growth/i.test(b) ? { about_offer: false, style: 'Alex Hormozi', count: 5 } : {}) }; }
  else if (p.startsWith('Suggest post ideas')) out = { ideas: ['poster', 'photo', 'question', 'checklist', 'steps', 'versus'].map((look, i) => ({ title: `Sample idea ${i + 1}`, why: 'Test data.', look, brief: 'A sample brief', source: i < 2 ? 1 : 0 })) };
  else if (p.startsWith('Create ')) out = { items: ['Angle A', 'Angle B', 'Angle C'].map((label) => ({ label, headline: 'Sample headline', primary_text: 'Sample ad text (test data).', subject: 'Sample subject', paragraphs: ['Test data.'], cta: 'Learn more', image_prompt: 'A tidy desk' })) };
  else if (p.startsWith("You are this client's")) out = { reply: 'Sample reply (test data).', ideas: [{ topic: 'Sample idea: mailbox checklist', angle: 'Test', channel: 'linkedin' }] };
  else if (p.startsWith('Build the business profile')) out = { profile: { company_name: 'Sample Co', summary: 'Sample Co (test data) supplies cloud email setup to small firms.', audience: 'Small business owners', offerings: ['Email setup', 'Migration'], value_proposition: 'Less admin', tone: 'Plain', market: 'cloud email' },
    keywords: [{ keyword: 'business email setup', intent: 'commercial', use: 'both' }, { keyword: 'email migration checklist', intent: 'informational', use: 'blog' }] };
  else if (p.startsWith('Describe how')) out = { summary: 'Short, direct, first person.', topics: ['email', 'security'] };
  else if (p.startsWith('Plan a content')) {
    const slots = JSON.parse(p.split('<source name="slots">\n')[1].split('\n</source>')[0]);
    out = { items: slots.map((s) => ({ id: s.id, topic: s.channel === 'blog' ? 'Sample: email migration checklist' : `Sample topic ${s.id + 1} for ${s.channel}`, angle: 'Test data angle.', keywords: ['business email setup'] })) };
  } else if (p.startsWith('Write 3 clearly')) out = { versions: ['Insight-led', 'Scenario-led', 'Direct offer'].map((label) => ({ label, body: `${label} sample copy.\n\nThis is test data, not a real post.`, hashtags: ['sample'], cta: 'Talk to us', image_prompt: 'A tidy desk' })) };
  else if (p.startsWith('Plan the SEO outline')) out = { seo_title: 'Business email setup: a sample checklist', meta_description: 'Sample meta description for the business email setup checklist, written as test data so the length check has something real to measure.', slug: 'business-email-setup', h1: 'Business email setup', hook: 'Test hook', sections: [{ h2: 'Business email setup', h3s: [] }, { h2: 'Conclusion: business email setup', h3s: [] }], faq: ['What is it?'], tags: ['email', 'setup'], gaps: [] };
  else if (p.startsWith('Fix the article')) out = { body: '## Business email setup\n\nTest data fixed.', seo_title: 'Business email setup', meta_description: 'Sample' };
  else if (p.startsWith('Write a publish-ready') || p.startsWith('You are the fact-check')) out = { label: 'Article', title: 'Business email setup: a sample checklist', body: '## Business email setup\n\nTest data.\n\n| Step | Owner |\n|---|---|\n| Plan | You |\n\n- One\n#### Deep heading', meta_description: 'Sample', slug: 'sample', image_prompt: 'A checklist', flags: ['Verify the sample claim'] };
  else out = { markdown: '# Sample pack\nTest data.' };
  return { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] };
}

export function start(port = 4010) {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const chunks = []; for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks);
      const body = (req.headers['content-type'] ?? '').includes('json') && raw.length ? JSON.parse(raw) : {};
      calls.push({ method: req.method, url: req.url, headers: req.headers, body, raw: raw.toString('latin1') });
      const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
      let m;
      if (req.url === '/groq/chat/completions') {
        if (process.env.MOCK_GROQ_DOWN) return send(503, { error: { message: 'over capacity' } });
        const out = gemini(body.model, { contents: [{ parts: [{ text: body.messages[1].content }] }] });
        return send(200, { choices: [{ message: { content: out.candidates[0].content.parts[0].text } }] });
      }
      if (req.url.startsWith('/rz/plans')) return send(200, { id: 'plan_' + Date.now() });
      if (req.url.startsWith('/rz/subscriptions')) return send(200, { id: 'sub_' + Date.now(), short_url: 'https://rzp.example/pay' });
      if (req.url === '/li/accessToken') return send(200, { access_token: 'li-token', expires_in: 5184000 });
      if (req.url === '/li/v2/userinfo') return send(200, { sub: 'abc123', name: 'Sample Person' });
      if (req.url.startsWith('/li/rest/images')) return send(200, { value: { uploadUrl: 'http://localhost:4010/li/upload', image: 'urn:li:image:1' } });
      if (req.url === '/li/upload') return send(201, {});
      if (req.url === '/li/rest/posts') { res.writeHead(201, { 'x-restli-id': 'urn:li:share:9' }); return res.end(); }
      if (req.url.startsWith('/graph/')) {
        if (req.url.includes('oauth/access_token')) return send(200, { access_token: 'meta-user' });
        if (req.url.includes('/me/accounts')) return send(200, { data: [{ id: 'page1', name: 'Sample Page', access_token: 'page-token', instagram_business_account: { id: 'ig9', username: 'sample.ig' } }] });
        if (req.url.includes('status_code')) return send(200, { status_code: 'FINISHED' });
        return send(200, { id: 'graph-' + calls.length });
      }
      if ((m = req.url.match(/models\/([^:]+):generateContent/)) && (process.env.MOCK_BUSY ?? '').split(',').includes(m[1])) return send(503, { error: { message: 'high demand' } });
      if (m) models.push(m[1]);
      if (m) return send(200, gemini(m[1], body));
      if (req.url.startsWith('/search')) return send(200, { organic: [{ title: 'Competitor guide (test data)', link: 'https://example.com/guide', snippet: 'A short snippet about business email setup.' }] });
      if (req.url.startsWith('/news')) return send(200, { news: [{ title: 'Sample headline (test data)', link: 'https://example.com/a', date: 'today' }] });
      if (req.url.endsWith('/accounts')) return send(200, { results: { accounts: [
        { id: 'li-1', platform: 'linkedin', name: 'Sample Founder', type: 'profile' }, { id: 'ig-1', platform: 'instagram', name: 'sample.co', type: 'business' }] } });
      if (req.url.endsWith('/posts') && req.url.includes('social-media')) return send(201, { results: { post: { _id: 'ghl-post-' + calls.length } } });
      if (req.url.endsWith('block-slots')) return send(201, { id: 'evt-' + calls.length });
      if (req.url.includes('/wp-json/')) return send(201, { id: 77, link: 'https://example.com/?p=77' });
      send(404, { message: 'not found' });
    });
    server.listen(port, () => resolve(server));
  });
}

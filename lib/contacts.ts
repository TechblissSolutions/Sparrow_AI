// Reads a brand's phone number and email from its own website, for the footer on its designs.
import { db } from './db';
import { fetchPublic } from './brandmarks';
import { parseContacts, scriptsOf } from './contactparse';
import { renderPage } from './render';

export async function findContacts(website: string, name = '') {
  const home = await fetchPublic(/^https?:\/\//i.test(website) ? website : `https://${website}`, 3_000_000).catch(() => null);
  if (!home) return null;
  const sources = [{ text: home.data.toString('utf8'), script: false }];
  let found = parseContacts(sources, home.url, name);
  const more = async (urls: string[], script: boolean) => {
    for (const url of urls) {
      if (found.phone && found.email) return;
      const file = await fetchPublic(url, 4_000_000).catch(() => null);
      if (!file) continue;
      sources.push({ text: file.data.toString('utf8'), script });
      found = parseContacts(sources, home.url, name);
    }
  };
  await more(['/contact', '/contact-us'].map((p) => new URL(p, home.url).href), false);
  // Sites built with React and similar keep their contact details inside their own JavaScript files.
  await more(scriptsOf(sources[0].text, home.url), true);
  // Still missing: read the pages as a visitor sees them.
  for (const address of [home.url, new URL('/contact', home.url).href]) {
    if (found.phone && found.email) break;
    const seen = await renderPage(address).catch(() => null);
    if (!seen) continue;
    sources.push({ text: seen.html, script: false });
    found = parseContacts(sources, home.url, name);
  }
  return found;
}

/** Looks up the website once and fills only the fields nobody has typed. Typed details are never overwritten. */
export async function fillContacts(client: any, again = false) {
  if (!client.website || (client.brand.contact_checked && !again)) return null;
  const found = await findContacts(client.website, client.name);
  if (!found) return null;
  const old = client.brand.contact ?? {};
  const contact = { ...old, phone: (again && found.phone) || old.phone || found.phone, email: (again && found.email) || old.email || found.email };
  await db()`update clients set brand = brand || ${db().json({ contact, contact_checked: true })} where id = ${client.id}`;
  client.brand = { ...client.brand, contact, contact_checked: true };
  return found;
}

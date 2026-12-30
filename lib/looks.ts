// Gives each design a different look: an art direction for the picture and a layout for the printed words.
export const ART_DIRECTIONS = [
  { id: 'cinematic', art: 'photorealistic cinematic photography, warm directional light, real depth of field' },
  { id: 'daylight', art: 'bright editorial photography in clean natural daylight, crisp and airy, candid and unposed, lots of breathing room' },
  { id: 'render', art: 'premium 3D render with soft studio lighting, smooth tactile materials and one bold floating hero object' },
  { id: 'illustration', art: 'bold contemporary illustration with confident shapes, rich texture and a strong sense of movement, not a photograph' },
  { id: 'closeup', art: 'dramatic close-up still life of one telling object, strong side light, deep shadows, fine surface detail' },
  { id: 'papercraft', art: 'layered paper-cut craft scene photographed with real soft shadows, playful and dimensional' },
] as const;

export const LAYOUTS = ['shade', 'centred', 'band', 'side', 'card', 'block'] as const;
export type Layout = (typeof LAYOUTS)[number];
export type Look = { art: string; artId: string; layout: Layout };
export type Recent = { art?: string[]; layout?: string[] };

/** Picks an art direction and a layout that were not used in the last few designs. */
export function pickLook(recent: Recent = {}, random = Math.random): { look: Look; recent: Recent } {
  const fresh = <T>(all: readonly T[], id: (x: T) => string, used: string[] = []) => {
    const open = all.filter((x) => !used.includes(id(x)));
    return open[Math.floor(random() * open.length)];
  };
  const art = fresh(ART_DIRECTIONS, (x) => x.id, recent.art);
  const layout = fresh(LAYOUTS, (x) => x, recent.layout);
  return {
    look: { art: art.art, artId: art.id, layout },
    recent: { art: [art.id, ...(recent.art ?? [])].slice(0, 3), layout: [layout, ...(recent.layout ?? [])].slice(0, 3) },
  };
}

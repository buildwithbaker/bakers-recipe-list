// The headings a reader sees, and which stored sections each one shows.
//
// Every heading answers one question: what part of a meal is this? (Adam,
// 2026-12-25.) Cuisine and cooking method are not headings; they stay findable
// as tags, which autoTags.js derives from the stored `category`.
//
// sections.js is the storage model: a record's `section` and `category` never
// change because a heading does. This file is the one place that says which
// heading a section shows under. catalog.js builds the browsing model on it.
//
// No JSON and no browser-only imports, so scripts/prerender.mjs can read it
// under plain Node and a crawler sees the same heading the app shows.

// In list order. Each heading owns one colour, its own (catalog.test.js); the
// colour is a wayfinding cue, never the only signal. Every colour must clear
// 4.5:1 as text on the card surface and under white text; contrast.test.js
// measures each one.
export const HEADINGS = [
  { id: 'breakfast', label: 'Breakfast', color: '#8a5a00' },
  { id: 'mains', label: 'Mains', color: '#a63d24' },
  { id: 'soups', label: 'Soups and Stews', color: '#3e4f7a' },
  { id: 'sandwiches', label: 'Sandwiches', color: '#1d6663' },
  { id: 'sides', label: 'Sides', color: '#56662a' },
  { id: 'snacks', label: 'Snacks', color: '#9a4a12' },
  { id: 'desserts', label: 'Desserts', color: '#6b3a5e' },
  { id: 'smoothies', label: 'Smoothies', color: '#46644f' },
  { id: 'breads', label: 'Breads and Doughs', color: '#8b3a1a' },
  { id: 'seasonings', label: 'Seasonings and Marinades', color: '#1f3a5f' },
  { id: 'thanksgiving', label: 'Thanksgiving', color: '#8a2846' },
  // Chef's Drafts: the --ink-muted value, so drafts read as set apart from the
  // cookbook rather than as one more course. Not a chip or a list heading
  // (ROWS has no drafts), except among the made recipes once a draft has been
  // cooked; it colours a draft's card and page.
  { id: 'chefs-drafts', label: "Chef's Drafts", color: '#5f5349' },
];

// Section key -> heading id. Hand-written on purpose: a derived mapping would
// guess at new sections, and a wrong guess puts recipes under the wrong heading.
export const SECTION_HEADING = {
  'BREAKFAST': 'breakfast',
  'SLOW COOKER': 'mains',
  'AMERICAN': 'mains',
  'MEXICAN': 'mains',
  'ASIAN': 'mains',
  'INDIAN': 'mains',
  'ITALIAN': 'mains',
  'GREEK': 'mains',
  'MIDDLE EASTERN': 'mains',
  'SOUPS': 'soups',
  'SANDWICHES': 'sandwiches',
  'SIDES': 'sides',
  'SNACKS': 'snacks',
  'DESSERTS': 'desserts',
  'SMOOTHIES': 'smoothies',
  'DOUGHS': 'breads',
  'BREAD': 'breads',
  'SEASONINGS': 'seasonings',
  'MARINADES': 'seasonings',
  'THANKSGIVING': 'thanksgiving',
  'CHEFS DRAFTS': 'chefs-drafts',
};

const HEADING_RANK = new Map(HEADINGS.map((h, i) => [h.id, i]));

/** Where a section's heading sits in the list; a section with no heading sorts last. */
export const headingRank = (sectionKey) => HEADING_RANK.get(SECTION_HEADING[sectionKey]) ?? 1e9;

/**
 * The heading a recipe in this section can safely show to anyone a link was
 * shared with, or null for a key that is not a section (callers then render no
 * subtitle). Shared surfaces go through the heading rather than reading
 * `recipe.category` (architecture.md section 8).
 */
export function publicHeading(sectionKey) {
  return HEADINGS[HEADING_RANK.get(SECTION_HEADING[sectionKey])]?.label ?? null;
}

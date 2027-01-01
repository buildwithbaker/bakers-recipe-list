// How the list is organised for a reader: CATEGORIES, each holding display rows.
//
// sections.js is the storage model (a section key per record). This file is the
// browsing model laid over it. Nothing here edits a record; headings.js says
// which heading ("category" in this code) each section shows under, and several
// sections can share one: Mains holds every cuisine section and Slow Cooker.
//
// The site is the Cookbook only. The To Try and For Review collections were
// removed on 2026-10-02 (archived outside the repo; in git history at d58c4db).
// Chef's Drafts are not in the Cookbook either: ROWS leaves them out, and they
// live on their own page (DRAFT_ROWS, components/DraftsPage).
//
// Every section must map to a category. catalog.test.js fails the suite when a
// new section is added to sections.js without a line in SECTION_HEADING, so a
// new bucket can never silently vanish from the list.
import { DRAFTS_SECTION, SECTIONS, isDraft } from './sections.js';
import { HEADINGS, SECTION_HEADING, headingRank } from './headings.js';
import { displayRecipes } from './recipeIndex.js';
import { isComingSoon } from '../utils/recipeKinds.js';
import { mix } from '../utils/colour.js';

// tokens.css --surface. Kept in step by contrast.test.js.
export const SURFACE = '#fffbf5';

// Two tints per category, precomputed (see utils/colour.js for why not
// color-mix): `soft` 13% for photo slots and the recipe header band, `mid` 30%
// for borders and rules.
export const CATEGORIES = HEADINGS.map((c) => ({
  ...c,
  soft: mix(c.color, SURFACE, 0.13),
  mid: mix(c.color, SURFACE, 0.30),
}));

// The CSS custom properties that theme an element to its category.
export function categoryStyle(category) {
  if (!category) return undefined;
  return { '--cc': category.color, '--cc-soft': category.soft, '--cc-mid': category.mid };
}

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function categoryOf(recipe) {
  return CATEGORY_BY_ID.get(SECTION_HEADING[recipe.section]) ?? null;
}

// A written recipe: not a placeholder. Each one has its own page.
export const isWritten = (r) => !r.is_blank;

// Every display row, in heading order, so groups come out Breakfast, Mains, ...
// not file order. Inside a heading the rows keep SECTIONS order, then file
// order, so Mains runs cuisine by cuisine.
const SECTION_ORDER = new Map(SECTIONS.map((s, i) => [s.key, i]));
const SORTED_ROWS = [...displayRecipes].sort(
  (a, b) => headingRank(a.section) - headingRank(b.section)
    || (SECTION_ORDER.get(a.section) ?? 1e9) - (SECTION_ORDER.get(b.section) ?? 1e9),
);

// The Cookbook: every row except Chef's Drafts. The list, its chips and
// counts and the Filters sheet read this, so a draft can never reach them. (The
// made filter adds the drafts that have been cooked: RecipeList, MADE_FROM.)
// Search reads this AND DRAFT_ROWS (SearchResults), so a draft is findable
// there, wearing its draft pill. isDraft is the one test: graduating a draft is
// a change to its `section` and nothing else.
export const ROWS = SORTED_ROWS.filter((r) => !isDraft(r));

// Chef's Drafts, for their own page and for search: the written drafts, in
// file order.
export const DRAFT_ROWS = SORTED_ROWS.filter((r) => isDraft(r) && isWritten(r));

// Headline numbers, counted off the same rows the list renders.
export const CATALOG_COUNTS = {
  written: ROWS.filter(isWritten).length,
  comingSoon: ROWS.filter(isComingSoon).length,
};

// Groups rows into [{ category, rows }] in first-appearance order. Rows with no
// category (impossible while the mapping test passes) are kept under a null
// category rather than dropped.
export function groupByCategory(rows) {
  const groups = new Map();
  for (const r of rows) {
    const cat = categoryOf(r);
    const key = cat?.id ?? '';
    if (!groups.has(key)) groups.set(key, { category: cat, rows: [] });
    groups.get(key).rows.push(r);
  }
  return [...groups.values()];
}

// What the list shows: the written recipes. Coming-soon placeholders get no
// card and no count on the list.
export const LISTED_ROWS = ROWS.filter((r) => !isComingSoon(r));

// The coming-soon placeholders themselves, in heading order: the "Planned"
// part of the Chef's Drafts page (Adam, 2026-10-31), the one place they are
// named. Never a link - a placeholder has no page of its own (prerender skips
// blanks).
export const PLANNED_ROWS = ROWS.filter(isComingSoon);

// The category an old #sec-<SECTION> link lands on (App.jsx), or '' for the
// whole list: a hash that names no section, Chef's Drafts (not a category of
// the list), or a heading with no written recipe, which the list does not show.
export function categoryForHash(hash) {
  const id = String(hash ?? '').replace(/^#/, '');
  const category = SECTION_HEADING[SECTIONS.find((s) => s.id === id)?.key];
  return LISTED_ROWS.some((r) => categoryOf(r)?.id === category) ? category : '';
}

// A draft's destination category: every draft is filed under section CHEFS
// DRAFTS (so categoryOf gives the drafts colour), but keeps the `category`
// label of the section it will graduate to. That label is a section's, so it is
// looked up there and then shown under the section's heading; null when no
// section carries it (draftGroups.test.js fails CI on that).
const SECTION_BY_LABEL = new Map(SECTIONS.filter((s) => s.key !== DRAFTS_SECTION).map((s) => [s.label, s.key]));
export const draftCategoryOf = (recipe) => (
  CATEGORY_BY_ID.get(SECTION_HEADING[SECTION_BY_LABEL.get(recipe.category)]) ?? null
);

// Drafts grouped by destination category, groups in the order of CATEGORIES,
// rows in the order given. A draft with no matching category goes in a trailing
// group whose category is null ("Other"): never dropped.
export function groupDraftsByCategory(rows) {
  const groups = new Map();
  for (const r of rows) {
    const cat = draftCategoryOf(r);
    const key = cat?.id ?? '';
    if (!groups.has(key)) groups.set(key, { category: cat, rows: [] });
    groups.get(key).rows.push(r);
  }
  const rank = (g) => (g.category ? CATEGORIES.indexOf(g.category) : Infinity);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
}

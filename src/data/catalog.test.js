import { describe, it, expect } from 'vitest';
import { SECTIONS, isDraft } from './sections.js';
import { cookbookRecipes, displayRecipes } from './recipeIndex.js';
import {
  CATEGORIES, CATEGORY_BY_ID, ROWS, LISTED_ROWS, DRAFT_ROWS, PLANNED_ROWS,
  CATALOG_COUNTS, categoryForHash, categoryOf, groupByCategory, isWritten,
} from './catalog.js';
import { SECTION_HEADING, headingRank, publicHeading } from './headings.js';
import { isComingSoon } from '../utils/recipeKinds.js';

describe('catalog: sections -> categories', () => {
  it('maps every declared section to a real category', () => {
    // Fails the moment a section is added to sections.js without a category,
    // so a new bucket cannot silently disappear from the list.
    const unmapped = SECTIONS.filter((s) => !CATEGORY_BY_ID.has(SECTION_HEADING[s.key])).map((s) => s.key);
    expect(unmapped).toEqual([]);
  });

  it('maps nothing that is not a declared section', () => {
    const keys = new Set(SECTIONS.map((s) => s.key));
    expect(Object.keys(SECTION_HEADING).filter((k) => !keys.has(k))).toEqual([]);
  });

  it('declares no category that no section uses', () => {
    const used = new Set(Object.values(SECTION_HEADING));
    expect(CATEGORIES.map((c) => c.id).filter((id) => !used.has(id))).toEqual([]);
  });

  it('gives every display row a category, and lists every cookbook row once', () => {
    const lost = displayRecipes.filter((r) => !categoryOf(r)).map((r) => r.id);
    expect(lost).toEqual([]);
    expect(ROWS).toHaveLength(cookbookRecipes.length);
    expect(new Set(ROWS.map((r) => r.id)).size).toBe(cookbookRecipes.length);
  });

  it('orders rows by heading, then by section inside a heading', () => {
    const order = new Map(SECTIONS.map((s, i) => [s.key, i]));
    const seen = ROWS.map((r) => headingRank(r.section) * 1000 + order.get(r.section));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('counts headline numbers off the rows the list renders', () => {
    expect(CATALOG_COUNTS.written).toBe(cookbookRecipes.filter(isWritten).length);
    expect(CATALOG_COUNTS.comingSoon).toBe(cookbookRecipes.filter(isComingSoon).length);
    expect(CATALOG_COUNTS.written + CATALOG_COUNTS.comingSoon).toBe(cookbookRecipes.length);
  });

  it('groups without losing or duplicating a row', () => {
    const grouped = groupByCategory(ROWS).flatMap((g) => g.rows);
    expect(grouped).toHaveLength(ROWS.length);
    expect(new Set(grouped.map((r) => r.id)).size).toBe(ROWS.length);
  });

  it('uses unique category ids', () => {
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
  });

  it('lists no placeholder, and every placeholder is a planned row', () => {
    expect(LISTED_ROWS.some(isComingSoon)).toBe(false);
    expect(PLANNED_ROWS.every(isComingSoon)).toBe(true);
    expect(LISTED_ROWS.length + PLANNED_ROWS.length).toBe(ROWS.length);
    expect(PLANNED_ROWS.length).toBe(CATALOG_COUNTS.comingSoon);
  });
});

// The approved headings (Adam, 2026-12-25), in list order, and the sections
// each one shows. Written out in full: a section moved to another heading is a
// decision, so it has to be made here too.
const APPROVED = [
  ['Breakfast', ['BREAKFAST']],
  ['Mains', ['SLOW COOKER', 'AMERICAN', 'MEXICAN', 'ASIAN', 'INDIAN', 'ITALIAN', 'GREEK', 'MIDDLE EASTERN']],
  ['Soups and Stews', ['SOUPS']],
  ['Sandwiches', ['SANDWICHES']],
  ['Sides', ['SIDES']],
  ['Snacks', ['SNACKS']],
  ['Desserts', ['DESSERTS']],
  ['Smoothies', ['SMOOTHIES']],
  ['Breads and Doughs', ['DOUGHS', 'BREAD']],
  ['Seasonings and Marinades', ['SEASONINGS', 'MARINADES']],
  ['Thanksgiving', ['THANKSGIVING']],
  ["Chef's Drafts", ['CHEFS DRAFTS']],
];

describe('catalog: headings by course', () => {
  it('has the approved headings, in the approved order', () => {
    expect(CATEGORIES.map((c) => c.label)).toEqual(APPROVED.map(([label]) => label));
  });

  it('shows each section under its approved heading', () => {
    const got = CATEGORIES.map((c) => [
      c.label, SECTIONS.map((s) => s.key).filter((k) => publicHeading(k) === c.label),
    ]);
    expect(got).toEqual(APPROVED);
  });

  it('gives each heading a colour of its own', () => {
    expect(new Set(CATEGORIES.map((c) => c.color)).size).toBe(CATEGORIES.length);
  });

  it('lists every written Cookbook recipe under exactly one heading, in heading order', () => {
    const groups = groupByCategory(LISTED_ROWS);
    const written = cookbookRecipes.filter(isWritten).map((r) => r.id);
    expect(groups.flatMap((g) => g.rows.map((r) => r.id)).sort()).toEqual([...written].sort());
    const rank = groups.map((g) => CATEGORIES.indexOf(g.category));
    expect(rank).toEqual([...new Set(rank)].sort((a, b) => a - b));
  });

  it('has no heading for a course with no written recipe', () => {
    const shown = new Set(groupByCategory(LISTED_ROWS).map((g) => g.category.id));
    for (const c of CATEGORIES) {
      const n = cookbookRecipes.filter((r) => isWritten(r) && categoryOf(r) === c).length;
      expect([c.id, shown.has(c.id)]).toEqual([c.id, n > 0]);
    }
  });
});

describe('catalog: old #sec- links', () => {
  const listed = new Set(LISTED_ROWS.map((r) => categoryOf(r).id));

  it('lands every section on its heading, or on the whole list when the heading is empty', () => {
    for (const s of SECTIONS) {
      const heading = SECTION_HEADING[s.key];
      expect([s.id, categoryForHash(`#${s.id}`)]).toEqual([s.id, listed.has(heading) ? heading : '']);
    }
  });

  it('lands the cuisine and slow cooker links on Mains', () => {
    for (const id of ['SLOW-COOKER', 'AMERICAN', 'MEXICAN', 'ASIAN', 'INDIAN', 'ITALIAN', 'GREEK', 'MIDDLE-EASTERN']) {
      expect(categoryForHash(`#sec-${id}`)).toBe('mains');
    }
  });

  it("lands on the whole list for Chef's Drafts, a removed collection, and anything else", () => {
    for (const hash of ['#sec-CHEFS-DRAFTS', '#sec-TO-TRY-ASIAN', '#sec-FOR-REVIEW-MARINADES', '#step-2', '#', '', undefined]) {
      expect(categoryForHash(hash)).toBe('');
    }
  });
});

describe("catalog: Chef's Drafts stay out of the Cookbook", () => {
  const drafts = displayRecipes.filter(isDraft);

  it('has at least one draft to test against', () => {
    expect(drafts.length).toBeGreaterThan(0);
  });

  it('keeps every draft out of ROWS, LISTED_ROWS and the related-recipes pool', () => {
    expect(ROWS.filter(isDraft)).toEqual([]);
    expect(LISTED_ROWS.filter(isDraft)).toEqual([]);
    expect(cookbookRecipes.filter(isDraft)).toEqual([]);
    expect(groupByCategory(LISTED_ROWS).map((g) => g.category.id)).not.toContain('chefs-drafts');
  });

  it('puts every written draft, and nothing else, in DRAFT_ROWS', () => {
    expect(DRAFT_ROWS.every(isDraft)).toBe(true);
    expect(DRAFT_ROWS.map((r) => r.id)).toEqual(drafts.filter(isWritten).map((r) => r.id));
  });

  it('accounts for every display row: Cookbook plus drafts', () => {
    expect(ROWS.length + drafts.length).toBe(displayRecipes.length);
  });
});

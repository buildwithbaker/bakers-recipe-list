import { describe, it, expect } from 'vitest';
import { CATEGORIES, DRAFT_ROWS, draftCategoryOf, groupDraftsByCategory } from './catalog.js';

// The Chef's Drafts page groups drafts by the heading they will graduate to:
// the one that shows the section their `category` names. A draft whose category matches nothing would fall into "Other"; this
// fails CI instead, so a typo is caught before it ships.
describe("Chef's Drafts grouping", () => {
  it('maps every draft category to a real category', () => {
    const bad = DRAFT_ROWS.filter((r) => !draftCategoryOf(r)).map((r) => `${r.id}: ${r.category}`);
    expect(bad).toEqual([]);
  });

  it('draftCategoryOf goes from the stored category to its heading', () => {
    expect(draftCategoryOf({ category: 'Italian' })?.label).toBe('Mains');
    expect(draftCategoryOf({ category: 'Doughs' })?.label).toBe('Breads and Doughs');
    expect(draftCategoryOf({ category: 'Nope' })).toBeNull();
    // A heading is not a stored category, and drafts do not graduate to drafts.
    expect(draftCategoryOf({ category: 'Mains' })).toBeNull();
    expect(draftCategoryOf({ category: "Chef's Drafts" })).toBeNull();
  });

  it('orders groups by CATEGORIES, not file order, one group per heading', () => {
    const idx = groupDraftsByCategory(DRAFT_ROWS).map((g) => CATEGORIES.indexOf(g.category));
    expect(idx).toEqual([...new Set(idx)].sort((a, b) => a - b));
  });

  it('puts a later heading first-in-file after an earlier one, and joins the cuisines', () => {
    const rows = [{ id: 'a', category: 'Soups' }, { id: 'b', category: 'American' }, { id: 'c', category: 'Asian' }];
    const groups = groupDraftsByCategory(rows);
    expect(groups.map((g) => g.category.label)).toEqual(['Mains', 'Soups and Stews']);
    expect(groups[0].rows.map((r) => r.id)).toEqual(['b', 'c']);
  });

  it('counts sum to DRAFT_ROWS.length', () => {
    const total = groupDraftsByCategory(DRAFT_ROWS).reduce((n, g) => n + g.rows.length, 0);
    expect(total).toBe(DRAFT_ROWS.length);
  });

  it('never drops a draft with an unknown category: it goes last under a null category', () => {
    const rows = [{ id: 'x', category: 'Nope' }, { id: 'y', category: 'Soups' }];
    const groups = groupDraftsByCategory(rows);
    expect(groups.map((g) => g.category?.label ?? null)).toEqual(['Soups and Stews', null]);
    expect(groups[1].rows).toEqual([rows[0]]);
  });
});

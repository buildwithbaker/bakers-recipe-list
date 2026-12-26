import { describe, it, expect } from 'vitest';
import { displayRecipes } from '../data/recipeIndex.js';
import { isDraft } from '../data/sections.js';
import { COOKBOOK_COUNT } from '../components/Masthead/Masthead.jsx';
import { SURPRISE_POOL, pickSurprise } from './surpriseRecipe.js';

// The site menu's "Surprise me" may only open a recipe someone can cook: a
// written Cookbook recipe. Never a coming-soon placeholder, never a Chef's
// Draft. The real data has both, so the pool is checked against it.
describe('Surprise me pool', () => {
  it('the real data has blanks and drafts to leave out', () => {
    expect(displayRecipes.some((r) => r.is_blank)).toBe(true);
    expect(displayRecipes.some((r) => isDraft(r) && !r.is_blank)).toBe(true);
  });

  it('holds every written Cookbook recipe and nothing else', () => {
    expect(SURPRISE_POOL.length).toBeGreaterThan(0);
    expect(SURPRISE_POOL.filter((r) => r.is_blank)).toEqual([]);
    expect(SURPRISE_POOL.filter(isDraft)).toEqual([]);
    const expected = displayRecipes.filter((r) => !r.is_blank && !isDraft(r)).map((r) => r.id).sort();
    expect(SURPRISE_POOL.map((r) => r.id).sort()).toEqual(expected);
    expect(SURPRISE_POOL.length).toBe(COOKBOOK_COUNT);
  });
});

describe('pickSurprise', () => {
  it('never returns a blank or a draft, whatever the dice say', () => {
    const picked = new Set();
    // Every slot of the pool, plus both ends of the random range.
    const n = SURPRISE_POOL.length;
    const rolls = [0, 0.999999999, ...Array.from({ length: n }, (_, i) => (i + 0.5) / n)];
    for (const roll of rolls) {
      const recipe = pickSurprise({ random: () => roll });
      expect(recipe.is_blank).toBe(false);
      expect(isDraft(recipe)).toBe(false);
      picked.add(recipe.id);
    }
    // Every recipe in the pool can come up.
    expect(picked.size).toBe(n);
  });

  it('stays in range even if random() returns exactly 1 or a negative', () => {
    expect(SURPRISE_POOL).toContain(pickSurprise({ random: () => 1 }));
    expect(SURPRISE_POOL).toContain(pickSurprise({ random: () => -0.5 }));
  });

  it('skips the recipe already on screen, unless it is the only one', () => {
    const pool = [{ id: 'a' }, { id: 'b' }];
    for (const roll of [0, 0.49, 0.5, 0.99]) {
      expect(pickSurprise({ pool, exclude: 'a', random: () => roll }).id).toBe('b');
    }
    expect(pickSurprise({ pool: [{ id: 'a' }], exclude: 'a' }).id).toBe('a');
  });

  it('returns null when there is nothing to pick', () => {
    expect(pickSurprise({ pool: [] })).toBeNull();
  });
});

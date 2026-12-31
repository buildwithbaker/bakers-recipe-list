import { describe, it, expect } from 'vitest';
import { displayRecipes } from '../data/recipeIndex.js';
import { estimateServings } from './estimateServings.js';
import { servingSteps } from './servingSteps.js';

const counts = (servings, unit = 'serving') => servingSteps({ servings, unit }).map((s) => Math.round(s * servings * 1e6) / 1e6);

describe('servingSteps', () => {
  it('takes a recipe for 6 to every whole number from 2 to 24, 4 and 8 included', () => {
    expect(counts(6)).toEqual(Array.from({ length: 23 }, (_, i) => i + 2));
  });

  it('never offers part of a serving, or none', () => {
    expect(counts(1)).toEqual([1, 2, 3, 4]);
    expect(counts(2)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('keeps pieces made by the dozen on the multiples that come out whole', () => {
    expect(counts(30, 'roll')).toEqual([15, 30, 45, 60, 90, 120]);
    expect(counts(24, 'ball')).toEqual([6, 12, 18, 24, 36, 48, 72, 96]);
    expect(counts(8, 'patty')).toContain(9);
  });

  it('falls back to the plain multiples with no count', () => {
    expect(servingSteps(null)).toEqual([0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]);
  });

  it('gives every written recipe whole counts, in order, with the recipe itself among them', () => {
    for (const r of displayRecipes.filter((x) => !x.is_blank && !x.batch)) {
      const servings = estimateServings(r);
      if (!servings) continue;
      const steps = servingSteps(servings);
      expect(steps, r.id).toContain(1);
      expect(steps, r.id).toEqual([...new Set(steps)].sort((a, b) => a - b));
      for (const s of steps) {
        const n = s * servings.servings;
        expect(Math.abs(n - Math.round(n)), r.id).toBeLessThan(1e-9);
        expect(n, r.id).toBeGreaterThan(0.99);
      }
    }
  });
});

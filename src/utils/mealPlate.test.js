import { describe, it, expect } from 'vitest';
import mealSets from '../data/mealSets.json';
import { recipesById } from '../data/recipeIndex.js';
import { foods, lines } from '../data/nutrition/nutritionData.js';
import { computeMacros } from './nutrition.js';
import { estimateServings } from './estimateServings.js';
import { mealPlate } from './mealPlate.js';

const recipesOf = (id) => mealSets.find((s) => s.id === id).recipes.map((r) => recipesById.get(r));

describe('mealPlate', () => {
  it("adds up exactly what each recipe's own page shows for one serving", () => {
    for (const set of mealSets) {
      const recipes = recipesOf(set.id);
      const plate = mealPlate(recipes, foods, lines);
      const shown = recipes
        .map((r) => computeMacros(r, estimateServings(r)?.servings, foods, lines))
        .filter((m) => m.status === 'ok')
        .map((m) => m.perServing);
      expect(plate.counted, set.id).toHaveLength(shown.length);
      for (const k of ['calories', 'protein', 'fat', 'carbs', 'fiber']) {
        expect(plate.perServing[k], `${set.id} ${k}`).toBe(shown.reduce((n, p) => n + p[k], 0));
      }
      expect(plate.counted.length + plate.leftOut.length, set.id).toBe(recipes.length);
    }
  });

  it('names the turkey as left out, with the reason, and leaves nothing else out of any meal', () => {
    const out = mealSets.flatMap((s) => mealPlate(recipesOf(s.id), foods, lines).leftOut);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('citrus-herb-dry-brine-turkey-marinade');
    expect(out[0].reason).toMatch(/no serving count/);
  });

  it('has no total when nothing could be counted', () => {
    const plate = mealPlate([{ id: 'x', name: 'X', section: 'SIDES', ingredients: [], is_blank: false }], foods, lines);
    expect(plate.perServing).toBeNull();
    expect(plate.leftOut).toEqual([{ id: 'x', name: 'X', reason: 'its recipe has no serving count' }]);
  });
});

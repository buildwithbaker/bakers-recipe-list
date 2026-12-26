import { describe, it, expect } from 'vitest';
import mealSets from '../data/mealSets.json';
import { recipesById } from '../data/recipeIndex.js';
import { foods, lines } from '../data/nutrition/nutritionData.js';
import { computeMacros } from './nutrition.js';
import { estimateServings } from './estimateServings.js';
import { mealPlate } from './mealPlate.js';
import { eachOf } from './mealServings.js';

const recipesOf = (id) => mealSets.find((s) => s.id === id).recipes.map((r) => recipesById.get(r));

describe('mealPlate', () => {
  it("adds up exactly what each recipe's own page shows for one serving, times the meal's per-person amount", () => {
    for (const set of mealSets) {
      const recipes = recipesOf(set.id);
      const plate = mealPlate(recipes, foods, lines, set);
      const shown = recipes
        .map((r) => ({ m: computeMacros(r, estimateServings(r)?.servings, foods, lines), each: eachOf(set, r.id) }))
        .filter(({ m }) => m.status === 'ok')
        .map(({ m, each }) => ({ p: m.perServing, each }));
      expect(plate.counted, set.id).toHaveLength(shown.length);
      for (const k of ['calories', 'protein', 'fat', 'carbs', 'fiber']) {
        expect(plate.perServing[k], `${set.id} ${k}`).toBe(shown.reduce((n, { p, each }) => n + p[k] * each, 0));
      }
      expect(plate.counted.length + plate.leftOut.length, set.id).toBe(recipes.length);
    }
  });

  it('counts two rolls and two egg halves a plate, and says so', () => {
    for (const [mealId, id, unit] of [
      ['thanksgiving-dinner', 'soft-pull-apart-dinner-rolls', 'roll'],
      ['game-day-snacks', 'wasabi-deviled-eggs', 'half'],
    ]) {
      const set = mealSets.find((s) => s.id === mealId);
      const one = mealPlate(recipesOf(mealId), foods, lines);
      const two = mealPlate(recipesOf(mealId), foods, lines, set);
      const was = one.counted.find((c) => c.id === id);
      const now = two.counted.find((c) => c.id === id);
      expect(was).toMatchObject({ each: 1, unit });
      expect(now).toMatchObject({ each: 2, unit, calories: was.calories * 2 });
      expect(two.perServing.calories).toBe(one.perServing.calories + was.calories);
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

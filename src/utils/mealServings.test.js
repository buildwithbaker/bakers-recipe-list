import { describe, it, expect } from 'vitest';
import mealSets from '../data/mealSets.json';
import { recipesById } from '../data/recipeIndex.js';
import { canScale, defaultPeople, maxPeople, mealPortion, portionLine } from './mealServings.js';

const four = { id: 'four', name: 'Four', recipeYield: '4 servings' };
const pan = { id: 'pan', name: 'Pan', recipeYield: '8 servings (one 9x13)', batch: 'one 9x13' };
const turkey = recipesById.get('citrus-herb-dry-brine-turkey-marinade');
const recipesOf = (id) => mealSets.find((s) => s.id === id).recipes.map((r) => recipesById.get(r));

describe('mealPortion', () => {
  it('scales a counted recipe to exactly that many', () => {
    expect(mealPortion(four, 6)).toMatchObject({ scale: 1.5, known: true });
    expect(mealPortion(four, 4).scale).toBe(1);
    expect(portionLine(four, 6)).toBe('6 servings (×1.5)');
    expect(portionLine(four, 4)).toBe('4 servings (as written)');
  });

  it('makes a batch recipe in whole pans, rounded up, and says so', () => {
    expect([1, 8, 9, 16, 17].map((n) => mealPortion(pan, n).scale)).toEqual([1, 1, 2, 2, 3]);
    expect(portionLine(pan, 9)).toBe('2 batches (two 9x13s) · 16 servings. Whole pans only.');
    expect(portionLine(pan, 3)).toBe('1 batch (one 9x13) · 8 servings. Whole pans only.');
  });

  it('leaves a recipe with no serving count at one, whatever the number, and says so', () => {
    for (const n of [1, 16, 40]) expect(mealPortion(turkey, n)).toEqual({ scale: 1, known: false, yield: null });
    expect(portionLine(turkey, 30)).toBe(
      'Made once, as written (enough for one 18-22 lb turkey). Its recipe has no serving count, so it does not change.',
    );
  });

  it('counts one piece each for a recipe made in pieces', () => {
    const rolls = recipesById.get('soft-pull-apart-dinner-rolls');
    expect(mealPortion(rolls, 16).scale).toBeCloseTo(16 / 30);
    expect(portionLine(rolls, 16)).toBe('16 rolls, 1 each (×0.53)');
  });

  it('does not turn an "about" yield into 1.07 of a recipe', () => {
    const beans = recipesById.get('green-bean-casserole-scratch-sauce'); // 14-16 servings
    expect(mealPortion(beans, 16).scale).toBe(1);
    expect(mealPortion(beans, 30).scale).toBe(2);
    expect(portionLine(beans, 16)).toBe('About 15 servings (as written)');
  });

  it('never goes under a quarter of a recipe, the least the recipe page offers', () => {
    const onions = recipesById.get('quick-pickled-red-onions'); // 16 servings
    expect(mealPortion(onions, 2).scale).toBe(0.25);
    expect(portionLine(onions, 2)).toBe('4 servings (×0.25, the smallest amount)');
    expect(portionLine(onions, 4)).toBe('4 servings (×0.25)');
  });
});

describe('the control', () => {
  it('starts at the first recipe counted in servings', () => {
    expect(mealSets.map((s) => defaultPeople(recipesOf(s.id)))).toEqual([2, 4, 6, 16, 8, 4, 4, 12]);
  });

  it('stops at four times that, and sooner when a pan recipe would need more than four', () => {
    expect(maxPeople([four])).toBe(16);
    expect(maxPeople([{ ...four, recipeYield: '20 servings' }, pan])).toBe(32);
  });

  it('is not offered when nothing has a count', () => {
    expect(canScale([turkey])).toBe(false);
    expect(canScale([turkey, four])).toBe(true);
    expect(defaultPeople([turkey])).toBe(1);
  });
});

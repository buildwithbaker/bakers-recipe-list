import { describe, it, expect } from 'vitest';
import mealSets from '../data/mealSets.json';
import { recipesById } from '../data/recipeIndex.js';
import { canScale, defaultPeople, eachOf, maxPeople, mealPortion, portionLine } from './mealServings.js';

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

  it("scales pieces by the meal's per-person amount, and says how many each", () => {
    const rolls = recipesById.get('soft-pull-apart-dinner-rolls'); // 30 rolls
    const eggs = recipesById.get('wasabi-deviled-eggs'); // 24 halves
    expect(mealPortion(rolls, 18, 2).scale).toBe(1.2);
    expect(portionLine(rolls, 18, 2)).toBe('36 rolls, 2 each (×1.2)');
    expect(portionLine(rolls, 15, 2)).toBe('30 rolls, 2 each (as written)');
    expect(portionLine(eggs, 12, 2)).toBe('24 halves, 2 each (as written)');
    expect(portionLine(eggs, 2, 2)).toBe('6 halves (×0.25, the smallest amount)');
    expect(portionLine(eggs, 3, 2)).toBe('6 halves, 2 each (×0.25)');
  });

  it('leaves a recipe counted in pieces as written when the amount needed is within 10 percent of it', () => {
    const rolls = recipesById.get('soft-pull-apart-dinner-rolls'); // 30 rolls
    expect(mealPortion(rolls, 16, 2).scale).toBe(1); // 32, 6.7% over
    expect(portionLine(rolls, 16, 2)).toBe('30 rolls, about 2 each (as written)');
    expect(portionLine(rolls, 14, 2)).toBe('30 rolls, about 2 each (as written)'); // 28

    // 100 rolls, so one roll is one percent: just inside, at, and just outside.
    const hundred = { id: 'h', name: 'H', recipeYield: '100 rolls' };
    for (const n of [91, 109, 90, 110]) {
      expect(mealPortion(hundred, n).scale, String(n)).toBe(1);
      expect(portionLine(hundred, n), String(n)).toBe('100 rolls, about 1 each (as written)');
    }
    for (const n of [89, 111]) {
      expect(mealPortion(hundred, n).scale, String(n)).toBe(n / 100);
      expect(portionLine(hundred, n), String(n)).toBe(`${n} rolls, 1 each (×${n / 100})`);
    }
    // At 10 percent on the real recipe too: 27 and 33 of 30.
    for (const n of [27, 33]) expect(mealPortion(rolls, n).scale, String(n)).toBe(1);
    for (const n of [26, 34]) expect(mealPortion(rolls, n).scale, String(n)).toBe(n / 30);
    // And with two each, which moves two rolls at a time: 28 to 32 stay, 26 and 34 do not.
    expect([13, 14, 15, 16, 17].map((n) => mealPortion(rolls, n, 2).scale)).toEqual([26 / 30, 1, 1, 1, 34 / 30]);
  });

  it('still scales a recipe counted in servings to exactly that many, however close', () => {
    const ten = { id: 'ten', name: 'Ten', recipeYield: '10 servings' };
    expect(mealPortion(ten, 11).scale).toBe(1.1);
    expect(portionLine(ten, 11)).toBe('11 servings (×1.1)');
  });

  it('reads the amount off the meal, 1 when it does not say', () => {
    const meal = (id) => mealSets.find((s) => s.id === id);
    expect(eachOf(meal('thanksgiving-dinner'), 'soft-pull-apart-dinner-rolls')).toBe(2);
    expect(eachOf(meal('game-day-snacks'), 'wasabi-deviled-eggs')).toBe(2);
    expect(eachOf(meal('thanksgiving-dinner'), 'cranberry-sage-stuffing')).toBe(1);
    expect(eachOf(meal('meatloaf-supper'), 'meatloaf')).toBe(1);
    expect(eachOf(undefined, 'meatloaf')).toBe(1);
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
    expect(mealSets.map((s) => defaultPeople(recipesOf(s.id), s))).toEqual([2, 4, 6, 16, 8, 4, 4, 12]);
  });

  it('stops at four times that, and sooner when a pan recipe would need more than four', () => {
    expect(maxPeople([four])).toBe(16);
    expect(maxPeople([{ ...four, recipeYield: '20 servings' }, pan])).toBe(32);
  });

  it('counts people, not pieces, when everything is made in pieces', () => {
    const rolls = { id: 'rolls', name: 'Rolls', recipeYield: '12 rolls', batch: 'one 9x13' };
    const meal = { perPerson: { rolls: 2 } };
    expect(defaultPeople([rolls])).toBe(12);
    expect(defaultPeople([rolls], meal)).toBe(6);
    expect(maxPeople([{ ...four, recipeYield: '20 servings' }, rolls], meal)).toBe(24);
    expect(mealPortion(rolls, 24, 2).scale).toBe(4);
  });

  it('is not offered when nothing has a count', () => {
    expect(canScale([turkey])).toBe(false);
    expect(canScale([turkey, four])).toBe(true);
    expect(defaultPeople([turkey])).toBe(1);
  });
});

import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseAuthoredYield, yieldLabel } from './authoredYield.js';
import { estimateServings } from './estimateServings.js';
import { metaLine } from './cardPdf.js';
import { computeMacros } from './nutrition.js';
import recipes from '../data/recipes.json';
import foods from '../data/nutrition/foods.json';
import lines from '../data/nutrition/lines.json';

describe('parseAuthoredYield', () => {
  it('reads the count before the first comma or parenthesis', () => {
    expect(parseAuthoredYield('4 servings, 2 drumsticks each')).toEqual({ count: 4, unit: 'serving', about: false });
    expect(parseAuthoredYield('8 servings (one 9x13)')).toEqual({ count: 8, unit: 'serving', about: false });
    expect(parseAuthoredYield('1 smoothie (about 16 oz)')).toEqual({ count: 1, unit: 'smoothie', about: false });
  });

  it('keeps "about" when the author wrote it', () => {
    expect(parseAuthoredYield('about 24 balls')).toEqual({ count: 24, unit: 'ball', about: true });
  });

  it('reads a range as its rounded midpoint, always "about"', () => {
    expect(parseAuthoredYield('14-16 servings')).toEqual({ count: 15, unit: 'serving', about: true });
    expect(parseAuthoredYield('14 to 16 servings')).toEqual({ count: 15, unit: 'serving', about: true });
  });

  it('reads rolls and halves', () => {
    expect(parseAuthoredYield('30 rolls')).toEqual({ count: 30, unit: 'roll', about: false });
    expect(parseAuthoredYield('24 halves')).toEqual({ count: 24, unit: 'half', about: false });
  });

  it('reads pancakes, brownies and slices', () => {
    expect(parseAuthoredYield('6 pancakes')).toEqual({ count: 6, unit: 'pancake', about: false });
    expect(parseAuthoredYield('1 pancake')).toEqual({ count: 1, unit: 'pancake', about: false });
    expect(parseAuthoredYield('24 brownies')).toEqual({ count: 24, unit: 'brownie', about: false });
    expect(parseAuthoredYield('1 brownie')).toEqual({ count: 1, unit: 'brownie', about: false });
    expect(parseAuthoredYield('12 slices')).toEqual({ count: 12, unit: 'slice', about: false });
    expect(parseAuthoredYield('about 10-12 slices (one loaf)')).toEqual({ count: 11, unit: 'slice', about: true });
  });

  it('reads past a size word', () => {
    expect(parseAuthoredYield('2 large pancakes (4 servings)')).toEqual({ count: 2, unit: 'pancake', about: false });
    expect(parseAuthoredYield('about 16 small balls')).toEqual({ count: 16, unit: 'ball', about: true });
  });

  it('does not take an amount of some other food for a yield', () => {
    for (const y of ['2 slices bacon', '4 slices of bread', '2 large eggs']) {
      expect(parseAuthoredYield(y), y).toBeNull();
    }
  });

  it('returns null for yields that are not a count of portions', () => {
    for (const y of ['1 loaf (8½x4½)', 'about ¾ cup', 'enough for 1½ lb chicken', 'about 1 cup, dresses 6-8 cups slaw', undefined, '']) {
      expect(parseAuthoredYield(y), String(y)).toBeNull();
    }
  });

  it('parses every count-led yield on main, and only those', () => {
    const parsed = recipes.filter((r) => !r.is_blank && parseAuthoredYield(r.recipeYield)).map((r) => r.recipeYield);
    for (const y of parsed) expect(y).toMatch(/^(about )?\d+(\s*(-|–|to)\s*\d+)? ((small|medium|large) )?(servings?|patties|sandwiches|squares|balls|rolls?|halves|half|smoothie|pancakes?|brownies?|slices?$|slices? ?[,(])/i);
  });
});

describe('yieldLabel', () => {
  it('uses the authored unit, and "About" only when written', () => {
    expect(yieldLabel({ count: 4, unit: 'serving', about: false })).toBe('4 servings');
    expect(yieldLabel({ count: 8, unit: 'patty', about: false })).toBe('8 patties');
    expect(yieldLabel({ count: 24, unit: 'ball', about: true })).toBe('About 24 balls');
    expect(yieldLabel({ count: 1, unit: 'smoothie', about: false })).toBe('1 smoothie');
    expect(yieldLabel({ count: 15, unit: 'serving', about: true })).toBe('About 15 servings');
    expect(yieldLabel({ count: 30, unit: 'roll', about: false })).toBe('30 rolls');
    expect(yieldLabel({ count: 24, unit: 'half', about: false })).toBe('24 halves');
  });

  it('says pancakes, brownies and slices, one or many', () => {
    expect(yieldLabel({ count: 2, unit: 'pancake', about: false })).toBe('2 pancakes');
    expect(yieldLabel({ count: 1, unit: 'pancake', about: false })).toBe('1 pancake');
    expect(yieldLabel({ count: 24, unit: 'brownie', about: false })).toBe('24 brownies');
    expect(yieldLabel({ count: 1, unit: 'brownie', about: false })).toBe('1 brownie');
    expect(yieldLabel({ count: 12, unit: 'slice', about: false })).toBe('12 slices');
    expect(yieldLabel({ count: 1, unit: 'slice', about: false })).toBe('1 slice');
  });
});

describe('recipes counted in pancakes, brownies and slices', () => {
  it.each([
    ['bacon-okonomiyaki', 2, 'pancake'],
    ['candy-cane-fudge-brownies', 24, 'brownie'],
    ['red-and-green-cherry-pineapple-fruitcake', 12, 'slice'],
  ])('%s has a serving count, so it has a nutrition estimate', (id, servings, unit) => {
    const recipe = recipes.find((r) => r.id === id);
    const estimate = estimateServings(recipe);
    expect(estimate).toMatchObject({ servings, unit, authored: true });
    expect(computeMacros(recipe, estimate.servings, foods.foods, lines.recipes).status).toBe('ok');
  });

  it('the card prints the yield as written, and the scaled count in the same words', () => {
    const recipe = recipes.find((r) => r.id === 'bacon-okonomiyaki');
    const servings = estimateServings(recipe);
    expect(metaLine(recipe, servings)).toMatch(/^2 LARGE PANCAKES \(4 SERVINGS\)/);
    expect(metaLine(recipe, servings, 2)).toMatch(/^4 PANCAKES ·/);
    expect(metaLine(recipe, servings, 0.5)).toMatch(/^1 PANCAKE ·/);
  });
});

describe('the UNITS block', () => {
  // The Chef's recipe gate reads the units out of this file as text, with
  // these two patterns. A new layout would hide units from it.
  it('stays readable as text, one pair a line', () => {
    const source = readFileSync(new URL('./authoredYield.js', import.meta.url), 'utf8');
    const block = /const UNITS = \{(.*?)\};/s.exec(source)[1];
    const pairs = [...block.matchAll(/(\w+):\s*'(\w+)'/g)];
    expect(pairs).toHaveLength(block.trim().split('\n').length);
    for (const [, one, many] of pairs) {
      expect(parseAuthoredYield(`2 ${many}`), many).toEqual({ count: 2, unit: one, about: false });
    }
    expect(pairs.map((p) => p[1])).toEqual(expect.arrayContaining(['pancake', 'brownie', 'slice']));
  });
});

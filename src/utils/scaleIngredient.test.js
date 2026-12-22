import { describe, it, expect } from 'vitest';
import recipes from '../data/recipes.json';
import { scaleIngredientText } from './scaleIngredient.js';

describe('scaleIngredientText', () => {
  it('returns the text unchanged at scale 1', () => {
    expect(scaleIngredientText('1 egg', 1)).toBe('1 egg');
  });

  it('scales the leading quantity up', () => {
    expect(scaleIngredientText('1 lb ground pork', 2)).toBe('2 lb ground pork');
  });

  it('scales the leading quantity down', () => {
    expect(scaleIngredientText('2 cup flour', 0.5)).toBe('1 cup flour');
  });

  it('formats scaled fractions with unicode glyphs', () => {
    // 1 cup × 0.5 → ½ cup
    expect(scaleIngredientText('1 cup sugar', 0.5)).toBe('½ cup sugar');
  });

  it('leaves unparseable lines untouched', () => {
    expect(scaleIngredientText('Salt and pepper to taste', 2)).toBe('Salt and pepper to taste');
  });

  it.each([
    ['1 cup heavy cream', 2, '2 cups heavy cream'],
    ['1½ cups frozen peas', 0.5, '¾ cup frozen peas'],
    ['1 carton (32 oz) low-sodium chicken broth', 2, '2 cartons (32 oz) low-sodium chicken broth'],
    ['2 jars (24 oz each) marinara sauce', 0.5, '1 jar (24 oz each) marinara sauce'],
    ['1 (4 oz) can diced green chiles', 2, '2 (4 oz) cans diced green chiles'],
    ['4 oz can diced green chiles', 2, '2 (4 oz) cans diced green chiles'],
    ['1 large head cabbage', 2, '2 large heads cabbage'],
    ['1 orange bell pepper', 2, '2 orange bell pepper'],
  ])('keeps the unit in number: %j at %s -> %j', (text, scale, want) => {
    expect(scaleIngredientText(text, scale)).toBe(want);
  });

  it('returns every ingredient line unchanged at scale 1', () => {
    for (const ing of recipes.flatMap((r) => r.ingredients ?? [])) {
      expect(scaleIngredientText(ing.text, 1)).toBe(ing.text);
    }
  });

  describe('leading ranges: both ends scale, the separator is kept', () => {
    it.each([
      ['3-4 lb boneless pork shoulder, cut into 2-3 large pieces', 2, '6-8 lb boneless pork shoulder, cut into 2-3 large pieces'],
      ['1 to 2 Tbsp water, as needed', 2, '2 to 4 Tbsp water, as needed'],
      ['¾ to 1 cup frozen blueberries', 2, '1½ to 2 cups frozen blueberries'],
      ['4 to 6 Tbsp ice water', 0.5, '2 to 3 Tbsp ice water'],
    ])('%j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });

    it('does not read a cut size after a single amount as a range', () => {
      expect(scaleIngredientText('1 lb chicken, cut into 1-inch pieces', 2)).toBe('2 lb chicken, cut into 1-inch pieces');
    });
  });
});

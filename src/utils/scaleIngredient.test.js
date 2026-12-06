import { describe, it, expect } from 'vitest';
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

  describe('leading ranges: both ends scale, the separator is kept', () => {
    it.each([
      ['3-4 lb boneless pork shoulder, cut into 2-3 large pieces', 2, '6-8 lb boneless pork shoulder, cut into 2-3 large pieces'],
      ['1 to 2 Tbsp water, as needed', 2, '2 to 4 Tbsp water, as needed'],
      ['¾ to 1 cup frozen blueberries', 2, '1½ to 2 cup frozen blueberries'],
      ['4 to 6 Tbsp ice water', 0.5, '2 to 3 Tbsp ice water'],
    ])('%j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });

    it('does not read a cut size after a single amount as a range', () => {
      expect(scaleIngredientText('1 lb chicken, cut into 1-inch pieces', 2)).toBe('2 lb chicken, cut into 1-inch pieces');
    });
  });
});

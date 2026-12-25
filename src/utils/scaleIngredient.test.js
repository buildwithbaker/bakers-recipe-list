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
    ['1 orange bell pepper', 2, '2 orange bell peppers'],
  ])('keeps the unit in number: %j at %s -> %j', (text, scale, want) => {
    expect(scaleIngredientText(text, scale)).toBe(want);
  });

  describe('counted foods: the food agrees with the amount', () => {
    it.each([
      ['1 small yellow onion, diced', 2, '2 small yellow onions, diced'],
      ['1 large egg', 2, '2 large eggs'],
      ['1 lemon, zested and juiced', 3, '3 lemons, zested and juiced'],
      ['1 large yellow onion, diced', 1.5, '1½ large yellow onions, diced'],
      ['1 orange', 2, '2 oranges'],
      ['1 bay leaf', 2, '2 bay leaves'],
      ['1 medium tomato, sliced', 2, '2 medium tomatoes, sliced'],
      ['1 large sweet potato (about 12 oz each)', 2, '2 large sweet potatoes (about 12 oz each)'],
      ['1 red chili, finely chopped', 4, '4 red chilies, finely chopped'],
      ['1 roasted turkey carcass, plus neck and wing tips', 2, '2 roasted turkey carcasses, plus neck and wing tips'],
      ['1 whole turkey (18-22 lb each), thawed', 2, '2 whole turkeys (18-22 lb each), thawed'],
      ['1 jalapeño, minced (seeds in)', 2, '2 jalapeños, minced (seeds in)'],
      ['1 avocado, sliced', 2, '2 avocados, sliced'],
      ['1 large egg white', 2, '2 large egg whites'],
      ['1 garlic clove, grated', 2, '2 garlic cloves, grated'],
      ['1 celery rib, diced', 2, '2 celery ribs, diced'],
      ['1 cinnamon stick (optional)', 2, '2 cinnamon sticks (optional)'],
      ['1 whole frozen banana, broken into 3 or 4 pieces', 2, '2 whole frozen bananas, broken into 3 or 4 pieces'],
      ['1 Parmigiano-Reggiano rind, about 2 inches', 2, '2 Parmigiano-Reggiano rinds, about 2 inches'],
      ['½ English cucumber', 4, '2 English cucumbers'],
      ['1 whole smoked turkey breast', 2, '2 whole smoked turkey breasts'],
    ])('makes it plural: %j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });

    it.each([
      ['2 small yellow onions, diced', 0.5, '1 small yellow onion, diced'],
      ['2 large eggs', 0.5, '1 large egg'],
      ['2 bay leaves', 0.5, '1 bay leaf'],
      ['2 limes, cut into wedges', 0.25, '½ lime, cut into wedges'],
      ['2 medium tomatoes, sliced ¼ inch thick', 0.5, '1 medium tomato, sliced ¼ inch thick'],
      ['4 large sweet potatoes (about 12 oz each)', 0.25, '1 large sweet potato (about 12 oz each)'],
      ['4 red chilies, finely chopped', 0.25, '1 red chili, finely chopped'],
      ['4 whole cloves', 0.25, '1 whole clove'],
      ['2 boneless skinless chicken breasts (about 6 oz each)', 0.5, '1 boneless skinless chicken breast (about 6 oz each)'],
      ['3 chipotles in adobo', 0.25, '¾ chipotle in adobo'],
      ['4 whole dried chiles de arbol', 0.25, '1 whole dried chile de arbol'],
      ['2 chipotle peppers in adobo, minced', 0.5, '1 chipotle pepper in adobo, minced'],
    ])('makes it singular again: %j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });

    it('goes back to the line as written at 1', () => {
      for (const text of ['1 small yellow onion, diced', '2 large eggs', '1 bay leaf', '2 bay leaves']) {
        expect(scaleIngredientText(text, 1)).toBe(text);
      }
    });

    it('keeps a plural plural and a singular singular', () => {
      expect(scaleIngredientText('2 green onions, sliced', 2)).toBe('4 green onions, sliced');
      expect(scaleIngredientText('5 carrots, peeled', 0.25)).toBe('1¼ carrots, peeled');
      expect(scaleIngredientText('½ lemon, zested', 2)).toBe('1 lemon, zested');
      expect(scaleIngredientText('1 small onion, diced', 0.5)).toBe('½ small onion, diced');
    });

    // A noun that is not being counted keeps the word it was written with.
    it.each([
      ['2 cups onion, diced', 2, '4 cups onion, diced'],
      ['1 lb carrot, peeled', 2, '2 lb carrot, peeled'],
      ['2 Tbsp lemon juice', 2, '4 Tbsp lemon juice'],
      ['8 oz egg noodles', 0.25, '2 oz egg noodles'],
      ['1 cup cherry tomatoes', 0.5, '½ cup cherry tomatoes'],
      ['1 pint cherry tomatoes', 0.5, '½ pint cherry tomatoes'],
      ['1 heaping Tbsp peanut butter', 2, '2 heaping Tbsp peanut butter'],
      ['1 stick butter', 2, '2 stick butter'],
      ['2 dozen eggs', 0.5, '1 dozen eggs'],
      ['1 dozen (large) eggs', 2, '2 dozen (large) eggs'],
      ['1 lb (80/20) ground beef', 2, '2 lb (80/20) ground beef'],
      ['1 small clove garlic, grated (optional)', 2, '2 small cloves garlic, grated (optional)'],
      ['1 medium head red cabbage, cored', 2, '2 medium heads red cabbage, cored'],
      ['4 ribs celery, diced', 0.25, '1 rib celery, diced'],
      ['1 (14.5 oz) can diced tomatoes, with juice', 2, '2 (14.5 oz) cans diced tomatoes, with juice'],
      ['1 bag (12 oz) fresh cranberries', 2, '2 bags (12 oz) fresh cranberries'],
      ['1 container (6 oz) French-fried onions, divided', 2, '2 containers (6 oz) French-fried onions, divided'],
      ['½ bag coleslaw mix (from a 14 oz bag)', 2, '1 bag coleslaw mix (from a 14 oz bag)'],
      ['1 packet sazón with culantro and annatto', 2, '2 packets sazón with culantro and annatto'],
      ['4 oz can diced green chiles', 2, '2 (4 oz) cans diced green chiles'],
      ['6 large leaves green leaf or iceberg lettuce', 0.5, '3 large leaves green leaf or iceberg lettuce'],
      ['2 oranges, zested (keep the oranges)', 0.5, '1 orange, zested (keep the oranges)'],
    ])('leaves the food of a measured line alone: %j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });

    // Lines that do not read as "number, describers, food" come back as they
    // would have before: the amount scales and no word changes.
    it.each([
      ['1 lemon or lime, juiced', 2, '2 lemon or lime, juiced'],
      ['1 red onion sliced thin', 2, '2 red onion sliced thin'],
      ['1 egg beaten', 2, '2 egg beaten'],
      ['1 fillet salmon', 2, '2 fillet salmon'],
      ['1 Granny Smith', 2, '2 Granny Smith'],
      ['2 asparagus', 0.5, '1 asparagus'],
      ['1 onion chopped fine', 2, '2 onion chopped fine'],
    ])('does not guess: %j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });

    it('leaves no counted line in the catalog singular at double', () => {
      // Every line the catalog counts with one of these foods, at double.
      const counted = /^(?:1|1½) (?:(?:small|medium|large|whole|red|green|yellow|white) )*(?:onion|egg|lemon|lime|orange|jalapeño|cucumber|bell pepper)\b/;
      const lines = recipes.filter((r) => !r.is_blank)
        .flatMap((r) => r.ingredients ?? [])
        .filter((ing) => ing.type === 'item' && counted.test(ing.text))
        .map((ing) => ing.text);
      expect(lines.length).toBeGreaterThan(50);
      for (const text of lines) {
        expect(scaleIngredientText(text, 2), text).toMatch(/^[23] [^,(]*(?:onions|eggs|lemons|limes|oranges|jalapeños|cucumbers|peppers|whites|yolks)(?:[,( ]|$)/);
      }
    });
  });

  describe('a unit after a describing word agrees with the amount', () => {
    it.each([
      ['4 thin slices fresh ginger', 0.25, '1 thin slice fresh ginger'],
      ['1 thin slice fresh ginger', 2, '2 thin slices fresh ginger'],
      ['2 thick slices bacon', 0.5, '1 thick slice bacon'],
      ['1 scant cup sugar', 2, '2 scant cups sugar'],
      ['4 sprigs fresh thyme', 0.25, '1 sprig fresh thyme'],
      ['1 sprig fresh thyme', 3, '3 sprigs fresh thyme'],
    ])('%j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });

    it.each([
      ['4 thin slices fresh ginger', 2, '8 thin slices fresh ginger'],
      ['4 thin slices fresh ginger', 0.5, '2 thin slices fresh ginger'],
      ['1 sprig fresh thyme', 0.5, '½ sprig fresh thyme'],
      ['1 lb thin spaghetti', 2, '2 lb thin spaghetti'],
      ['2 Tbsp thick soy sauce', 0.5, '1 Tbsp thick soy sauce'],
      ['1 cup thinly sliced cups', 2, '2 cups thinly sliced cups'],
    ])('leaves the words alone where nothing disagrees: %j at %s -> %j', (text, scale, want) => {
      expect(scaleIngredientText(text, scale)).toBe(want);
    });
  });

  // parseIngredient cannot name "fresh or frozen curry leaves" for the
  // nutrition lookup, which used to leave the whole line unscaled.
  describe('a line the nutrition parser cannot name', () => {
    it('still scales its amount, with every word as written', () => {
      expect(scaleIngredientText('12 fresh or frozen curry leaves, optional', 2)).toBe('24 fresh or frozen curry leaves, optional');
      expect(scaleIngredientText('12 fresh or frozen curry leaves, optional', 0.25)).toBe('3 fresh or frozen curry leaves, optional');
      expect(scaleIngredientText('12 fresh or frozen curry leaves, optional', 1)).toBe('12 fresh or frozen curry leaves, optional');
    });

    it.each([
      'Salt and pepper to taste',
      'Cooked rice, for serving',
      '2% milk',
      '1 cup flour + 2 Tbsp',
    ])('leaves %j as written', (text) => {
      expect(scaleIngredientText(text, 2)).toBe(text);
    });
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

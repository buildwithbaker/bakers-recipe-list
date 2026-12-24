import { describe, it, expect } from 'vitest';
import recipes from '../data/recipes.json';
import { isAmountParenthetical, isStepAmount, scaleBareStepAmounts, scaleStepAmounts, stepsScale, stripStepAmounts } from './stepAmounts.js';
import { scaleIngredientText } from './scaleIngredient.js';
import { stepNumbers } from './whyNotes.js';

const published = recipes.filter((r) => !r.is_blank);
const stepTexts = published.flatMap((r) =>
  r.instructions.flatMap((s) => [s.step, s.detail].filter(Boolean).map((text) => ({ id: r.id, text }))),
);
const parentheticals = (text) => [...text.matchAll(/\(([^()]*)\)/g)].map((m) => m[1]);
const byId = (id) => published.find((r) => r.id === id);

describe('stripStepAmounts', () => {
  it('knows an amount from an aside', () => {
    for (const c of ['1 tsp', '½ to 1 tsp', '2, sliced', 'about ½ cup', 'scant ¾ cup', 'up to ¼ cup',
      'pinch', 'a pinch of salt', 'start with ¼ tsp', 'from 4 cloves', 'About 2 cups']) {
      expect(isAmountParenthetical(c), c).toBe(true);
    }
    for (const c of ['optional', 'make ahead', 'stovetop, no oven', 'keep the marinade',
      '5-6 hr Ahead', '4-5 min max', 'around the 4-hour mark']) {
      expect(isAmountParenthetical(c), c).toBe(false);
    }
  });

  it('leaves no amount parenthetical in any published step', () => {
    const survivors = stepTexts.flatMap(({ id, text }) =>
      parentheticals(stripStepAmounts(text)).filter(isStepAmount).map((c) => `${id}: (${c})`),
    );
    expect(survivors).toEqual([]);
  });

  it('keeps every other parenthetical in every published step', () => {
    let kept = 0;
    for (const { id, text } of stepTexts) {
      const out = stripStepAmounts(text);
      for (const c of parentheticals(text).filter((p) => !isStepAmount(p))) {
        expect(out, id).toContain(`(${c})`);
        kept += 1;
      }
    }
    // The catalog really does carry asides, so the loop above checked something.
    expect(kept).toBeGreaterThan(5);
  });

  it('leaves no doubled space or space before punctuation', () => {
    for (const { id, text } of stepTexts) {
      const out = stripStepAmounts(text);
      expect(out, id).not.toMatch(/ {2}/);
      expect(out, id).not.toMatch(/ [,.;:!?]/);
    }
  });

  it('strips an amount and keeps temperatures, times, sizes and asides', () => {
    expect(stripStepAmounts('Add the cream (1 cup).')).toBe('Add the cream.');
    for (const c of ['350°F', 'about 10 minutes', '45 to 50 minutes total', '195 to 205°F',
      '3-quart, at least 2 inches deep', 'seeds in for more heat']) {
      expect(stripStepAmounts(`Cook (${c}).`), c).toBe(`Cook (${c}).`);
    }
  });

  it('changes text only where it held an amount', () => {
    expect(stripStepAmounts('Heat the oven to 425°F.')).toBe('Heat the oven to 425°F.');
    expect(stripStepAmounts('')).toBe('');
  });

  it('spot-check: the pilot seasoning step', () => {
    expect(stripStepAmounts(byId('sheet-pan-paprika-chicken-thighs-with-potatoes').instructions[1].detail)).toBe(
      'In a small bowl, stir together the smoked paprika, garlic powder, dried oregano, cayenne, table salt, and black pepper.',
    );
  });

  it('spot-check: a duration in a step title stays', () => {
    expect(stripStepAmounts(byId('soy-garlic-paprika-drumsticks').instructions[0].step)).toBe('Dry Brine (5-6 hr Ahead)');
  });

  it('spot-check: asides stay while the amounts beside them go', () => {
    const steps = byId('seared-chicken-breast-with-cranberry-thyme-pan-sauce').instructions;
    expect(stripStepAmounts(steps[0].step)).toBe('Soak the sauce base (make ahead)');
    expect(stripStepAmounts(steps[2].step)).toBe('Sear (stovetop, no oven)');
  });
});

describe('scaleStepAmounts', () => {
  it.each([
    ['add the cream (1 cup)', 2, 'add the cream (2 cups)'],
    ['salt (½ tsp)', 2, 'salt (1 tsp)'],
    ['salt (½ tsp)', 0.5, 'salt (¼ tsp)'],
    ['garlic (3 cloves)', 2, 'garlic (6 cloves)'],
    ['marinara (2 jars)', 2, 'marinara (4 jars)'],
    ['broth (1 to 2 Tbsp)', 2, 'broth (2 to 4 Tbsp)'],
    ['Set aside 1¼ cups of the sauce', 2, 'Set aside 2½ cups of the sauce'],
    ['top the liquid up to 3 cups', 2, 'top the liquid up to 6 cups'],
    ['the milk (2 cups)', 0.5, 'the milk (1 cup)'],
    ['broth (about ½ cup)', 2, 'broth (about 1 cup)'],
    ['mayo (2 Tbsp + 2 tsp)', 2, 'mayo (4 Tbsp + 4 tsp)'],
    ['drumsticks (8, about 2½ lb)', 2, 'drumsticks (16, about 5 lb)'],
    ['chiles (4 oz can, undrained)', 2, 'chiles (2 (4 oz) cans, undrained)'],
    ['chiles (4 oz can, undrained)', 0.5, 'chiles (½ (4 oz) can, undrained)'],
    ['the slaw mix (16 oz bag)', 3, 'the slaw mix (3 (16 oz) bags)'],
    ['the diced tomatoes (14.5 oz can)', 2, 'the diced tomatoes (2 (14.5 oz) cans)'],
    ['the tomatoes (about 28 oz can)', 2, 'the tomatoes (about 2 (28 oz) cans)'],
    ['breast (2, about 6 oz each)', 2, 'breast (4, about 6 oz each)'],
    ['beef (1 lb, 80/20)', 2, 'beef (2 lb, 80/20)'],
    ['the onion (1 small onion)', 2, 'the onion (2 small onions)'],
  ])('%s ×%s', (input, factor, out) => {
    expect(scaleStepAmounts(input, factor)).toBe(out);
  });

  it.each([
    'Bake at 350°F for 20 minutes in a 9x13-inch dish',
    'cut into 1½-inch chunks',
    'drain 2 to 3 times',
    '80/20 ground beef',
    'use 2% milk, as in step 1',
    'cook to 165°F (195 to 205°F inside)',
    'Simmer (45 to 50 minutes total).',
    'Bake for 30 minutes (40-45 if cold from the fridge)',
    'ginger (½-inch piece, peeled)',
    'In a 4- to 5-quart slow cooker or a 12-inch skillet',
    'brown in two batches of 1 lb',
    'add water 1 Tbsp at a time',
    'all 12 cups of a muffin tin',
    'Pour ¾ of the total glaze (3 portions)',
    'about 3 Tbsp of rub per rack',
    'oil (about 2 cups, enough for ½ inch in the pan)',
  ])('leaves "%s" alone', (input) => {
    expect(scaleStepAmounts(input, 2)).toBe(input);
  });

  it.each([
    'Use a baking dish (3-quart, at least 2 inches deep).',
    'If the Dutch oven holds 5 quarts or more, use it.',
    'You need a pot that takes at least 6 quarts.',
    'Use a Dutch oven (5 quarts or more).',
    'Pour into a 4-cup measure.',
  ])('never scales the vessel in "%s"', (input) => {
    expect(scaleStepAmounts(input, 2)).toBe(input);
  });

  it.each([
    ['the water (3 quarts)', 'the water (6 quarts)'],
    ['Set aside 1¼ cups of the sauce', 'Set aside 2½ cups of the sauce'],
    ['beef (1 lb, cut into ½-inch dice)', 'beef (2 lb, cut into ½-inch dice)'],
    ['In the pot, boil at least 4 quarts water.', 'In the pot, boil at least 8 quarts water.'],
  ])('still scales the food in "%s"', (input, out) => {
    expect(scaleStepAmounts(input, 2)).toBe(out);
  });

  it('writes a package size the way the ingredient list does', () => {
    expect(scaleIngredientText('4 oz can diced green chiles', 2)).toBe('2 (4 oz) cans diced green chiles');
    expect(scaleStepAmounts('green chiles (4 oz can, undrained)', 2)).toBe('green chiles (2 (4 oz) cans, undrained)');
    // No published step is left with the old "2 × 4 oz can" form.
    for (const { id, text } of stepTexts) expect(scaleStepAmounts(text, 2), id).not.toMatch(/\d × \d/);
  });

  it.each([
    ['broth (8 oz, warmed)', 'broth (16 oz, warmed)'],
    ['the tomatoes (1 can, 15 oz each)', 'the tomatoes (2 cans, 15 oz each)'],
    ['cream cheese (4 oz)', 'cream cheese (8 oz)'],
  ])('a weight that is not a package size scales as before: "%s"', (input, out) => {
    expect(scaleStepAmounts(input, 2)).toBe(out);
  });

  it('returns every published string unchanged at factor 1', () => {
    for (const { text } of stepTexts) expect(scaleStepAmounts(text, 1)).toBe(text);
  });

  // Report only: what the catalog scales at ×2, and what it leaves as written.
  it('sweeps every published recipe at ×2', () => {
    let count = 0;
    const scaledRecipes = new Set();
    const left = [];
    for (const r of published) {
      const numbers = stepNumbers(r.instructions);
      r.instructions.forEach((s, i) => {
        scaleStepAmounts(s.detail || s.step, 2, (didScale, match) => {
          if (didScale) {
            count += 1;
            scaledRecipes.add(r.id);
          } else left.push(`${r.id} step ${numbers[i]}: ${match}`);
        });
      });
    }
    console.log(`Step scaling sweep: ${count} amounts scaled across ${scaledRecipes.size} recipes; ${left.length} left as written:\n${left.join('\n')}`);
    expect(count).toBeGreaterThan(0);
  });
});

// "Amounts in steps" off: the repeated amounts are gone, and an amount written
// into the sentence still follows the servings control.
describe('scaleBareStepAmounts', () => {
  it.each([
    ['Fill a large pot with 4 quarts of water and the salt (1 Tbsp), cover and set it over high heat.', 2,
      'Fill a large pot with 8 quarts of water and the salt, cover and set it over high heat.'],
    ['Measure the pot liquid, then add broth to bring the total to 3 cups.', 2,
      'Measure the pot liquid, then add broth to bring the total to 6 cups.'],
    ['Whisk in about 1 cup of the hot béchamel (from 5 cups).', 2, 'Whisk in about 2 cups of the hot béchamel.'],
    ['Strain and keep 1 cup of the poaching liquid.', 0.5, 'Strain and keep ½ cup of the poaching liquid.'],
    ['Whisk 2 cups into the roux, then whisk in the remaining 6 cups.', 3,
      'Whisk 6 cups into the roux, then whisk in the remaining 18 cups.'],
  ])('%s ×%s', (input, factor, out) => {
    expect(scaleBareStepAmounts(input, factor)).toBe(out);
  });

  it.each([
    'Add the cream (1 cup) and the salt (½ tsp).',
    'Bake at 350°F for 20 minutes in a 9x13-inch dish (3-quart, at least 2 inches deep).',
    'If the Dutch oven holds 5 quarts or more, use it.',
    'brown in two batches of 1 lb',
    'add water 1 Tbsp at a time',
    'Taste, then add salt in ¼ tsp steps.',
    'Simmer (45 to 50 minutes total).',
  ])('changes nothing that amounts-off did not already change: "%s"', (input) => {
    expect(scaleBareStepAmounts(input, 2)).toBe(stripStepAmounts(input));
  });

  it('only strips at factor 1', () => {
    for (const { text } of stepTexts) expect(scaleBareStepAmounts(text, 1)).toBe(stripStepAmounts(text));
  });

  it('leaves no amount parenthetical behind in any published step', () => {
    for (const { id, text } of stepTexts) {
      expect(parentheticals(scaleBareStepAmounts(text, 2)).filter(isStepAmount), id).toEqual([]);
    }
  });

  it('scales the same amounts as with the setting on', () => {
    // Outside the parentheses the two settings must agree, in every published
    // step. A scaled package size ("2 (4 oz) cans") nests a parenthesis, which
    // the comparison cannot strip, so those steps are left out.
    let compared = 0;
    for (const { id, text } of stepTexts) {
      const on = scaleStepAmounts(text, 2);
      if (/\(\S+ \(/.test(on)) continue;
      expect(scaleBareStepAmounts(text, 2), id).toBe(stripStepAmounts(on));
      compared += 1;
    }
    expect(compared).toBeGreaterThan(stepTexts.length - 10);
  });

  it('stepsScale knows whether a recipe has anything left to scale with amounts off', () => {
    const onlyRepeated = [{ step: 'Mix', detail: 'Add the cream (1 cup).' }];
    const written = [{ step: 'Boil', detail: 'Bring 4 quarts of water to a boil with the salt (2 Tbsp).' }];
    expect(stepsScale(onlyRepeated)).toBe(true);
    expect(stepsScale(onlyRepeated, false)).toBe(false);
    expect(stepsScale(written, false)).toBe(true);
    expect(stepsScale([{ step: 'Rest', detail: 'Rest 10 minutes.' }], false)).toBe(false);
  });
});

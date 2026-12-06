import { describe, it, expect } from 'vitest';
import { ingredientLineProblem } from './ingredientLineRule.js';
import recipes from '../data/recipes.json';
import fixture from './ingredientLineRule.fixture.json';

describe('ingredientLineProblem: one amount per line, at the start', () => {
  it('the regression fixture has the 91 lines rewritten on 2026-12-05', () => {
    expect(fixture.mustFail).toHaveLength(91);
  });

  it.each(fixture.mustFail)('rejects %j', (line) => {
    expect(ingredientLineProblem(line)).toEqual(expect.any(String));
  });

  it('passes every item line in recipes.json', () => {
    const bad = [];
    for (const r of recipes) {
      for (const ing of r.ingredients) {
        if (ing.type === 'item' && ingredientLineProblem(ing.text)) bad.push(`${r.id}: ${ing.text}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it.each([
    '1 can (15 oz) black beans, drained',
    '2 cans (15 oz each) diced tomatoes',
    '8 chicken drumsticks (about 5 oz each), skin on',
    '1½ lb chicken breast, cut into 1-inch pieces',
    '1 lb 80/20 ground beef',
    '3-4 lb boneless pork shoulder, cut into 2-3 large pieces',
    '¾ to 1 cup frozen blueberries',
    'Salt and pepper to taste',
  ])('allows numbers that describe one unit: %j', (line) => {
    expect(ingredientLineProblem(line)).toBeNull();
  });

  it.each([
    '1 cup (8 oz) sour cream',
    '¾ cup (1½ sticks) butter',
    '1 tsp fresh thyme (or ½ tsp dried)',
    '2 Tbsp sugar plus 1 tsp for sprinkling',
    'Butter (about 2 Tbsp)',
  ])('rejects a second or misplaced amount: %j', (line) => {
    expect(ingredientLineProblem(line)).toEqual(expect.any(String));
  });
});

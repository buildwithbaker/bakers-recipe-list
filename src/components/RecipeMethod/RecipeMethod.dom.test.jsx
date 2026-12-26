// @vitest-environment jsdom
// The method's step text under the servings control, with "Amounts in steps"
// on and off, for an ordinary recipe and for a batch recipe. Why notes are off
// here so a step's paragraph is its instruction alone.
import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { displayRecipes } from '../../data/recipeIndex.js';
import { batchNote } from '../../utils/batch.js';
import { SCALED_STEPS_NOTE, stripStepAmounts } from '../../utils/stepAmounts.js';
import RecipeMethod from './RecipeMethod.jsx';

afterEach(cleanup);

const recipe = (id) => displayRecipes.find((r) => r.id === id);
const show = (steps, { amounts = true, scale = 1, batch } = {}) => {
  render(
    <RecipeMethod
      steps={steps}
      headingId="method"
      Heading="h2"
      settings={{ why: false, amounts }}
      onSettingChange={() => {}}
      batch={batch}
      scale={scale}
    />,
  );
  return screen.getAllByRole('listitem').map((li) => li.querySelector('p')?.textContent ?? li.textContent);
};

describe('RecipeMethod step text', () => {
  const pastitsio = recipe('pastitsio').instructions;
  const boil = 'Heat the oven to 350°F. Bring 4 quarts of water and the pasta-water salt (2 Tbsp) to a boil in a large pot.';

  it('is the recipe as written at 1', () => {
    expect(pastitsio[0].detail).toBe(boil);
    expect(show(pastitsio)[0]).toBe(boil);
    expect(screen.queryByText(SCALED_STEPS_NOTE)).toBeNull();
  });

  it('scales every amount with amounts on', () => {
    expect(show(pastitsio, { scale: 2 })[0])
      .toBe('Heat the oven to 350°F. Bring 8 quarts of water and the pasta-water salt (4 Tbsp) to a boil in a large pot.');
    expect(screen.getByText(SCALED_STEPS_NOTE)).toBeTruthy();
  });

  it('with amounts off, takes the repeated amounts out and still scales the ones written into the sentence', () => {
    expect(show(pastitsio, { amounts: false, scale: 2 })[0])
      .toBe('Heat the oven to 350°F. Bring 8 quarts of water and the pasta-water salt to a boil in a large pot.');
    expect(screen.getByText(SCALED_STEPS_NOTE)).toBeTruthy();
  });

  it('with amounts off at 1, only takes the repeated amounts out', () => {
    expect(show(pastitsio, { amounts: false })[0])
      .toBe('Heat the oven to 350°F. Bring 4 quarts of water and the pasta-water salt to a boil in a large pot.');
    expect(screen.queryByText(SCALED_STEPS_NOTE)).toBeNull();
  });

  it('with amounts off, says nothing about scaling when no step has an amount left', () => {
    const steps = recipe('sheet-pan-paprika-chicken-thighs-with-potatoes').instructions;
    expect(show(steps, { amounts: false, scale: 2 })).toEqual(steps.map((s) => stripStepAmounts(s.detail)));
    expect(screen.queryByText(SCALED_STEPS_NOTE)).toBeNull();
  });

  it('writes a scaled package size the way the ingredient list does', () => {
    const steps = recipe('white-enchiladas').instructions;
    expect(steps[5].detail).toContain('green chiles (4 oz can, undrained)');
    expect(show(steps, { scale: 2 })[5]).toContain('green chiles (2 (4 oz) cans, undrained)');
  });

  it.each([true, false])('never scales a batch recipe, amounts %s', (amounts) => {
    const steps = recipe('chicken-tetrazzini').instructions;
    const one = show(steps, { amounts, batch: 'one 9x13' });
    cleanup();
    expect(show(steps, { amounts, batch: 'one 9x13', scale: 2 })).toEqual(one);
    expect(one[2]).toContain('to bring the total to 3 cups');
    expect(one[2]).toContain('4 quarts of water');
    expect(screen.queryByText(SCALED_STEPS_NOTE)).toBeNull();
    expect(screen.getByText(batchNote('one 9x13', 2))).toBeTruthy();
  });
});

// @vitest-environment jsdom
// The "Estimated nutrition" section on a recipe. Its data is not part of the
// page: it loads when the recipe opens. The section is there straight away
// (closed, empty), and the numbers arrive when the data does.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { displayRecipes } from '../../data/recipeIndex.js';
import { estimateServings } from '../../utils/estimateServings.js';
import { computeMacros } from '../../utils/nutrition.js';
import { loadedNutrition } from '../../data/nutrition/loadNutrition.js';
import RecipeView from './RecipeView.jsx';

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(here, '..', '..', 'data', 'nutrition', f), 'utf8'));
const foods = read('foods.json').foods;
const lines = read('lines.json').recipes;
const expected = (recipe) => computeMacros(recipe, estimateServings(recipe)?.servings, foods, lines);
const byId = (id) => displayRecipes.find((r) => r.id === id);

// The five numbers as the card prints them, in order.
const shown = (card) => [...card.querySelectorAll('span > span:first-child')].map((el) => el.textContent);
const printed = ({ perServing: p }) => [`${p.calories}`, `${p.protein}g`, `${p.fat}g`, `${p.carbs}g`, `${p.fiber}g`];
const section = () => screen.getByText('Estimated nutrition').closest('details');

afterEach(cleanup);

describe('Estimated nutrition on a recipe', () => {
  it('opens the recipe before the data is in, then shows the pinned numbers', async () => {
    const lasagna = byId('lasagna');
    expect(loadedNutrition()).toBe(null);
    render(<RecipeView recipe={lasagna} headingLevel={1} />);

    // The recipe is all there, and the section is in place with nothing under it yet.
    expect(screen.getByRole('heading', { level: 1, name: 'Lasagna' })).toBeTruthy();
    expect(section().open).toBe(false);
    expect(within(section()).queryByText(/Estimated Nutrition \(per/)).toBe(null);

    const title = await within(section()).findByText('Estimated Nutrition (per serving)');
    const want = expected(lasagna);
    expect(want.status).toBe('ok');
    expect(shown(title.parentElement)).toEqual(printed(want));
    expect(loadedNutrition()).not.toBe(null);
  });

  it('shows the next recipe its numbers without another wait', async () => {
    const stew = byId('beef-stew');
    render(<RecipeView recipe={stew} headingLevel={2} />);
    const title = await within(section()).findByText(/Estimated Nutrition \(per/);
    expect(shown(title.parentElement)).toEqual(printed(expected(stew)));
  });

  it('says why a skipped recipe has no estimate', async () => {
    const skipped = displayRecipes.find((r) => expected(r).status === 'skipped');
    expect(skipped).toBeTruthy();
    render(<RecipeView recipe={skipped} headingLevel={1} />);
    expect(await within(section()).findByText('Nutrition not estimated')).toBeTruthy();
    expect(within(section()).getByText(expected(skipped).reason)).toBeTruthy();
  });

  it('has no section on a recipe with nothing to estimate', () => {
    const seasoning = displayRecipes.find((r) => !r.is_blank && r.section === 'SEASONINGS');
    render(<RecipeView recipe={seasoning} headingLevel={1} />);
    expect(screen.queryByText('Estimated nutrition')).toBe(null);
  });
});

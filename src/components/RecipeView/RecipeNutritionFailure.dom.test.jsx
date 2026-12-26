// @vitest-environment jsdom
// The nutrition data did not load (offline before the service worker had it,
// or the chunk is gone after a deploy). The recipe must still be a recipe: the
// section says the numbers are unavailable and everything else works.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { displayRecipes } from '../../data/recipeIndex.js';
import RecipeView from './RecipeView.jsx';

const attempts = vi.hoisted(() => ({ count: 0 }));
// The dynamic import() of the data module rejects, every time.
vi.mock('../../data/nutrition/nutritionData.js', () => {
  attempts.count += 1;
  throw new Error('Failed to fetch dynamically imported module');
});

const byId = (id) => displayRecipes.find((r) => r.id === id);
const lasagna = byId('lasagna');
const section = () => screen.getByText('Estimated nutrition').closest('details');

afterEach(cleanup);

describe('a recipe when the nutrition data fails to load', () => {
  it('still shows the whole recipe, and says the nutrition is unavailable', async () => {
    render(<RecipeView recipe={lasagna} headingLevel={1} />);
    expect(await within(section()).findByText(/Nutrition unavailable: the nutrition data did not load/)).toBeTruthy();
    expect(within(section()).queryByText(/Estimated Nutrition \(per/)).toBe(null);

    expect(screen.getByRole('heading', { level: 1, name: 'Lasagna' })).toBeTruthy();
    const ingredients = screen.getByRole('region', { name: /ingredients/i });
    expect(within(ingredients).getAllByRole('checkbox')).toHaveLength(lasagna.ingredients.filter((i) => i.type === 'item').length);
    const method = screen.getByRole('region', { name: /method/i });
    expect(within(method).getAllByRole('listitem')).toHaveLength(lasagna.instructions.length);
    expect(attempts.count).toBe(1);
  });

  it('tries again when another recipe is opened', async () => {
    const before = attempts.count;
    const stew = byId('beef-stew');
    render(<RecipeView recipe={stew} headingLevel={1} />);
    expect(await within(section()).findByText(/Nutrition unavailable/)).toBeTruthy();
    expect(attempts.count).toBe(before + 1);
    expect(screen.getByRole('heading', { level: 1, name: stew.name })).toBeTruthy();
  });
});

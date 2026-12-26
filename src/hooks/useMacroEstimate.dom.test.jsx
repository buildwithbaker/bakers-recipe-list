// @vitest-environment jsdom
// The macro estimate loads its data on demand: nothing for a recipe that can
// never have an estimate, 'loading' then the real result for one that can, and
// no second load once the data is in.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { displayRecipes } from '../data/recipeIndex.js';
import { estimateServings } from '../utils/estimateServings.js';
import { computeMacros } from '../utils/nutrition.js';
import { loadNutrition, loadedNutrition } from '../data/nutrition/loadNutrition.js';
import { useMacroEstimate } from './useMacroEstimate.js';

// The real loader, wrapped so the tests can count calls.
vi.mock('../data/nutrition/loadNutrition.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, loadNutrition: vi.fn(real.loadNutrition) };
});

// What the numbers must be: the same math over the files read straight off disk.
const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(here, '..', 'data', 'nutrition', f), 'utf8'));
const foods = read('foods.json').foods;
const lines = read('lines.json').recipes;
const expected = (recipe) => computeMacros(recipe, estimateServings(recipe)?.servings, foods, lines);

const byId = (id) => displayRecipes.find((r) => r.id === id);
const lasagna = byId('lasagna');
const stew = byId('beef-stew');
const estimate = (recipe) => renderHook(({ r }) => useMacroEstimate(r, estimateServings(r)), { initialProps: { r: recipe } });

afterEach(cleanup);

// The tests run in order and share one module instance: the first two see the
// data not yet loaded, the rest see it loaded.
describe('useMacroEstimate', () => {
  it('never loads the data for a recipe that cannot have an estimate', async () => {
    const blank = displayRecipes.find((r) => r.is_blank);
    const seasoning = displayRecipes.find((r) => !r.is_blank && r.section === 'SEASONINGS');
    expect(blank && seasoning).toBeTruthy();
    for (const recipe of [null, blank, seasoning]) {
      const { result } = estimate(recipe);
      expect(result.current).toEqual({ status: 'none' });
    }
    await Promise.resolve();
    expect(loadNutrition).not.toHaveBeenCalled();
    expect(loadedNutrition()).toBe(null);
  });

  it('reports loading, then the same numbers the pinned data gives', async () => {
    const skipped = displayRecipes.find((r) => expected(r).status === 'skipped');
    expect(skipped).toBeTruthy();
    expect(loadedNutrition()).toBe(null);

    const withServings = estimate(lasagna);
    // No serving estimate: nothing to show unless the data says "skipped".
    const noServings = renderHook(() => useMacroEstimate(lasagna, null));
    const noServingsSkipped = renderHook(() => useMacroEstimate(skipped, null));
    expect(withServings.result.current).toEqual({ status: 'loading' });
    expect(noServings.result.current).toEqual({ status: 'none' });
    expect(noServingsSkipped.result.current).toEqual({ status: 'none' });
    expect(loadNutrition).toHaveBeenCalled();

    await waitFor(() => expect(withServings.result.current.status).toBe('ok'));
    expect(withServings.result.current).toEqual(expected(lasagna));
    expect(withServings.result.current.perServing.calories).toBeGreaterThan(0);
    expect(noServings.result.current).toEqual({ status: 'none' });
    await waitFor(() => expect(noServingsSkipped.result.current.status).toBe('skipped'));
    expect(noServingsSkipped.result.current.reason).toBe(lines[skipped.id].skip);
  });

  it('has the numbers on the first render once the data is in, and loads nothing again', () => {
    expect(loadedNutrition()).not.toBe(null);
    loadNutrition.mockClear();
    const { result } = estimate(stew);
    expect(result.current).toEqual(expected(stew));
    expect(result.current.status).toBe('ok');
    expect(loadNutrition).not.toHaveBeenCalled();
  });

  it('follows the view to another recipe', () => {
    const { result, rerender } = estimate(lasagna);
    expect(result.current).toEqual(expected(lasagna));
    rerender({ r: stew });
    expect(result.current).toEqual(expected(stew));
    rerender({ r: null });
    expect(result.current).toEqual({ status: 'none' });
  });

  it('gives every recipe the result the pinned data gives', () => {
    const seen = {};
    for (const recipe of displayRecipes) {
      const want = expected(recipe);
      const { result, unmount } = estimate(recipe);
      expect(result.current).toEqual(want);
      unmount();
      seen[want.status] = (seen[want.status] || 0) + 1;
    }
    expect(seen.ok).toBeGreaterThan(100);
    expect(seen.none).toBeGreaterThan(0);
    expect(seen.skipped).toBeGreaterThan(0);
    expect(seen.incomplete).toBeUndefined();
  });
});

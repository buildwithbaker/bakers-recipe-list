// @vitest-environment jsdom
// The shopping list in the whole app: what adding a meal or a recipe puts on
// it, what it replaces, and how a recipe that is there twice is labelled.
// vitest's BASE_URL is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import { recipesById } from './data/recipeIndex.js';
import { mealById } from './utils/mealSets.js';

const KEY = 'brl_shopping_list';
const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };

// Two real meals that share one recipe.
const KAFTA = mealById('lebanese-kafta-dinner');
const PERSIAN = mealById('persian-chicken-plate');
const SALAD = 'lebanese-cucumber-salad';
const SALAD_NAME = recipesById.get(SALAD).name;
const asWritten = (id) => recipesById.get(id).ingredients.filter((i) => i.type === 'item').map((i) => i.text);

const saved = () => JSON.parse(localStorage.getItem(KEY) ?? '[]');
const saladFrom = (meal) => saved().filter((i) => i.recipe === SALAD && i.meal === meal).map((i) => i.text);
const list = () => screen.getByRole('dialog', { name: 'Shopping list' });
const headings = () => within(list()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
const group = (label) => within(list()).getByRole('heading', { level: 3, name: label }).closest('section');
const button = (name, root = screen) => root.getByRole('button', { name });

// Each visit is a fresh load of the app, so the list also has to survive one.
function visit(url, state = LIST_STATE) {
  cleanup();
  window.history.replaceState(state, '', url);
  render(<App />);
}
function addMeal(meal, extraServings = 0) {
  visit(`/meals/${meal.id}/`);
  for (let i = 0; i < extraServings; i++) fireEvent.click(button('More servings'));
  fireEvent.click(button('Add the whole meal to the shopping list'));
}
function addRecipePage(id, moreServings = 0) {
  visit(`/r/${id}/`, { ...LIST_STATE, page: true });
  for (let i = 0; i < moreServings; i++) fireEvent.click(button('More servings'));
  fireEvent.click(button('Add to shopping list'));
  fireEvent.click(button(/^Add \d+ items?$/));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('two meals that share a recipe', () => {
  it('uses two meals that really do share it', () => {
    expect(KAFTA.recipes).toContain(SALAD);
    expect(PERSIAN.recipes).toContain(SALAD);
  });

  it('each keep their own amount, under a heading that says which dinner it is for', () => {
    addMeal(KAFTA, 2);
    const forKafta = saved().filter((i) => i.recipe === SALAD).map((i) => i.text);
    expect(headings()).toContain(SALAD_NAME);

    addMeal(PERSIAN);
    const all = saved().filter((i) => i.recipe === SALAD).map((i) => i.text);
    expect(all).toHaveLength(2 * asWritten(SALAD).length);
    expect(all.slice(0, forKafta.length)).toEqual(forKafta);
    expect(all.slice(forKafta.length)).not.toEqual(forKafta);

    const labels = headings();
    expect(labels).toHaveLength(KAFTA.recipes.length + PERSIAN.recipes.length);
    expect(labels).toContain(`${SALAD_NAME}, for ${KAFTA.name}`);
    expect(labels).toContain(`${SALAD_NAME}, for ${PERSIAN.name}`);
    expect(labels).not.toContain(SALAD_NAME);
    // A recipe that is there once keeps its plain name.
    expect(labels).toContain(recipesById.get('persian-chicken').name);
    expect(within(group(`${SALAD_NAME}, for ${KAFTA.name}`)).getAllByRole('listitem').map((li) => li.textContent)).toEqual(forKafta);
  });

  it('the same meal again replaces its own lines and leaves the other meal alone', () => {
    addMeal(KAFTA);
    addMeal(PERSIAN);
    const before = saved().map((i) => [i.recipe, i.meal, i.text]);
    expect(saladFrom(KAFTA.id)).toHaveLength(asWritten(SALAD).length);
    addMeal(PERSIAN);
    expect(saved().map((i) => [i.recipe, i.meal, i.text])).toEqual(before);
  });

  it('the same meal at other servings replaces its own amounts only', () => {
    addMeal(KAFTA);
    addMeal(PERSIAN);
    const [kafta, persian, count] = [saladFrom(KAFTA.id), saladFrom(PERSIAN.id), saved().length];
    addMeal(PERSIAN, 3);
    expect(saved()).toHaveLength(count);
    expect(saladFrom(KAFTA.id)).toEqual(kafta);
    expect(saladFrom(PERSIAN.id)).toHaveLength(persian.length);
    expect(saladFrom(PERSIAN.id)).not.toEqual(persian);
  });
});

describe('a recipe added from its own page', () => {
  it('replaces itself at the new servings, never doubles', () => {
    addRecipePage(SALAD);
    expect(saved().map((i) => i.text)).toEqual(asWritten(SALAD));
    addRecipePage(SALAD, 1);
    expect(saved()).toHaveLength(asWritten(SALAD).length);
    expect(saved().map((i) => i.text)).not.toEqual(asWritten(SALAD));
    expect(headings()).toEqual([SALAD_NAME]);
  });

  it('after a meal that has it, sits beside the meal, and again replaces only itself', () => {
    addMeal(KAFTA);
    const kafta = saladFrom(KAFTA.id);
    addRecipePage(SALAD);
    expect(saladFrom(KAFTA.id)).toEqual(kafta);
    expect(saladFrom(undefined)).toEqual(asWritten(SALAD));
    expect(headings().filter((h) => h.startsWith(SALAD_NAME))).toEqual([`${SALAD_NAME}, for ${KAFTA.name}`, SALAD_NAME]);

    addRecipePage(SALAD, 1);
    expect(saladFrom(KAFTA.id)).toEqual(kafta);
    expect(saladFrom(undefined)).toHaveLength(asWritten(SALAD).length);
    expect(saladFrom(undefined)).not.toEqual(asWritten(SALAD));
  });
});

describe('a list saved before lines remembered their meal', () => {
  const OLD = [
    { id: '1', text: '9 cucumbers', recipe: SALAD, checked: true },
    { id: '2', text: '2 lb ground beef', recipe: 'meatloaf', checked: false },
  ];
  beforeEach(() => localStorage.setItem(KEY, JSON.stringify(OLD)));

  it('loads as it was', () => {
    visit('/');
    fireEvent.click(screen.getAllByRole('button', { name: /^Shopping/ })[0]);
    expect(headings()).toEqual([SALAD_NAME, 'Meatloaf']);
    expect(button('9 cucumbers', within(list())).getAttribute('aria-pressed')).toBe('true');
    expect(saved()).toEqual(OLD);
  });

  it('the recipe page replaces its old lines; a meal leaves them', () => {
    addMeal(KAFTA);
    expect(saved().slice(0, 2)).toEqual(OLD);
    addRecipePage(SALAD);
    expect(saved().some((i) => i.text === '9 cucumbers')).toBe(false);
    expect(saladFrom(undefined)).toEqual(asWritten(SALAD));
    expect(saved()[0]).toEqual(OLD[1]);
  });
});

describe('the rest of the list still works on a recipe that is there twice', () => {
  const kaftaLabel = `${SALAD_NAME}, for ${KAFTA.name}`;
  const persianLabel = `${SALAD_NAME}, for ${PERSIAN.name}`;
  beforeEach(() => { addMeal(KAFTA); addMeal(PERSIAN); });

  it('ticks one dinner without the other, and Remove checked takes only that', () => {
    const count = saved().length;
    const rows = within(group(kaftaLabel)).getAllByRole('listitem');
    for (const row of rows) fireEvent.click(row.querySelector('[aria-pressed]'));
    expect(within(group(persianLabel)).queryAllByRole('button', { pressed: true })).toHaveLength(0);
    fireEvent.click(button(`Remove checked (${rows.length})`));
    expect(saved()).toHaveLength(count - rows.length);
    expect(saladFrom(PERSIAN.id)).toHaveLength(rows.length);
  });

  it('removing one group line by line leaves the other, which goes back to its plain name', () => {
    const persian = saladFrom(PERSIAN.id);
    expect(persian).toHaveLength(asWritten(SALAD).length);
    for (let n = saladFrom(KAFTA.id).length; n > 0; n--) {
      fireEvent.click(within(group(kaftaLabel)).getAllByRole('button', { name: /^Remove / })[0]);
    }
    expect(saladFrom(KAFTA.id)).toEqual([]);
    expect(saladFrom(PERSIAN.id)).toEqual(persian);
    expect(headings().filter((h) => h.startsWith(SALAD_NAME))).toEqual([SALAD_NAME]);
  });

  it('prints both headings, and Clear all empties the list', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    fireEvent.click(button('Print list'));
    expect(print).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
    // Print shows the sheet itself minus what is marked data-print-hide.
    for (const label of [kaftaLabel, persianLabel]) {
      expect(group(label).closest('[data-print-list]')).toBeTruthy();
      expect(group(label).querySelector('h3').closest('[data-print-hide]')).toBeNull();
    }
    fireEvent.click(button('Clear all'));
    await waitFor(() => expect(saved()).toEqual([]));
  });

  it('a meal that has since left the site still gets its own heading', () => {
    localStorage.setItem(KEY, JSON.stringify(saved().map((i) => (i.meal === KAFTA.id ? { ...i, meal: 'gone-meal' } : i))));
    visit('/');
    fireEvent.click(screen.getAllByRole('button', { name: /^Shopping/ })[0]);
    expect(headings()).toContain(`${SALAD_NAME}, for another meal`);
    expect(headings()).toContain(persianLabel);
  });
});

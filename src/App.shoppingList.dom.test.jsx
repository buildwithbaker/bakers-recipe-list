// @vitest-environment jsdom
// The shopping list in the whole app: what adding a meal or a recipe puts on
// it, what it replaces, and how a recipe that is there twice is labelled.
// vitest's BASE_URL is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import { recipesById } from './data/recipeIndex.js';
import { mealById } from './utils/mealSets.js';
import { shoppingTexts } from './utils/shoppingLines.js';

const KEY = 'brl_shopping_list';
const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };

// Two real meals that share one recipe.
const KAFTA = mealById('lebanese-kafta-dinner');
const PERSIAN = mealById('persian-chicken-plate');
const SALAD = 'lebanese-cucumber-salad';
const SALAD_NAME = recipesById.get(SALAD).name;
const asWritten = (id) => shoppingTexts(recipesById.get(id).ingredients, 1);

const saved = () => JSON.parse(localStorage.getItem(KEY) ?? '[]');
const saladFrom = (meal) => saved().filter((i) => i.recipe === SALAD && i.meal === meal).map((i) => i.text);
const list = () => screen.getByRole('dialog', { name: 'Shopping list' });
// A dinner is a level 3 heading with its recipes at level 4 under it; a recipe
// added from its own page is a level 3 heading of its own.
const names = (level, root = list()) => within(root).queryAllByRole('heading', { level }).map((h) => h.textContent);
const dinner = (name) => within(list()).getByRole('heading', { level: 3, name }).closest('section');
const inDinner = (meal, recipe) => within(dinner(meal)).getByRole('heading', { level: 4, name: recipe }).closest('section');
const texts = (section) => within(section).getAllByRole('listitem').map((li) => li.textContent);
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

    addMeal(PERSIAN);
    const all = saved().filter((i) => i.recipe === SALAD).map((i) => i.text);
    expect(all).toHaveLength(2 * asWritten(SALAD).length);
    expect(all.slice(0, forKafta.length)).toEqual(forKafta);
    expect(all.slice(forKafta.length)).not.toEqual(forKafta);

    expect(names(3)).toEqual([KAFTA.name, PERSIAN.name]);
    for (const meal of [KAFTA, PERSIAN]) {
      expect(names(4, dinner(meal.name))).toEqual(meal.recipes.map((id) => recipesById.get(id).name));
    }
    expect(texts(inDinner(KAFTA.name, SALAD_NAME))).toEqual(forKafta);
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
    expect(names(3)).toEqual([SALAD_NAME]);
    expect(names(4)).toEqual([]);
  });

  it('after a meal that has it, sits beside the meal, and again replaces only itself', () => {
    addMeal(KAFTA);
    const kafta = saladFrom(KAFTA.id);
    addRecipePage(SALAD);
    expect(saladFrom(KAFTA.id)).toEqual(kafta);
    expect(saladFrom(undefined)).toEqual(asWritten(SALAD));
    expect(names(3)).toEqual([KAFTA.name, SALAD_NAME]);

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
    expect(names(3)).toEqual([SALAD_NAME, 'Meatloaf']);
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
  beforeEach(() => { addMeal(KAFTA); addMeal(PERSIAN); });

  it('ticks one dinner without the other, and Remove checked takes only that', () => {
    const count = saved().length;
    const rows = within(inDinner(KAFTA.name, SALAD_NAME)).getAllByRole('listitem');
    for (const row of rows) fireEvent.click(row.querySelector('[aria-pressed]'));
    expect(within(inDinner(PERSIAN.name, SALAD_NAME)).queryAllByRole('button', { pressed: true })).toHaveLength(0);
    fireEvent.click(button(`Remove checked (${rows.length})`));
    expect(saved()).toHaveLength(count - rows.length);
    expect(saladFrom(PERSIAN.id)).toHaveLength(rows.length);
  });

  it('removing one group line by line leaves the other', () => {
    const persian = saladFrom(PERSIAN.id);
    expect(persian).toHaveLength(asWritten(SALAD).length);
    for (let n = saladFrom(KAFTA.id).length; n > 0; n--) {
      fireEvent.click(within(inDinner(KAFTA.name, SALAD_NAME)).getAllByRole('button', { name: /^Remove \d|^Remove [½¼¾⅓⅔⅛]/ })[0]);
    }
    expect(saladFrom(KAFTA.id)).toEqual([]);
    expect(saladFrom(PERSIAN.id)).toEqual(persian);
    expect(names(4, dinner(KAFTA.name))).not.toContain(SALAD_NAME);
    expect(names(4, dinner(PERSIAN.name))).toContain(SALAD_NAME);
  });

  it('prints both headings, and Clear all empties the list', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    fireEvent.click(button('Print list'));
    expect(print).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
    // Print shows the sheet itself minus what is marked data-print-hide.
    for (const { name } of [KAFTA, PERSIAN]) {
      expect(dinner(name).closest('[data-print-list]')).toBeTruthy();
      for (const h of dinner(name).querySelectorAll('h3, h4')) expect(h.closest('[data-print-hide]')).toBeNull();
    }
    for (const b of within(list()).getAllByRole('button', { name: /^Remove / })) expect(b.closest('[data-print-hide]')).toBeTruthy();
    fireEvent.click(button('Clear all'));
    await waitFor(() => expect(saved()).toEqual([]));
  });

  it('a meal that has since left the site still gets its own heading', () => {
    localStorage.setItem(KEY, JSON.stringify(saved().map((i) => (i.meal === KAFTA.id ? { ...i, meal: 'gone-meal' } : i))));
    visit('/');
    fireEvent.click(screen.getAllByRole('button', { name: /^Shopping/ })[0]);
    expect(names(3)).toEqual(['Another meal', PERSIAN.name]);
  });
});

describe('taking things off, and Undo', () => {
  const undo = () => fireEvent.click(within(list()).getByRole('button', { name: 'Undo' }));
  beforeEach(() => { addMeal(KAFTA); addRecipePage(SALAD); });

  it('Remove on a dinner takes all its recipes and nothing else; Undo brings them back as they were', () => {
    const before = saved();
    fireEvent.click(button(`Remove ${KAFTA.name}`));
    expect(saved()).toEqual(before.filter((i) => i.meal !== KAFTA.id));
    expect(names(3)).toEqual([SALAD_NAME]);
    undo();
    expect(saved()).toEqual(before);
    expect(within(list()).queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('Remove on one recipe takes it from that dinner only, and on a recipe of its own takes that', () => {
    const count = saved().length;
    fireEvent.click(button(`Remove ${SALAD_NAME} from ${KAFTA.name}`));
    expect(saladFrom(KAFTA.id)).toEqual([]);
    expect(saladFrom(undefined)).toEqual(asWritten(SALAD));
    fireEvent.click(button(`Remove ${SALAD_NAME}`));
    expect(saladFrom(undefined)).toEqual([]);
    expect(saved()).toHaveLength(count - 2 * asWritten(SALAD).length);
  });

  it('Clear all and Remove checked can be undone, check marks included', () => {
    fireEvent.click(within(list()).getAllByRole('button', { pressed: false })[1]);
    const before = saved();
    expect(before.filter((i) => i.checked)).toHaveLength(1);
    fireEvent.click(button('Remove checked (1)'));
    expect(saved()).toHaveLength(before.length - 1);
    undo();
    expect(saved()).toEqual(before);
    fireEvent.click(button('Clear all'));
    expect(saved()).toEqual([]);
    expect(within(list()).getByRole('status').textContent).toMatch(/^List cleared/);
    undo();
    expect(saved()).toEqual(before);
  });

  it('keeps the keyboard in the list after the button it was on has gone', () => {
    button('Clear all').focus();
    fireEvent.click(button('Clear all'));
    expect(list().contains(document.activeElement)).toBe(true);
  });

  it('closing the list ends the offer, so an old Undo cannot double what was added since', async () => {
    fireEvent.click(button(`Remove ${KAFTA.name}`));
    fireEvent.click(button('Close shopping list'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getAllByRole('button', { name: /^Shopping/ })[0]);
    expect(within(list()).queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});

describe('adding in one tap', () => {
  it('a recipe goes on whole, the list opens, and nothing on the page is struck through', () => {
    visit('/r/coconut-rice/', { ...LIST_STATE, page: true });
    const boxes = () => [...document.querySelectorAll('article input[type=checkbox]')].map((c) => c.checked);
    expect(boxes().some(Boolean)).toBe(false);
    fireEvent.click(button('Add to shopping list'));
    expect(list()).toBeTruthy();
    expect(boxes().some(Boolean)).toBe(false);
    expect(saved().map((i) => i.text)).toEqual(asWritten('coconut-rice'));
    expect(saved().some((i) => /water/.test(i.text))).toBe(false);
  });

  it('adding a dinner again keeps the check marks', () => {
    addMeal(KAFTA);
    fireEvent.click(within(list()).getAllByRole('button', { pressed: false })[0]);
    const checked = saved().filter((i) => i.checked).map((i) => i.text);
    addMeal(KAFTA);
    expect(saved().filter((i) => i.checked).map((i) => i.text)).toEqual(checked);
    expect(checked).toHaveLength(1);
  });
});

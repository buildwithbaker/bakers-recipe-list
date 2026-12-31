// @vitest-environment jsdom
// "This week" on the Meals page, in the whole app: ticking dinners, their
// servings, one tap onto the shopping list, and what is said when the list and
// the ticks no longer agree. vitest's BASE_URL is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import mealSets from './data/mealSets.json';
import { mealById, mealRecipes } from './utils/mealSets.js';
import { defaultPeople, mealPortions } from './utils/mealServings.js';
import { shoppingTexts } from './utils/shoppingLines.js';
import { isWeekly } from './utils/weekPicks.js';

const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };
const KAFTA = mealById('lebanese-kafta-dinner');
const PERSIAN = mealById('persian-chicken-plate');
const SALAD = 'lebanese-cucumber-salad';
const WEEKLY = mealSets.filter((m) => isWeekly(m.id));
const start = (meal) => defaultPeople(mealRecipes(meal), meal);
const wanted = (meal, people) => mealPortions(mealRecipes(meal), meal, people)
  .flatMap(({ recipe, scale }) => shoppingTexts(recipe.ingredients, scale).map((text) => [meal.id, recipe.id, text]));

const visit = (url = '/meals/') => {
  cleanup();
  window.history.replaceState(LIST_STATE, '', url);
  render(<App />);
};
const box = (meal) => screen.getByRole('checkbox', { name: `This week: ${meal.name}` });
const tick = (meal) => fireEvent.click(box(meal));
const card = (meal) => box(meal).closest('li');
const more = (meal) => fireEvent.click(screen.getByRole('button', { name: `More servings for ${meal.name}` }));
const bar = () => screen.queryByRole('region', { name: 'This week' });
const add = () => fireEvent.click(within(bar()).getByRole('button', { name: 'Add to shopping list' }));
const saved = () => JSON.parse(localStorage.getItem('brl_shopping_list') ?? '[]');
const lines = () => saved().map((i) => [i.meal, i.recipe, i.text]);
const closeList = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Close shopping list' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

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

it('water on a list saved before water was left off does not make a dinner look changed', async () => {
  visit();
  tick(KAFTA);
  add();
  await closeList();
  const before = card(KAFTA).textContent;
  const first = saved()[0];
  localStorage.setItem('brl_shopping_list', JSON.stringify([...saved(), { ...first, id: 'old', text: '2 cups water' }]));
  visit();
  expect(saved().some((line) => line.text === '2 cups water')).toBe(true);
  expect(card(KAFTA).textContent).toBe(before);
});

describe('ticking dinners', () => {
  it('offers a tick on every weeknight dinner and not on the others, with nothing ticked and no bar', () => {
    visit();
    expect(screen.getAllByRole('checkbox').map((c) => c.checked)).toEqual(WEEKLY.map(() => false));
    for (const meal of WEEKLY) expect(box(meal)).toBeTruthy();
    expect(bar()).toBeNull();
    expect(screen.queryByRole('button', { name: /servings/ })).toBeNull();
    expect(screen.getByText(/Raw chicken and ground meat keep 1 to 2 days in the fridge/)).toBeTruthy();
  });

  it('counts the ticks, and each starts at the meal page\'s own servings', () => {
    visit();
    tick(KAFTA);
    expect(within(bar()).getByText('1 dinner')).toBeTruthy();
    tick(PERSIAN);
    expect(within(bar()).getByText('2 dinners')).toBeTruthy();
    expect(within(card(KAFTA)).getByText(`Serves ${start(KAFTA)}`)).toBeTruthy();
    tick(KAFTA);
    tick(PERSIAN);
    expect(bar()).toBeNull();
  });

  it('a tick does not open the meal, and the name still does', () => {
    visit();
    tick(KAFTA);
    expect(window.location.pathname).toBe('/meals/');
    fireEvent.click(screen.getByRole('link', { name: KAFTA.name }));
    expect(window.location.pathname).toBe(`/meals/${KAFTA.id}/`);
  });

  it('ticks and servings are there on the next visit', () => {
    visit();
    tick(KAFTA);
    more(KAFTA);
    sessionStorage.clear();
    visit();
    expect(box(KAFTA).checked).toBe(true);
    expect(box(PERSIAN).checked).toBe(false);
    expect(within(card(KAFTA)).getByText(`Serves ${start(KAFTA) + 1}`)).toBeTruthy();
  });

  it('a saved number past what the meal allows comes back to the most it allows', () => {
    localStorage.setItem('brl_week_picks', JSON.stringify({ [KAFTA.id]: 5000, 'gone-meal': 4 }));
    visit();
    expect(within(bar()).getByText('1 dinner')).toBeTruthy();
    expect(within(card(KAFTA)).getByText(`Serves ${start(KAFTA) * 4}`)).toBeTruthy();
    expect(screen.getByRole('button', { name: `More servings for ${KAFTA.name}` }).disabled).toBe(true);
  });

  it('shares its number with the meal\'s own page, both ways', async () => {
    visit();
    tick(KAFTA);
    more(KAFTA);
    fireEvent.click(screen.getByRole('link', { name: KAFTA.name }));
    expect(screen.getByText(`Serves ${start(KAFTA) + 1}`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More servings' }));
    act(() => { window.history.back(); });
    await waitFor(() => expect(window.location.pathname).toBe('/meals/'));
    await waitFor(() => expect(within(card(KAFTA)).getByText(`Serves ${start(KAFTA) + 2}`)).toBeTruthy());
  });
});

describe('one tap onto the shopping list', () => {
  it('adds every ticked dinner at its servings, a shared recipe once for each', () => {
    visit();
    tick(PERSIAN);
    tick(KAFTA);
    more(KAFTA);
    add();
    expect(screen.getByRole('dialog', { name: 'Shopping list' })).toBeTruthy();
    expect(lines()).toEqual([...wanted(KAFTA, start(KAFTA) + 1), ...wanted(PERSIAN, start(PERSIAN))]);
    expect(new Set(saved().filter((i) => i.recipe === SALAD).map((i) => i.meal))).toEqual(new Set([KAFTA.id, PERSIAN.id]));
  });

  it('again replaces and never doubles, and leaves lines from elsewhere alone', async () => {
    const other = { id: '1', text: '9 cucumbers', recipe: SALAD, checked: true };
    localStorage.setItem('brl_shopping_list', JSON.stringify([other]));
    visit();
    tick(KAFTA);
    add();
    await closeList();
    more(KAFTA);
    tick(PERSIAN);
    add();
    expect(saved()[0]).toEqual(other);
    expect(lines().slice(1)).toEqual([...wanted(KAFTA, start(KAFTA) + 1), ...wanted(PERSIAN, start(PERSIAN))]);
  });
});

describe('when the list and the ticks differ, the card says so', () => {
  it('says a dinner is on the list, and when its amounts are not the ones chosen now', async () => {
    visit();
    tick(KAFTA);
    expect(within(card(KAFTA)).queryByText(/shopping list/)).toBeNull();
    add();
    await closeList();
    expect(within(card(KAFTA)).getByText('On your shopping list.')).toBeTruthy();
    more(KAFTA);
    expect(within(card(KAFTA)).getByText('Your shopping list has other amounts. Add again to update it.')).toBeTruthy();
    add();
    await closeList();
    expect(within(card(KAFTA)).getByText('On your shopping list.')).toBeTruthy();
  });

  it('unticking keeps the lines, says so on the card, and reads it out', async () => {
    visit();
    tick(KAFTA);
    add();
    await closeList();
    const before = saved();
    tick(KAFTA);
    expect(saved()).toEqual(before);
    expect(within(card(KAFTA)).getByText('Not ticked, but still on your shopping list. Remove it there.')).toBeTruthy();
    expect(screen.getByTestId('week-status').textContent).toBe(`${KAFTA.name}: not ticked, but still on your shopping list. Remove it there.`);
    expect(screen.getByTestId('week-status').getAttribute('role')).toBe('status');
  });

  it('unticking a dinner that was never added says nothing', () => {
    visit();
    tick(KAFTA);
    tick(KAFTA);
    expect(within(card(KAFTA)).queryByText(/shopping list/)).toBeNull();
    expect(screen.getByTestId('week-status').textContent).toBe('');
  });
});

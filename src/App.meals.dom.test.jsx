// @vitest-environment jsdom
// Meals in the whole app, against real (jsdom) history: every way in, Back out
// of each, the one servings control, the one shopping list, and the amount
// carried into a recipe. vitest's BASE_URL is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import mealSets from './data/mealSets.json';
import { recipesById } from './data/recipeIndex.js';
import { scaleIngredientText } from './utils/scaleIngredient.js';

const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };
const mount = (url = '/', state = LIST_STATE) => {
  window.history.replaceState(state, '', url);
  return render(<App />);
};
const goBack = () => act(() => { window.history.back(); });
const at = (path) => waitFor(() => expect(window.location.pathname).toBe(path));
const h1 = (name) => screen.getByRole('heading', { level: 1, name });
const region = (name) => screen.getByRole('region', { name });
const more = () => fireEvent.click(screen.getByRole('button', { name: 'More servings' }));
const amounts = () => within(region('Servings for the meal')).getAllByRole('listitem').map((li) => li.lastElementChild.textContent);
const savedList = () => JSON.parse(localStorage.getItem('brl_shopping_list') ?? '[]');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('getting to a meal, and Back', () => {
  it('the site menu opens the Meals page, a card opens the meal, and Back retraces it', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Meals' }));
    expect(window.location.pathname).toBe('/meals/');
    expect(h1(/^Meals/)).toBeTruthy();
    expect(document.title).toMatch(/^Meals/);
    expect(within(screen.getByRole('main')).getAllByRole('link').map((a) => a.textContent)).toEqual(mealSets.map((s) => s.name));

    fireEvent.click(screen.getByRole('link', { name: 'Meatloaf supper' }));
    expect(window.location.pathname).toBe('/meals/meatloaf-supper/');
    expect(h1('Meatloaf supper')).toBeTruthy();
    expect(document.title).toMatch(/^Meatloaf supper/);

    await goBack();
    await at('/meals/');
    await waitFor(() => expect(h1(/^Meals/)).toBeTruthy());
    await goBack();
    await at('/');
    await waitFor(() => expect(screen.getByRole('searchbox')).toBeTruthy());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('marks Meals as current in the menu on the Meals page, and leaves a meal for it', async () => {
    mount('/meals/');
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const link = within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Meals' });
    expect(link.getAttribute('aria-current')).toBe('page');
    fireEvent.click(link);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.pathname).toBe('/meals/');
    cleanup();

    mount('/meals/char-siu-night/');
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Meals' }));
    expect(window.location.pathname).toBe('/meals/');
    expect(h1(/^Meals/)).toBeTruthy();
  });

  it('the home shelf opens a meal and the Meals page', async () => {
    mount();
    fireEvent.click(within(region('Meals')).getByRole('link', { name: 'Thanksgiving dinner' }));
    expect(h1('Thanksgiving dinner')).toBeTruthy();
    await goBack();
    await at('/');
    await waitFor(() => region('Meals'));
    fireEvent.click(within(region('Meals')).getByRole('link', { name: 'See all meals' }));
    expect(window.location.pathname).toBe('/meals/');
  });

  it('a shared link opens the meal with the list behind it, and no tab is marked current', async () => {
    mount('/meals/game-day-snacks/', null);
    expect(h1('Game-day snacks')).toBeTruthy();
    for (const bar of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(bar.querySelector('[aria-current]')).toBeNull();
    }
    await goBack();
    await at('/');
    await waitFor(() => expect(screen.getByRole('searchbox')).toBeTruthy());
  });

  it('a meal that does not exist shows the Meals page at its own address', () => {
    mount('/meals/no-such-meal/', null);
    expect(h1(/^Meals/)).toBeTruthy();
    expect(window.location.pathname).toBe('/meals/');
  });

  it('a tab leaves it', () => {
    mount('/meals/char-siu-night/');
    fireEvent.click(screen.getAllByRole('button', { name: 'Pinned' })[0]);
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 2, name: 'Pinned' })).toBeTruthy();
  });

  it('"Make it a meal" on a recipe opens the meal, and Back returns to the recipe', async () => {
    mount('/r/meatloaf/', { ...LIST_STATE, page: true });
    fireEvent.click(screen.getByRole('link', { name: 'Make it a meal: Meatloaf supper' }));
    expect(h1('Meatloaf supper')).toBeTruthy();
    await goBack();
    await at('/r/meatloaf/');
    await waitFor(() => expect(h1('Meatloaf')).toBeTruthy());
  });
});

describe('one servings control', () => {
  it('scales every recipe, remembers the number, and carries the amount into a recipe', async () => {
    mount('/meals/meatloaf-supper/');
    expect(amounts()).toEqual(['8 servings (as written)', '8 servings (×1.33)', '8 servings (×2)']);
    for (let i = 0; i < 4; i++) more();
    expect(screen.getByText('Serves 12')).toBeTruthy();
    expect(amounts()).toEqual(['12 servings (×1.5)', '12 servings (×2)', '12 servings (×3)']);

    fireEvent.click(screen.getByRole('link', { name: 'Meatloaf' }));
    expect(window.location.pathname).toBe('/r/meatloaf/');
    expect(h1('Meatloaf')).toBeTruthy();
    expect(screen.getByText(/^12 servings/).textContent).toBe('12 servings (×1.50)');
    expect(screen.getByText('3 lb ground beef')).toBeTruthy();
    expect(window.history.state.scale).toBe(1.5);

    await goBack();
    await at('/meals/meatloaf-supper/');
    await waitFor(() => expect(screen.getByText('Serves 12')).toBeTruthy());
  });

  it('a reload of that recipe keeps the amount; the same recipe opened from the list is as written', () => {
    mount('/r/meatloaf/', { ...LIST_STATE, page: true, scale: 1.5 });
    expect(screen.getByText('3 lb ground beef')).toBeTruthy();
    cleanup();
    mount('/r/meatloaf/', { ...LIST_STATE, page: true });
    expect(screen.getByText('2 lb ground beef')).toBeTruthy();
  });

  it('a layer closing over the recipe does not put the amount back', async () => {
    mount('/r/meatloaf/', { ...LIST_STATE, page: true, scale: 1.5 });
    for (let i = 0; i < 4; i++) more(); // 12 servings to 16
    expect(screen.getByText('4 lb ground beef')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /^Shopping/ })[0]);
    await goBack();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('4 lb ground beef')).toBeTruthy();
  });

  it("the meal's amount wins over one chosen on the recipe before", () => {
    mount('/r/meatloaf/', { ...LIST_STATE, page: true });
    more();
    expect(screen.getByText(/^9 servings/)).toBeTruthy();
    cleanup();
    mount('/meals/meatloaf-supper/');
    fireEvent.click(screen.getByRole('link', { name: 'Meatloaf' }));
    expect(screen.getByText(/^8 servings/).textContent).toBe('8 servings');
  });

  it('a refresh with the shopping list open keeps the amount the meal carried over', () => {
    mount('/r/meatloaf/', { ...LIST_STATE, page: true, scale: 1.5 });
    fireEvent.click(screen.getAllByRole('button', { name: /^Shopping/ })[0]);
    const { state } = window.history;
    cleanup();
    mount('/r/meatloaf/', state);
    expect(screen.getByText('3 lb ground beef')).toBeTruthy();
  });

  it('two rolls each: the servings line, the shopping list, the recipe and the plate all use it', async () => {
    mount('/meals/thanksgiving-dinner/');
    const id = 'soft-pull-apart-dinner-rolls';
    const rolls = recipesById.get(id);
    fireEvent.click(screen.getByRole('button', { name: 'Fewer servings' }));
    expect(screen.getByText('Serves 15')).toBeTruthy();
    expect(within(region('Servings for the meal')).getByText('30 rolls, 2 each (as written)')).toBeTruthy();
    more();
    more();
    more();
    expect(screen.getByText('Serves 18')).toBeTruthy();
    expect(within(region('Servings for the meal')).getByText('36 rolls, 2 each (×1.2)')).toBeTruthy();
    const plate = region('Nutrition per plate');
    await within(plate).findByText(/2 rolls of Soft Pull-Apart Dinner Rolls/, {}, { timeout: 10000 });

    fireEvent.click(screen.getByRole('button', { name: 'Add the whole meal to the shopping list' }));
    expect(savedList().filter((i) => i.recipe === id).map((i) => i.text))
      .toEqual(rolls.ingredients.filter((i) => i.type === 'item').map((i) => scaleIngredientText(i.text, 1.2)));
    await goBack();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(within(region('The recipes')).getByRole('link', { name: rolls.name }));
    expect(window.history.state.scale).toBe(1.2);
    expect(screen.getByText(/^36 rolls/)).toBeTruthy();
  });

  it('Thanksgiving for 16 keeps the 30 rolls as written, everywhere', async () => {
    mount('/meals/thanksgiving-dinner/');
    const id = 'soft-pull-apart-dinner-rolls';
    const rolls = recipesById.get(id);
    expect(screen.getByText('Serves 16')).toBeTruthy();
    expect(within(region('Servings for the meal')).getByText('30 rolls, about 2 each (as written)')).toBeTruthy();
    await within(region('Nutrition per plate')).findByText(/2 rolls of Soft Pull-Apart Dinner Rolls/, {}, { timeout: 10000 });

    fireEvent.click(screen.getByRole('button', { name: 'Add the whole meal to the shopping list' }));
    expect(savedList().filter((i) => i.recipe === id).map((i) => i.text))
      .toEqual(rolls.ingredients.filter((i) => i.type === 'item').map((i) => i.text));
    await goBack();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(within(region('The recipes')).getByRole('link', { name: rolls.name }));
    expect(window.history.state.scale).toBeUndefined();
    expect(screen.getByText('1 large egg')).toBeTruthy();
  });

  it('game-day snacks: 12 people is 24 egg halves, as written', async () => {
    mount('/meals/game-day-snacks/');
    expect(screen.getByText('Serves 12')).toBeTruthy();
    expect(amounts()[0]).toBe('24 halves, 2 each (as written)');
    await within(region('Nutrition per plate')).findByText(/2 halves of Wasabi Deviled Eggs/, {}, { timeout: 10000 });
  });

  it('stops at 1 and at the most', () => {
    mount('/meals/shawarma-wrap-night/');
    fireEvent.click(screen.getByRole('button', { name: 'Fewer servings' }));
    expect(screen.getByText('Serves 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fewer servings' }).disabled).toBe(true);
    for (let i = 0; i < 7; i++) more();
    expect(screen.getByText('Serves 8')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'More servings' }).disabled).toBe(true);
  });
});

describe('one shopping list', () => {
  it('adds every ingredient of every recipe at the chosen amount, and again replaces rather than doubles', async () => {
    mount('/meals/meatloaf-supper/');
    for (let i = 0; i < 4; i++) more();
    const add = () => fireEvent.click(screen.getByRole('button', { name: 'Add the whole meal to the shopping list' }));
    add();
    const want = [['meatloaf', 1.5], ['mashed-potatoes', 2], ['honey-carrots', 3]].flatMap(([id, scale]) => (
      recipesById.get(id).ingredients.filter((i) => i.type === 'item').map((i) => [id, scaleIngredientText(i.text, scale)])
    ));
    expect(savedList().map((i) => [i.recipe, i.text])).toEqual(want);
    expect(screen.getByRole('dialog', { name: 'Shopping list' })).toBeTruthy();

    await goBack();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(h1('Meatloaf supper')).toBeTruthy();
    add();
    expect(savedList()).toHaveLength(want.length);
  });
});

describe('the rest of the page', () => {
  it("puts a meal's note at the top of the plan, before the first time in it", () => {
    const noted = mealSets.filter((s) => s.note);
    expect(noted.map((s) => s.id)).toEqual(['thanksgiving-dinner', 'meatloaf-supper']);
    for (const set of noted) {
      mount(`/meals/${set.id}/`);
      const plan = region('What to start first');
      expect(plan.querySelector('h2 + p').textContent, set.id).toBe(set.note);
      cleanup();
    }
  });

  it('shares the meal at its own address', async () => {
    const share = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { share }));
    mount('/meals/char-siu-night/');
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledWith({ title: 'Char siu night', url: `${window.location.origin}/meals/char-siu-night/` });
  });

  it('lists every recipe as a real link to its page', () => {
    mount('/meals/thanksgiving-dinner/');
    const cards = within(region('The recipes')).getAllByRole('link');
    expect(cards.map((a) => a.getAttribute('href')))
      .toEqual(mealSets.find((s) => s.id === 'thanksgiving-dinner').recipes.map((id) => `/r/${id}/`));
  });

  it('shows the plate once the nutrition data is in, and names what is left out', async () => {
    mount('/meals/thanksgiving-dinner/');
    const plate = region('Nutrition per plate');
    await within(plate).findByText('Estimated Nutrition (per plate)', {}, { timeout: 10000 });
    expect(within(plate).getByText(/Not dietitian-verified/)).toBeTruthy();
    expect(within(plate).getByRole('heading', { level: 3, name: 'Left out of the total' })).toBeTruthy();
    expect(within(plate).getByRole('listitem').textContent).toMatch(/^Citrus-Herb Dry-Brined Turkey.*no serving count/);
  });
});

// @vitest-environment jsdom
// The site menu inside the whole app, against real (jsdom) history: the Menu
// button in the masthead, the menu as a history layer (Escape and Back close
// it and the address stays put), and where every item lands. vitest's BASE_URL
// is '/'. The menu on its own is in components/SiteMenu/SiteMenu.dom.test.jsx.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import { resolveRecipe } from './data/recipeIndex.js';
import { isDraft } from './data/sections.js';
import { recipeKeyFromPath } from './utils/recipeRoute.js';
import { SURPRISE_POOL } from './utils/surpriseRecipe.js';

const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };
const menuButton = () => screen.getByRole('button', { name: 'Menu' });
const masthead = () => menuButton().closest('header');
const dialog = () => screen.queryByRole('dialog', { name: 'Menu' });
const openMenu = () => { fireEvent.click(menuButton()); return dialog(); };
const item = (name) => within(dialog()).getByRole(/^(All recipes|Learn to Cook|About)$/.test(name) ? 'link' : 'button', { name });
const choose = (name) => { openMenu(); fireEvent.click(item(name)); };
const goBack = () => act(() => { window.history.back(); });
const mount = (url = '/', state = LIST_STATE) => {
  window.history.replaceState(state, '', url);
  return render(<App />);
};
// history.length cannot count entries here: jsdom keeps one history for the
// whole file, and a push made after a Back drops the entries ahead of it. So
// the writes themselves are counted.
const watchHistory = () => ({
  push: vi.spyOn(window.history, 'pushState'),
  replace: vi.spyOn(window.history, 'replaceState'),
});
const itemLabels = () => within(dialog()).getAllByRole('listitem').map((li) => li.textContent);
const recipeOnScreen = () => resolveRecipe(recipeKeyFromPath(window.location.pathname));

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('masthead Menu button', () => {
  it('is the first control in the masthead: an icon and the word Menu, collapsed', () => {
    mount();
    const controls = [...masthead().querySelectorAll('a, button')];
    expect(controls[0]).toBe(menuButton());
    expect(menuButton().textContent).toBe('Menu');
    expect(menuButton().querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(menuButton().getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('leaves no About icon and no Share icon in the masthead, on the list or on a recipe page', () => {
    for (const [url, state] of [['/', LIST_STATE], ['/r/lasagna/', null], ['/about/', LIST_STATE]]) {
      mount(url, state);
      const names = [...masthead().querySelectorAll('a, button')]
        .map((el) => el.getAttribute('aria-label') ?? el.textContent);
      expect(names.filter((n) => /about|share/i.test(n))).toEqual([]);
      cleanup();
    }
  });

  it('keeps the tabs: Recipes, Pinned and Shopping in the header and in the phone bar', () => {
    mount();
    const bars = screen.getAllByRole('navigation', { name: 'Main' });
    expect(bars).toHaveLength(2);
    expect(masthead().contains(bars[0])).toBe(true);
    expect(masthead().contains(bars[1])).toBe(false);
    for (const bar of bars) {
      expect(within(bar).getAllByRole('button').map((b) => b.textContent)).toEqual(['Recipes', 'Pinned', 'Shopping']);
    }
  });
});

describe('the site menu as a layer', () => {
  it('opens on one new history entry without changing the address', () => {
    mount('/?q=chili');
    const { push, replace } = watchHistory();
    openMenu();
    expect(dialog()).toBeTruthy();
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
    expect(push).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
    expect(window.history.state.overlays).toEqual(['menu']);
    expect(`${window.location.pathname}${window.location.search}`).toBe('/?q=chili');
    expect(dialog().hasAttribute('data-hides-tabbar')).toBe(true);
  });

  it('lists exactly the approved items in order, with no Install item until a prompt is offered', () => {
    mount();
    openMenu();
    expect(itemLabels()).toEqual(['All recipes', 'Surprise me', 'Meals', 'Learn to Cook', 'Pinned', 'Made', 'About', 'Share this site']);
  });

  it('Escape closes it by stepping Back: same address, focus back on the Menu button', async () => {
    mount('/about/');
    openMenu();
    expect(dialog().contains(document.activeElement)).toBe(true);
    const { push, replace } = watchHistory();
    const back = vi.spyOn(window.history, 'back');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(window.location.pathname).toBe('/about/');
    expect(window.history.state.overlays).toEqual([]);
    expect(back).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(menuButton());
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('the browser Back closes it and stays on the page', async () => {
    for (const [url, state] of [['/', LIST_STATE], ['/r/lasagna/', null], ['/learning-to-cook/', LIST_STATE]]) {
      mount(url, state);
      const address = window.location.href;
      openMenu();
      expect(window.location.href).toBe(address);
      await goBack();
      await waitFor(() => expect(dialog()).toBeNull());
      expect(window.location.href).toBe(address);
      expect(document.activeElement).toBe(menuButton());
      cleanup();
    }
  });

  it('the Close button and the scrim close it the same way', async () => {
    mount();
    openMenu();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close menu' }));
    await waitFor(() => expect(dialog()).toBeNull());
    openMenu();
    fireEvent.click(dialog().previousElementSibling); // the scrim
    await waitFor(() => expect(dialog()).toBeNull());
    expect(window.location.pathname).toBe('/');
  });

  it('comes back open on Forward, like the shopping list', async () => {
    mount();
    openMenu();
    await goBack();
    await waitFor(() => expect(dialog()).toBeNull());
    await act(() => { window.history.forward(); });
    await waitFor(() => expect(dialog()).toBeTruthy());
  });
});

describe('site menu items', () => {
  it('All recipes: from another page it lands on the list, and Back returns to that page, not the menu', async () => {
    mount('/about/');
    const { push, replace } = watchHistory();
    choose('All recipes');
    expect(dialog()).toBeNull();
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('searchbox')).toBeTruthy();
    // One push (the menu opening); the destination replaced that entry.
    expect(push).toHaveBeenCalledTimes(1);
    expect(replace.mock.calls.some(([state, , url]) => url === '/' && state.overlays.length === 0)).toBe(true);
    expect(window.history.state).toEqual(LIST_STATE);
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/about/'));
    expect(dialog()).toBeNull();
  });

  it('All recipes: on the list it closes the menu, goes to the top and clears the search', async () => {
    mount('/?q=chili');
    expect(screen.getByRole('searchbox').value).toBe('chili');
    const { push } = watchHistory();
    const back = vi.spyOn(window.history, 'back');
    openMenu();
    expect(item('All recipes').getAttribute('aria-current')).toBe('page');
    fireEvent.click(item('All recipes'));
    await waitFor(() => expect(dialog()).toBeNull());
    await waitFor(() => expect(screen.getByRole('searchbox').value).toBe(''));
    expect(`${window.location.pathname}${window.location.search}`).toBe('/');
    expect(push).toHaveBeenCalledTimes(1); // only the menu opening
    expect(back).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 }));
  });

  it('All recipes: clears the category and the filters too', async () => {
    mount();
    const chips = screen.getByRole('group', { name: 'Categories and filters' });
    const category = chips.querySelector('[data-cat]:not([data-cat=""])');
    fireEvent.click(category);
    expect(category.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(chips).getByRole('button', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pinned only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close filters' }));
    expect(within(chips).getByRole('button', { name: /^Filters · 1$/ })).toBeTruthy();

    choose('All recipes');
    await waitFor(() => expect(dialog()).toBeNull());
    const after = screen.getByRole('group', { name: 'Categories and filters' });
    expect(within(after).getByRole('button', { name: 'Filters' }).getAttribute('aria-pressed')).toBe('false');
    expect(after.querySelector('[data-cat=""]').getAttribute('aria-pressed')).toBe('true');
    expect(after.querySelectorAll('[data-cat][aria-pressed="true"]')).toHaveLength(1);
  });

  it('Learn to Cook: opens the page at its old address, and Back returns to the list', async () => {
    mount();
    const { push } = watchHistory();
    openMenu();
    expect(item('Learn to Cook').getAttribute('href')).toBe('/learning-to-cook/');
    fireEvent.click(item('Learn to Cook'));
    expect(dialog()).toBeNull();
    expect(window.location.pathname).toBe('/learning-to-cook/');
    expect(screen.getByRole('heading', { level: 1, name: 'Learn to Cook' })).toBeTruthy();
    expect(push).toHaveBeenCalledTimes(1);
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(dialog()).toBeNull();
    expect(screen.getByRole('searchbox')).toBeTruthy();
  });

  it('Pinned: shows the Pinned tab, and Back returns to where the menu was opened', async () => {
    mount('/learning-to-cook/');
    choose('Pinned');
    expect(dialog()).toBeNull();
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 2, name: 'Pinned' })).toBeTruthy();
    expect(window.history.state).toEqual({ overlays: [], page: false, tab: 'pinned' });
    for (const bar of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(bar).getByRole('button', { name: 'Pinned' }).getAttribute('aria-current')).toBe('page');
    }
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/learning-to-cook/'));
    expect(dialog()).toBeNull();
  });

  it('About: opens /about/, and Back returns to the list', async () => {
    mount();
    choose('About');
    expect(window.location.pathname).toBe('/about/');
    expect(screen.getByRole('heading', { level: 1, name: "About Baker's Recipe List" })).toBeTruthy();
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(dialog()).toBeNull();
  });

  it('Surprise me: from the list it opens a written Cookbook recipe as a card, never a blank or a draft', async () => {
    const random = vi.spyOn(Math, 'random');
    const n = SURPRISE_POOL.length;
    // Both ends of the range and two rolls from the middle. Every slot of the
    // pool is rolled in utils/surpriseRecipe.test.js; each pass here mounts the
    // whole app, so it is kept to four.
    const rolls = [0, 0.999999, (Math.floor(n / 3) + 0.5) / n, (Math.floor((2 * n) / 3) + 0.5) / n];
    const seen = new Set();
    for (const roll of rolls) {
      mount();
      random.mockReturnValue(roll);
      const { push } = watchHistory();
      push.mockClear();
      choose('Surprise me');
      const recipe = recipeOnScreen();
      expect(recipe).toBeTruthy();
      expect(recipe.is_blank).toBe(false);
      expect(isDraft(recipe)).toBe(false);
      expect(SURPRISE_POOL).toContain(recipe);
      seen.add(recipe.id);
      expect(dialog()).toBeNull();
      // A card over the list, on the entry that was the menu's.
      expect(screen.getByRole('dialog', { name: recipe.name })).toBeTruthy();
      expect(push).toHaveBeenCalledTimes(1);
      expect(window.history.state).toEqual(LIST_STATE);
      await goBack();
      await waitFor(() => expect(window.location.pathname).toBe('/'));
      expect(screen.queryByRole('dialog')).toBeNull();
      cleanup();
    }
    expect(seen.size).toBe(rolls.length);
  }, 30000);

  it('Surprise me: from a page with no list behind it, it opens as a full page and never the recipe already open', async () => {
    mount('/about/');
    choose('Surprise me');
    const first = recipeOnScreen();
    expect(first).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: first.name })).toBeTruthy();
    expect(window.history.state.page).toBe(true);
    expect(screen.queryByRole('heading', { level: 1, name: "About Baker's Recipe List" })).toBeNull();

    // From that recipe page, with the dice pointing at the same recipe.
    const index = SURPRISE_POOL.filter((r) => r.id !== first.id).length; // any roll works: it is excluded
    vi.spyOn(Math, 'random').mockReturnValue((index - 0.5) / SURPRISE_POOL.length);
    choose('Surprise me');
    const second = recipeOnScreen();
    expect(second.id).not.toBe(first.id);
    expect(screen.getByRole('heading', { level: 1, name: second.name })).toBeTruthy();
    await goBack();
    await waitFor(() => expect(recipeOnScreen()?.id).toBe(first.id));
  }, 30000);

  it('Install the app: appears when the browser offers a prompt, opens it, then hides again', async () => {
    mount();
    openMenu();
    expect(within(dialog()).queryByText('Install the app')).toBeNull();

    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn().mockResolvedValue() });
    act(() => { window.dispatchEvent(offer); });
    expect(offer.defaultPrevented).toBe(true);
    expect(itemLabels()).toEqual([
      'All recipes', 'Surprise me', 'Meals', 'Learn to Cook', 'Pinned', 'Made', 'About', 'Share this site', 'Install the app',
    ]);

    fireEvent.click(item('Install the app'));
    expect(offer.prompt).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(dialog()).toBeNull());
    expect(window.location.pathname).toBe('/');
    openMenu();
    expect(within(dialog()).queryByText('Install the app')).toBeNull();
  });

  it('Install the app: goes away once the app is installed', () => {
    mount();
    act(() => { window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: vi.fn() })); });
    openMenu();
    expect(within(dialog()).getByText('Install the app')).toBeTruthy();
    act(() => { window.dispatchEvent(new Event('appinstalled')); });
    expect(within(dialog()).queryByText('Install the app')).toBeNull();
  });
});

// @vitest-environment jsdom
// Finding a recipe and coming back to it, inside the whole app and against real
// (jsdom) history: "All recipes" from a shared link, "Quickest first" on the
// list and in search, and the menu's Made list. vitest's BASE_URL is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import { DRAFT_ROWS, LISTED_ROWS, categoryOf } from './data/catalog.js';
import { recipesById } from './data/recipeIndex.js';
import { DRAFT_LABEL, DRAFT_MADE_LABEL, isDraft } from './data/sections.js';
import { formatCookDate } from './utils/cookDates.js';
import { totalMinutes } from './utils/totalTime.js';

const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };
const mount = (url = '/', state = LIST_STATE) => {
  window.history.replaceState(state, '', url);
  return render(<App />);
};
const goBack = () => act(() => { window.history.back(); });
const at = (path) => waitFor(() => expect(window.location.pathname).toBe(path));
const button = (name) => screen.getByRole('button', { name });
const chooseInMenu = (name, role = 'button') => {
  fireEvent.click(button('Menu'));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole(role, { name }));
};
const cards = () => [...screen.getByRole('main').querySelectorAll('li h3 a[href^="/r/"]')];
const cardIds = () => cards().map((a) => a.getAttribute('href').slice(3, -1));
const headings = () => within(screen.getByRole('main')).queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);
const search = (value) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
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

describe('"All recipes" on a full recipe page', () => {
  it('from a shared link: goes to the list, and Back returns to the recipe', async () => {
    mount('/r/lasagna/', null);
    fireEvent.click(button('All recipes'));
    await at('/');
    expect(screen.getByRole('searchbox')).toBeTruthy();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
    await goBack();
    await at('/r/lasagna/');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Lasagna' })).toBeTruthy());
  });

  it('from a card opened as a full page: steps Back to the list it came from', async () => {
    mount();
    fireEvent.click(screen.getByRole('link', { name: 'Lasagna' }));
    fireEvent.click(button('Open full page'));
    const push = vi.spyOn(window.history, 'pushState');
    const back = vi.spyOn(window.history, 'back');
    fireEvent.click(button('All recipes'));
    await at('/');
    await waitFor(() => expect(screen.getByRole('searchbox')).toBeTruthy());
    expect(back).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it('from a meal: goes to the list, not back to the meal', async () => {
    mount('/meals/meatloaf-supper/');
    fireEvent.click(screen.getByRole('link', { name: 'Meatloaf' }));
    fireEvent.click(button('All recipes'));
    await at('/');
    await goBack();
    await at('/r/meatloaf/');
  });
});

describe('servings, card to full page', () => {
  it('"Open full page" keeps the servings', () => {
    mount();
    fireEvent.click(screen.getByRole('link', { name: 'Meatloaf' }));
    fireEvent.click(button('More servings'));
    expect(screen.getByText(/^9 servings/)).toBeTruthy();
    fireEvent.click(button('Open full page'));
    expect(screen.getByRole('heading', { level: 1, name: 'Meatloaf' })).toBeTruthy();
    expect(screen.getByText(/^9 servings/)).toBeTruthy();
    expect(window.location.search).toBe('');
  });
});

describe('Quickest first', () => {
  const times = () => cardIds().map((id) => totalMinutes(recipesById.get(id)) ?? Infinity);
  const ascending = (list) => [...list].sort((a, b) => a - b);

  it('is off to start with; on, the list is one run of every recipe, shortest total first', () => {
    mount();
    expect(button('Quickest first').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button('Quickest first'));
    expect(headings()).toEqual([`Quickest first${LISTED_ROWS.length}`]);
    expect(cards()).toHaveLength(LISTED_ROWS.length);
    expect(times()).toEqual(ascending(times()));
    // Off again: the headings are back.
    fireEvent.click(button('Quickest first'));
    expect(headings().length).toBeGreaterThan(2);
  });

  it('orders inside a category, which keeps its heading, and the chips stay put', () => {
    mount();
    const chips = () => [...document.querySelectorAll('[data-cat]')].map((c) => c.textContent);
    const before = chips();
    fireEvent.click(button('Quickest first'));
    expect(chips()).toEqual(before);
    fireEvent.click(document.querySelector('[data-cat="mains"]'));
    expect(headings()).toHaveLength(1);
    expect(headings()[0]).toMatch(/^Mains/);
    expect(cardIds().every((id) => categoryOf(recipesById.get(id)).id === 'mains')).toBe(true);
    expect(times()).toEqual(ascending(times()));
  });

  it("orders search results with the same switch, Chef's Drafts still last", async () => {
    mount();
    search('chicken');
    const results = async () => { await screen.findByText(/results? for “chicken”/); return cardIds(); };
    const before = await results();
    fireEvent.click(button('Quickest first'));
    const after = await results();
    expect([...after].sort()).toEqual([...before].sort());
    const drafts = after.map((id) => isDraft(recipesById.get(id)));
    expect(DRAFT_ROWS.length).toBeGreaterThan(0);
    expect(drafts).toEqual([...drafts].sort((a, b) => a - b));
    const cookbook = times().filter((_, i) => !drafts[i]);
    expect(cookbook).toEqual(ascending(cookbook));
    // The same setting on the list.
    search('');
    await waitFor(() => expect(headings()[0]).toMatch(/^Quickest first/));
  });
});

describe('Made, from the menu', () => {
  const day = (month, d) => new Date(2026, month - 1, d, 12);
  const save = () => {
    localStorage.setItem('brl_made_v1', JSON.stringify(['lasagna', 'meatloaf', 'quinoa']));
    localStorage.setItem('brl_cook_log', JSON.stringify({
      lasagna: { dates: [day(3, 1).toISOString()], notes: '' },
      meatloaf: { dates: [day(3, 2).toISOString(), day(12, 20).toISOString()], notes: '' },
    }));
  };

  it('lists the made recipes newest first, with the date last made on each card; Back returns', async () => {
    save();
    mount('/about/');
    chooseInMenu('Made');
    expect(window.location.pathname).toBe('/');
    expect(headings()).toEqual(['Made3']);
    expect(cardIds()).toEqual(['meatloaf', 'lasagna', 'quinoa']);
    const text = cards().map((a) => a.closest('li').textContent);
    expect(text[0]).toContain(`Made ${formatCookDate(day(12, 20))}`);
    expect(text[1]).toContain(`Made ${formatCookDate(day(3, 1))}`);
    expect(button('Filters · 1')).toBeTruthy();
    fireEvent.click(button('Menu'));
    expect(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: 'Made' }).getAttribute('aria-current')).toBe('page');
    await goBack();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await goBack();
    await at('/about/');
  });

  it("keeps a Chef's Draft that was cooked, with its draft label; the whole list still has none", () => {
    const draft = DRAFT_ROWS[0];
    localStorage.setItem('brl_made_v1', JSON.stringify(['lasagna', draft.id]));
    localStorage.setItem('brl_cook_log', JSON.stringify({
      lasagna: { dates: [day(3, 1).toISOString()], notes: '' },
      [draft.id]: { dates: [day(12, 20).toISOString()], notes: '' },
    }));
    mount();
    expect(cardIds()).not.toContain(draft.id);
    chooseInMenu('Made');
    expect(headings()).toEqual(['Made2']);
    expect(cardIds()).toEqual([draft.id, 'lasagna']);
    const [draftCard, cookbookCard] = cards().map((a) => within(a.closest('li')));
    // "Draft" beside the date, never "not cooked yet".
    expect(draftCard.getByText(DRAFT_MADE_LABEL)).toBeTruthy();
    expect(draftCard.queryByText(DRAFT_LABEL)).toBeNull();
    expect(cookbookCard.queryByText(DRAFT_MADE_LABEL)).toBeNull();
    // Every chip still counts exactly what it shows.
    fireEvent.click(document.querySelector('[data-cat="chefs-drafts"]'));
    expect(cardIds()).toEqual([draft.id]);
    // "Not made yet" and the whole list are the Cookbook only.
    fireEvent.click(button('Filters · 1'));
    fireEvent.click(button('Not made yet'));
    fireEvent.click(button('Close filters'));
    expect(cards()).toHaveLength(0);
    fireEvent.click(document.querySelector('[data-cat=""]'));
    expect(cards()).toHaveLength(LISTED_ROWS.length - 1);
    expect(document.querySelector('[data-cat="chefs-drafts"]')).toBeNull();
  });

  it('from the list: Back is the whole list again, and a refresh or a recipe keeps Made', async () => {
    save();
    mount();
    chooseInMenu('Made');
    expect(cards()).toHaveLength(3);
    // A recipe and Back.
    fireEvent.click(cards()[0]);
    await goBack();
    await at('/');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cards()).toHaveLength(3);
    // A refresh: the app starts again on the same history entry.
    cleanup();
    render(<App />);
    expect(cards()).toHaveLength(3);
    await goBack();
    await waitFor(() => expect(cards().length).toBeGreaterThan(3));
  });

  it('"All recipes" in the menu, and turning the filter off, both bring the whole list back', async () => {
    save();
    mount();
    chooseInMenu('Made');
    chooseInMenu('All recipes', 'link');
    await waitFor(() => expect(cards().length).toBeGreaterThan(3));
    chooseInMenu('Made');
    expect(cards()).toHaveLength(3);
    fireEvent.click(button('Filters · 1'));
    fireEvent.click(button('Any'));
    fireEvent.click(button('Close filters'));
    expect(cards().length).toBeGreaterThan(3);
    expect(window.history.state.made).toBeUndefined();
  });

  it('says what to do when nothing is made yet', () => {
    mount();
    chooseInMenu('Made');
    expect(headings()).toEqual(['Nothing made yet']);
    fireEvent.click(button('Show all recipes'));
    expect(cards().length).toBeGreaterThan(3);
  });
});

// @vitest-environment jsdom
// Which tab the bar marks current. On About, Learning to Cook and Chef's
// Drafts none is: those pages are not one of the three tabs. vitest's BASE_URL
// is '/', so the paths come from recipeRoute.js rather than being typed here.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../App.jsx';
import { TAB_PINNED, TAB_RECIPES, TAB_SHOPPING } from '../../utils/navHistory.js';
import { aboutPath, draftsPath, learningPath } from '../../utils/recipeRoute.js';
import TabBar, { currentTab } from './TabBar.jsx';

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

// Both bars (App renders the phone bar and the header bar; CSS shows one).
const bars = () => screen.getAllByRole('navigation', { name: 'Main' });
const tabsOf = (bar) => within(bar).getAllByRole('button');
// For each bar, the index of the tab marked current, or -1.
const currentIndexes = () => bars().map((bar) => tabsOf(bar).findIndex((b) => b.getAttribute('aria-current') === 'page'));
const marked = () => bars().flatMap((bar) => [...bar.querySelectorAll('[aria-current]')]);

describe('currentTab', () => {
  it('is the active tab on a page that belongs to a tab', () => {
    for (const tab of [TAB_RECIPES, TAB_PINNED, TAB_SHOPPING]) expect(currentTab(tab, false)).toBe(tab);
  });

  it('is none on a page that is not one of the tabs', () => {
    expect(currentTab(TAB_RECIPES, true)).toBeNull();
    expect(currentTab(TAB_PINNED, true)).toBeNull();
  });

  it('is still Shopping while the shopping list is open over such a page', () => {
    expect(currentTab(TAB_SHOPPING, true)).toBe(TAB_SHOPPING);
  });
});

describe('TabBar', () => {
  const bar = (props) => render(<TabBar placement="bottom" onTab={() => {}} listCount={0} {...props} />);

  it('marks the active tab current, and only that one', () => {
    bar({ active: TAB_RECIPES });
    const current = tabsOf(bars()[0]).map((b) => b.getAttribute('aria-current'));
    expect(current).toEqual(['page', null, null]);
  });

  it('marks no tab current with offTabs, and keeps all three tabs', () => {
    bar({ active: TAB_RECIPES, offTabs: true });
    expect(tabsOf(bars()[0])).toHaveLength(3);
    expect(marked()).toEqual([]);
  });

  it('does not fill the Pinned star unless Pinned is current', () => {
    const fill = () => tabsOf(bars()[0])[1].querySelector('svg').getAttribute('fill');
    bar({ active: TAB_PINNED });
    const filled = fill();
    cleanup();
    bar({ active: TAB_PINNED, offTabs: true });
    expect(marked()).toEqual([]);
    expect(fill()).not.toBe(filled);
  });

  it('still calls onTab for every tab with offTabs', () => {
    const onTab = vi.fn();
    bar({ active: TAB_RECIPES, offTabs: true, onTab });
    for (const b of tabsOf(bars()[0])) fireEvent.click(b);
    expect(onTab.mock.calls.map((c) => c[0])).toEqual([TAB_RECIPES, TAB_PINNED, TAB_SHOPPING]);
  });
});

describe('the bar in the app', () => {
  const open = (path) => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', path);
    render(<App />);
  };

  it('marks Recipes current on the list', () => {
    open('/');
    expect(bars().length).toBeGreaterThan(0);
    for (const i of currentIndexes()) expect(i).toBe(0);
  });

  it.each([
    ['About', aboutPath],
    ['Learning', learningPath],
    ['Drafts', draftsPath],
  ])('marks no tab current on the %s page', (_name, path) => {
    open(path());
    expect(window.location.pathname).toBe(path());
    expect(bars().length).toBeGreaterThan(0);
    for (const bar of bars()) expect(tabsOf(bar)).toHaveLength(3);
    expect(marked()).toEqual([]);
  });

  it('marks Shopping current while the shopping list is open over About', () => {
    open(aboutPath());
    const shoppingOf = (bar) => tabsOf(bar)[2];
    fireEvent.click(shoppingOf(bars()[0]));
    for (const i of currentIndexes()) expect(i).toBe(2);
  });

  it('goes back to marking Recipes when its tab is tapped on About', () => {
    open(aboutPath());
    fireEvent.click(tabsOf(bars()[0])[0]);
    expect(window.location.pathname).toBe('/');
    for (const i of currentIndexes()) expect(i).toBe(0);
  });
});

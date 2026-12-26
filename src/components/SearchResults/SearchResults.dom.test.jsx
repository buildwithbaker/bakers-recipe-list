// @vitest-environment jsdom
// Search as a person uses it: the Name / Ingredient / All toggle beside the
// box, there only while the box has text (App owns the mode; a tag click puts
// it back to All; it never reaches the URL), and Chef's Drafts turning up in
// results with their draft pill.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../App.jsx';
import { CookHistoryProvider } from '../../context/CookHistoryContext.jsx';
import { DRAFT_ROWS } from '../../data/catalog.js';
import { DRAFT_LABEL } from '../../data/sections.js';
import { SEARCH_MODES } from '../../utils/search.js';
import SearchResults from './SearchResults.jsx';
import { SearchModeContext } from './searchModeContext.js';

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

const modeGroup = () => screen.getByRole('group', { name: 'Search in' });
const queryModeGroup = () => screen.queryByRole('group', { name: 'Search in' });
const modeButton = (name) => within(modeGroup()).getByRole('button', { name });
const resultNames = () => within(screen.getAllByRole('list')[0]).getAllByRole('link').map((a) => a.textContent);
const search = (value) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });

describe('search mode toggle', () => {
  beforeEach(() => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', '/');
  });

  it('is not there while the box is empty, and takes no space', () => {
    render(<App />);
    expect(screen.getByRole('searchbox').value).toBe('');
    expect(queryModeGroup()).toBeNull();
    // Not hidden with CSS: nothing is rendered after the search box at all.
    expect(screen.getByRole('search').nextElementSibling).toBeNull();
  });

  // The show / hide rule itself is tested on the box alone
  // (SearchBar.dom.test.jsx); here, that App wires it and keeps the mode.
  it('appears with text, goes when the box is cleared, and keeps the chosen mode meanwhile', () => {
    render(<App />);
    search('lasagna');
    expect(screen.getByRole('search').nextElementSibling).toBe(modeGroup());
    fireEvent.click(modeButton('Ingredient'));
    search('');
    expect(queryModeGroup()).toBeNull();
    search('lasagna');
    expect(modeButton('Ingredient').getAttribute('aria-pressed')).toBe('true');
  });

  it('offers Name, Ingredient and All beside the box, All pressed by default', () => {
    render(<App />);
    search('onion');
    const buttons = within(modeGroup()).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Name', 'Ingredient', 'All']);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
  });

  it('switches what the query is matched against, and keeps the mode out of the URL', async () => {
    render(<App />);
    search('onion');
    await screen.findByText(/results? for “onion”$/);
    // Spicy Breakfast Sausage Patties has onion only as onion powder.
    expect(resultNames()).toContain('Spicy Breakfast Sausage Patties');

    fireEvent.click(modeButton('Ingredient'));
    expect(modeButton('Ingredient').getAttribute('aria-pressed')).toBe('true');
    expect(modeButton('All').getAttribute('aria-pressed')).toBe('false');
    await screen.findByText(/results? for “onion” in ingredients/);
    expect(resultNames()).not.toContain('Spicy Breakfast Sausage Patties');
    expect(resultNames()).toContain('Persian Chicken');

    fireEvent.click(modeButton('Name'));
    await screen.findByText(/results? for “onion” in names/);
    expect(resultNames()).toContain('Quick Pickled Red Onions');
    expect(resultNames()).not.toContain('Persian Chicken');

    expect(window.location.search).toBe('?q=onion');
  });

  it('says which field it searched when nothing matches', async () => {
    render(<App />);
    search('cloves');
    fireEvent.click(modeButton('Name'));
    await screen.findByText('No match for “cloves” in names');
    screen.getByText('Searching recipe names only.');
  });

  it('goes back to All when a tag is clicked', async () => {
    render(<App />);
    // The switch needs text in the box: pick Ingredient on a search, then
    // clear the box to get the list back. The mode is kept (test above).
    search('onion');
    fireEvent.click(modeButton('Ingredient'));
    expect(modeButton('Ingredient').getAttribute('aria-pressed')).toBe('true');
    search('');
    fireEvent.click(await screen.findByRole('link', { name: 'Lasagna' }));
    const dialog = await screen.findByRole('dialog');
    const tag = within(within(dialog).getByRole('group', { name: 'Category and tags' })).getAllByRole('button')[0];
    // The pill reads "Make ahead"; the search it runs is exactly that tag, "#make-ahead".
    const expected = `#${tag.textContent.toLowerCase().replace(/ /g, '-')}`;
    fireEvent.click(tag);
    await waitFor(() => expect(screen.getByRole('searchbox').value).toBe(expected));
    expect(modeButton('All').getAttribute('aria-pressed')).toBe('true');
    expect(modeButton('Ingredient').getAttribute('aria-pressed')).toBe('false');
  });
});

describe("search results: Chef's Drafts", () => {
  const draft = DRAFT_ROWS[0];

  it('a draft is found, and its card wears the draft pill', () => {
    expect(draft).toBeTruthy();
    render(
      <CookHistoryProvider>
        <SearchModeContext.Provider value={SEARCH_MODES.NAME}>
          <SearchResults query={draft.name} onViewRecipe={() => {}} onClear={() => {}} />
        </SearchModeContext.Provider>
      </CookHistoryProvider>,
    );
    const card = screen.getByRole('link', { name: draft.name }).closest('li');
    expect(within(card).getByText(DRAFT_LABEL)).toBeTruthy();
  });

  it('"red onion" in the app lists the 2 drafts that use it, each with its pill', async () => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', '/');
    render(<App />);
    search('red onion');
    await screen.findByText('5 results for “red onion”');
    for (const name of ['Sheet-Pan Chicken Shawarma \\(Thigh\\)', 'California Burgers with Special Sauce']) {
      const card = screen.getByRole('link', { name: new RegExp(name) }).closest('li');
      expect(within(card).getByText(DRAFT_LABEL)).toBeTruthy();
    }
    // The rest are Cookbook: Persian Chicken, Quick Pickled Red Onions (graduated
    // 2026-10-31), and Sheet-Pan Chicken Shawarma (Breast) (live 2026-11-08).
    for (const name of ['Persian Chicken', 'Quick Pickled Red Onions', 'Sheet-Pan Chicken Shawarma \\(Breast\\)']) {
      const card = screen.getByRole('link', { name: new RegExp(name) }).closest('li');
      expect(within(card).queryByText(DRAFT_LABEL)).toBeNull();
    }
  });
});

// @vitest-environment jsdom
// The list as a person uses it: cards are links, search narrows them, Filters
// opens its sheet, a card opens its recipe and the star pins without opening.
// Chef's Drafts are never listed here (a footer link is the one way to their
// page), but search finds them, each wearing its draft pill.
import { useState } from 'react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { allMeals } from '../../utils/mealSets.js';
import userEvent from '@testing-library/user-event';
import { CookHistoryProvider } from '../../context/CookHistoryContext.jsx';
import { LISTED_ROWS, groupByCategory } from '../../data/catalog.js';
import { displayRecipes } from '../../data/recipeIndex.js';
import { CUISINE_TAGS, getEffectiveTags } from '../../utils/autoTags.js';
import { draftsPath, recipePath } from '../../utils/recipeRoute.js';
import { DRAFT_LABEL, DRAFTS_INTRO, isDraft } from '../../data/sections.js';
import SearchBar from '../SearchBar/SearchBar.jsx';
import RecipeList from './RecipeList.jsx';

// The list and the search box share one query, the way App wires them.
function ListWithSearch({ onViewRecipe, onOpenDrafts }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  return (
    <CookHistoryProvider>
      <SearchBar value={query} onChange={setQuery} />
      <RecipeList
        onViewRecipe={onViewRecipe}
        searchQuery={query}
        onSearch={setQuery}
        category={category}
        onCategoryChange={setCategory}
        onOpenDrafts={onOpenDrafts}
      />
    </CookHistoryProvider>
  );
}

const shelf = () => screen.queryByRole('region', { name: 'Meals' });
// Recipe cards only: not the footer links, not the Meals shelf. The shelf is
// looked up once, not once per link: a role query walks the whole page, and
// that made these tests grow with the number of recipes and time out.
const cardLinks = () => {
  const meals = shelf();
  return within(screen.getByRole('main')).getAllByRole('link').filter((a) => !a.closest('footer') && !meals?.contains(a));
};
const drafts = displayRecipes.filter((r) => isDraft(r) && !r.is_blank);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('RecipeList', () => {
  it('renders every written recipe as a link to its page', () => {
    render(<ListWithSearch onViewRecipe={() => {}} />);
    const links = cardLinks();
    expect(links).toHaveLength(LISTED_ROWS.length);
    expect(links.map((a) => [a.textContent, a.getAttribute('href')]))
      .toEqual(LISTED_ROWS.map((r) => [r.name, recipePath(r.id)]));
    const lasagna = screen.getByRole('link', { name: 'Lasagna' });
    expect(lasagna.getAttribute('href')).toBe(recipePath('lasagna'));
  // First render in the file, so it also pays the start-up cost: room for a busy PC.
  }, 30000);

  it('counts on every chip exactly the cards it shows, under one heading', async () => {
    const user = userEvent.setup();
    render(<ListWithSearch onViewRecipe={() => {}} />);
    const row = screen.getByRole('group', { name: 'Categories and filters' });
    const chips = [...row.querySelectorAll('[data-cat]:not([data-cat=""])')];
    expect(chips.map((c) => c.dataset.cat)).toEqual(groupByCategory(LISTED_ROWS).map((g) => g.category.id));
    let total = 0;
    for (const chip of chips) {
      await user.click(chip);
      const n = cardLinks().length;
      expect(n).toBeGreaterThan(0);
      const [h, ...more] = within(screen.getByRole('main')).getAllByRole('heading', { level: 2 });
      expect(more).toEqual([]);
      expect(h.textContent).toBe(chip.textContent);
      expect(chip.textContent.replace(/\d+$/, '') + n).toBe(chip.textContent);
      total += n;
    }
    expect(total).toBe(LISTED_ROWS.length);
  });

  it('shows the Meals shelf on the plain list only: not in a search, a category or a filter', async () => {
    const user = userEvent.setup();
    render(<ListWithSearch onViewRecipe={() => {}} />);
    expect(within(shelf()).getAllByRole('listitem')).toHaveLength(allMeals.length);
    expect(within(shelf()).getByRole('link', { name: 'Meatloaf supper' }).getAttribute('href')).toBe('/meals/meatloaf-supper/');
    expect(within(shelf()).getByRole('link', { name: 'See all meals' }).getAttribute('href')).toBe('/meals/');

    const chips = screen.getByRole('group', { name: 'Categories and filters' });
    const category = chips.querySelector('[data-cat]:not([data-cat=""])');
    await user.click(category);
    expect(shelf()).toBeNull();
    await user.click(category);
    expect(shelf()).toBeTruthy();

    await user.click(within(chips).getByRole('button', { name: 'Filters' }));
    await user.click(screen.getByRole('button', { name: 'Pinned only' }));
    expect(shelf()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Pinned only' }));
    expect(shelf()).toBeTruthy();

    await user.type(screen.getByRole('searchbox'), 'meatloaf');
    await screen.findByText(/results? for/);
    expect(shelf()).toBeNull();
  });

  it('narrows the list as you type in search', async () => {
    const user = userEvent.setup();
    render(<ListWithSearch onViewRecipe={() => {}} />);
    await user.type(screen.getByRole('searchbox'), 'king ranch');
    await screen.findByText(/1 result for/);
    expect(cardLinks().map((a) => a.textContent)).toEqual(['King Ranch Chicken Casserole']);
  });

  it('offers every cuisine with a listed recipe in the Filters sheet, on top of the 24 most-used tags, each once', async () => {
    const user = userEvent.setup();
    render(<ListWithSearch onViewRecipe={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const offered = within(screen.getByRole('group', { name: 'Tags' })).getAllByRole('button')
      .map((b) => `#${b.textContent.replace(/\d+$/, '')}`);
    expect(new Set(offered).size).toBe(offered.length);
    const has = (tag) => LISTED_ROWS.filter((r) => getEffectiveTags(r).includes(tag)).length;
    // A cuisine with no listed recipe is not offered: it would empty the list.
    for (const tag of CUISINE_TAGS) expect(offered.includes(tag), tag).toBe(has(tag) > 0);
    const all = [...new Set(LISTED_ROWS.flatMap(getEffectiveTags))]
      .sort((a, b) => has(b) - has(a) || a.localeCompare(b));
    const top = all.filter((t) => has(t) > 1).slice(0, 24);
    expect(new Set(offered)).toEqual(new Set([...top, ...CUISINE_TAGS.filter(has)]));
    expect(offered.length).toBeGreaterThan(top.length);
    const chip = screen.getByRole('button', { name: `indian${has('#indian')}` });
    await user.click(chip);
    expect(cardLinks()).toHaveLength(has('#indian'));
  });

  it('puts Filters first in the chip row, and it opens the Filters dialog', async () => {
    const user = userEvent.setup();
    render(<ListWithSearch onViewRecipe={() => {}} />);
    const row = screen.getByRole('group', { name: 'Categories and filters' });
    const [first] = within(row).getAllByRole('button');
    expect(first).toBe(within(row).getByRole('button', { name: 'Filters' }));
    expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull();
    await user.click(first);
    screen.getByRole('dialog', { name: 'Filters' });
  });

  it('opens a recipe when you click its card', async () => {
    const user = userEvent.setup();
    const onViewRecipe = vi.fn();
    render(<ListWithSearch onViewRecipe={onViewRecipe} />);
    await user.click(screen.getByRole('link', { name: 'Lasagna' }));
    expect(onViewRecipe).toHaveBeenCalledTimes(1);
    expect(onViewRecipe.mock.calls[0][0]).toMatchObject({ id: 'lasagna', name: 'Lasagna' });
  });

  it('pins and unpins with the star, without opening the recipe', async () => {
    const user = userEvent.setup();
    const onViewRecipe = vi.fn();
    render(<ListWithSearch onViewRecipe={onViewRecipe} />);
    const star = () => screen.getByRole('button', { name: 'Pin Lasagna' });
    expect(star().getAttribute('aria-pressed')).toBe('false');
    await user.click(star());
    expect(star().getAttribute('aria-pressed')).toBe('true');
    await user.click(star());
    expect(star().getAttribute('aria-pressed')).toBe('false');
    expect(onViewRecipe).not.toHaveBeenCalled();
  });
});

describe("RecipeList: Chef's Drafts", () => {
  it('has at least one draft to test against', () => {
    expect(drafts.length).toBeGreaterThan(0);
  });

  it('never lists a draft: no card, no heading, no chip, no label, no explainer', () => {
    render(<ListWithSearch onViewRecipe={() => {}} />);
    const main = screen.getByRole('main');
    for (const d of drafts) expect(within(main).queryByRole('link', { name: d.name })).toBeNull();
    expect(document.getElementById('g-chefs-drafts')).toBeNull();
    expect(within(screen.getByRole('group', { name: 'Categories and filters' })).queryByRole('button', { name: /Chef's Drafts/ })).toBeNull();
    expect(screen.queryByText(DRAFT_LABEL)).toBeNull();
    expect(screen.queryByText(DRAFTS_INTRO)).toBeNull();
  });

  it('returns every draft in search results by its exact name, with its draft pill', async () => {
    render(<ListWithSearch onViewRecipe={() => {}} />);
    for (const d of drafts) {
      // One change event per draft: typing the name key by key made the test
      // grow with the number of drafts and time out.
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: d.name } });
      await screen.findByRole('status');
      const link = await screen.findByRole('link', { name: d.name });
      expect(within(link.closest('li')).getByText(DRAFT_LABEL)).toBeTruthy();
    }
  });

  it('ends with a quiet "Chef\'s Drafts" footer link to /drafts/, after the last section', () => {
    render(<ListWithSearch onViewRecipe={() => {}} />);
    const link = screen.getByRole('link', { name: "Chef's Drafts" });
    expect(link.getAttribute('href')).toBe(draftsPath());
    const footer = link.closest('footer');
    expect(footer).toBeTruthy();
    const sections = screen.getByRole('main').querySelectorAll('section');
    // Nothing that lists recipes comes after it.
    expect(sections[sections.length - 1].compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('opens the Drafts page when the footer link is clicked', async () => {
    const user = userEvent.setup();
    const onOpenDrafts = vi.fn();
    render(<ListWithSearch onViewRecipe={() => {}} onOpenDrafts={onOpenDrafts} />);
    await user.click(screen.getByRole('link', { name: "Chef's Drafts" }));
    expect(onOpenDrafts).toHaveBeenCalledTimes(1);
  });
});

// @vitest-environment jsdom
// The full recipe page: tag pills above the title, times in the header facts,
// the "Make it a meal" block and the ingredient-line links to set members.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { displayRecipes } from '../../data/recipeIndex.js';
import { getEffectiveTags } from '../../utils/autoTags.js';
import { chipLabel } from '../RecipeCard/cardChips.js';
import { categoryOf } from '../../data/catalog.js';
import { CookHistoryProvider } from '../../context/CookHistoryContext.jsx';
import RecipePage from '../RecipePage/RecipePage.jsx';
import RecipeView from './RecipeView.jsx';

const byId = (id) => displayRecipes.find((r) => r.id === id);
const shawarma = byId('sheet-pan-chicken-shawarma-breasts');
const breakfast = displayRecipes.find((r) => r.section === 'BREAKFAST' && !r.is_blank && getEffectiveTags(r).length > 1);
const short = (a) => a.getAttribute('href').replace(/^.*\/r\//, '/r/');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const page = (recipe, props = {}) => render(
  <CookHistoryProvider><RecipePage recipe={recipe} onBackToList={() => {}} {...props} /></CookHistoryProvider>,
);

describe('tag pills', () => {
  it('puts the category first, then the tags as pills, dropping a tag that repeats the category', () => {
    page(breakfast);
    const row = screen.getByRole('group', { name: 'Category and tags' });
    expect(row.firstElementChild.textContent).toBe(categoryOf(breakfast).label);
    expect(row.firstElementChild.tagName).not.toBe('BUTTON');
    const effective = getEffectiveTags(breakfast);
    expect(effective).toContain('#breakfast');
    const buttons = within(row).getAllByRole('button').map((b) => b.textContent);
    expect(buttons).toEqual(effective.filter((t) => t !== '#breakfast').map(chipLabel));
    expect(buttons).not.toContain('Breakfast');
    // The row sits above the title.
    expect(row.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the cuisine as a pill on a main, since the heading no longer says it', () => {
    page(shawarma);
    const row = screen.getByRole('group', { name: 'Category and tags' });
    expect(row.firstElementChild.textContent).toBe('Mains');
    expect(within(row).getByRole('button', { name: 'Middle eastern' })).toBeTruthy();
  });

  it('calls onTagClick with the tag, and has no bottom Tags section', () => {
    const onTagClick = vi.fn();
    page(shawarma, { onTagClick });
    const row = screen.getByRole('group', { name: 'Category and tags' });
    const first = within(row).getAllByRole('button')[0];
    fireEvent.click(first);
    expect(onTagClick).toHaveBeenCalledWith(getEffectiveTags(shawarma)[0]);
    expect(first.hasAttribute('data-print-hide')).toBe(true);
    expect(screen.queryByRole('region', { name: 'Tags' })).toBeNull();
  });
});

describe('header facts', () => {
  it('shows the times and the Plan ahead chip, with no ingredient or step counts', () => {
    const r = displayRecipes.find((x) => !x.is_blank && x.waitTime && x.prepTime && x.cookTime);
    expect(r, 'a timed recipe with a wait').toBeTruthy();
    render(<CookHistoryProvider><RecipeView recipe={r} headingLevel={1} /></CookHistoryProvider>);
    // The header only: the Ingredients and Method headings keep their own counts.
    const text = screen.getByRole('heading', { level: 1 }).closest('header').textContent;
    expect(text).toMatch(/hands-on/);
    expect(text).toMatch(/Plan ahead: /);
    expect(text).not.toMatch(/\d+ ingredients/);
    expect(text).not.toMatch(/\d+ steps/);
    expect(screen.getByRole('link', { name: 'Jump to method' })).toBeTruthy();
    expect(text).toMatch(/Source:/);
  });

  it('shows the Mostly hands-off chip when the cooking is long and unattended', () => {
    const r = { ...shawarma, prepTime: 'PT20M', cookTime: 'PT7H30M' };
    render(<CookHistoryProvider><RecipeView recipe={r} headingLevel={1} /></CookHistoryProvider>);
    const header = screen.getByRole('heading', { level: 1 }).closest('header');
    expect(within(header).getByText('Mostly hands-off: 7 hr 30 min')).toBeTruthy();
    expect(header.textContent).toMatch(/7 hr 50 min · 20 min hands-on/);
  });

  it('shows no Mostly hands-off chip for a quick recipe', () => {
    const r = { ...shawarma, prepTime: 'PT20M', cookTime: 'PT20M' };
    render(<CookHistoryProvider><RecipeView recipe={r} headingLevel={1} /></CookHistoryProvider>);
    expect(document.body.textContent).toMatch(/hands-on/);
    expect(document.body.textContent).not.toMatch(/Mostly hands-off/);
  });

  it('shows just Jump to method and Source for a recipe with no times', () => {
    const r = { ...shawarma, prepTime: undefined, cookTime: undefined, waitTime: undefined };
    render(<CookHistoryProvider><RecipeView recipe={r} headingLevel={1} /></CookHistoryProvider>);
    expect(document.body.textContent).not.toMatch(/hands-on|Plan ahead|Mostly hands-off/);
    expect(screen.getByRole('link', { name: 'Jump to method' })).toBeTruthy();
  });
});

describe('Jump to method', () => {
  // The page itself has no smooth scrolling (globals.css), so this asks for its own.
  it.each([[false, 'smooth'], [true, 'auto']])('with reduced motion %s it moves with %s', (calm, behavior) => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: calm })));
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    try {
      page(shawarma);
      scrolled.mockClear();
      fireEvent.click(screen.getByRole('link', { name: 'Jump to method' }));
      expect(scrolled).toHaveBeenCalledTimes(1);
      expect(scrolled).toHaveBeenCalledWith({ block: 'start', behavior });
      expect(scrolled.mock.instances[0].textContent).toMatch(/^Method/);
    } finally {
      delete Element.prototype.scrollIntoView;
    }
  });
});

describe('Make it a meal', () => {
  it('lists the other three members of the shawarma set, in set order', () => {
    page(shawarma);
    const nav = screen.getByRole('navigation', { name: 'Shawarma wrap night' });
    expect(within(nav).getByRole('heading', { level: 2, name: 'Make it a meal: Shawarma wrap night' }).textContent).toBe('Make it a meal');
    expect(nav.textContent).toContain('Shawarma wrap night · 4 recipes made to go together');
    const [heading, ...cards] = within(nav).getAllByRole('link');
    expect(heading.getAttribute('href')).toBe('/meals/shawarma-wrap-night/');
    expect(cards.map(short)).toEqual([
      '/r/quinoa/', '/r/smashed-spiced-cucumbers-mint/', '/r/quick-pickled-red-onions/',
    ]);
  });

  it('navigates through onViewRelated on a plain click', () => {
    const onViewRelated = vi.fn();
    page(shawarma, { onViewRelated });
    const nav = screen.getByRole('navigation', { name: 'Shawarma wrap night' });
    fireEvent.click(within(nav).getAllByRole('link')[1]);
    expect(onViewRelated).toHaveBeenCalledWith(expect.objectContaining({ id: 'quinoa' }));
  });

  it('opens the meal from its heading, one heading per meal the recipe is in', () => {
    const onOpenMeals = vi.fn();
    page(byId('lebanese-cucumber-salad'), { onOpenMeals });
    const headings = screen.getAllByRole('link', { name: /^Make it a meal: / });
    expect(headings.map((a) => a.getAttribute('aria-label'))).toEqual([
      'Make it a meal: Lebanese kafta dinner', 'Make it a meal: Persian chicken plate',
    ]);
    fireEvent.click(headings[1]);
    expect(onOpenMeals).toHaveBeenCalledWith('persian-chicken-plate');
  });

  it('starts at the amount a meal carried over, and the buttons step to the next size from there', () => {
    page(byId('soft-pull-apart-dinner-rolls'), { startScale: 16 / 30 });
    expect(screen.getByText(/^16 rolls/).textContent).toBe('16 rolls (×0.53)');
    fireEvent.click(screen.getByRole('button', { name: 'Fewer servings' }));
    expect(screen.getByText(/^15 rolls/).textContent).toBe('15 rolls (×0.50)');
    cleanup();
    sessionStorage.clear();
    page(byId('soft-pull-apart-dinner-rolls'), { startScale: 16 / 30 });
    fireEvent.click(screen.getByRole('button', { name: 'More servings' }));
    expect(screen.getByText(/^30 rolls/).textContent).toBe('30 rolls');
  });

  it('is absent on a recipe in no set, and in the modal frame', () => {
    page(byId('lasagna'));
    expect(screen.queryByText('Make it a meal')).toBeNull();
    cleanup();
    render(<CookHistoryProvider><RecipeView recipe={shawarma} headingLevel={2} /></CookHistoryProvider>);
    expect(screen.queryByText('Make it a meal')).toBeNull();
  });
});

describe('ingredient-line links', () => {
  it('links the set members named in the shawarma ingredients and leaves the rest plain', () => {
    page(shawarma);
    const links = within(screen.getByRole('region', { name: /ingredients/i })).getAllByRole('link');
    expect(links.map(short)).toEqual(['/r/smashed-spiced-cucumbers-mint/', '/r/quick-pickled-red-onions/']);
    expect(links[0].textContent).toBe('Smashed Spiced Cucumbers with Mint');
    expect(links[0].closest('label').textContent).toBe('Smashed Spiced Cucumbers with Mint, drained');
  });

  it('shows no links on a recipe in no set', () => {
    page(byId('lasagna'));
    expect(within(screen.getByRole('region', { name: /ingredients/i })).queryAllByRole('link')).toEqual([]);
  });

  it('opens the linked recipe through onViewRecipe on a plain click', () => {
    const onViewRelated = vi.fn();
    page(shawarma, { onViewRelated });
    fireEvent.click(within(screen.getByRole('region', { name: /ingredients/i })).getAllByRole('link')[1]);
    expect(onViewRelated).toHaveBeenCalledWith(expect.objectContaining({ id: 'quick-pickled-red-onions' }));
  });
});

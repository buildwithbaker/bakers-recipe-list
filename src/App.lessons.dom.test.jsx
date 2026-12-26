// @vitest-environment jsdom
// Learn to Cook inside the whole app: the class page, the lesson pages under
// it, the old technique addresses, Back, and the done marks. vitest's BASE_URL
// is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import { classes, techniques } from './data/techniqueIndex.js';
import { rawRecipes } from './data/recipeIndex.js';
import { LESSONS_DONE_KEY } from './hooks/useLessonsDone.js';
import { LEARNING_DOCUMENT_TITLE, recipeDocumentTitle } from './utils/siteTitle.js';

const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };
const [knife] = classes;
const goBack = async () => { await act(async () => { window.history.back(); }); };
const mount = (url, state = null) => {
  window.history.replaceState(state, '', url);
  render(<App />);
};
const h1 = (name) => screen.queryByRole('heading', { level: 1, name });
const doneButton = () => screen.getByRole('button', { name: 'Mark as done' });
const lessonRow = (title) => screen.getByRole('link', { name: title }).closest('li');

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn();
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('the class page', () => {
  it('lists the five lessons in order, each a link with its line and minutes, none done', () => {
    mount('/learning-to-cook/');
    expect(h1('Learn to Cook')).toBeTruthy();
    expect(document.title).toBe(LEARNING_DOCUMENT_TITLE);
    const card = screen.getByRole('region', { name: knife.title });
    const rows = within(card).getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    rows.forEach((row, i) => {
      const lesson = techniques.find((t) => t.id === knife.lessons[i]);
      expect(within(row).getByRole('link', { name: lesson.title }).getAttribute('href')).toBe(`/learning-to-cook/${lesson.id}/`);
      expect(within(row).getByText(lesson.summary)).toBeTruthy();
      expect(row.textContent).toContain(`${lesson.minutes} min`);
      expect(within(row).queryByText('Done')).toBeNull();
    });
    expect(rows.map((r) => within(r).getByRole('link').textContent)).toEqual([
      'Hold the knife, hold the food', 'Cut an even dice', 'Dice an onion',
      'Roll-cutting carrots', 'Cutting chicken breasts into cutlets',
    ]);
    expect(screen.getByText('0 of 5 lessons done')).toBeTruthy();
  });
});

describe('a lesson page', () => {
  it('shows the whole lesson in reading order, with the steps as an ordered list', () => {
    mount('/learning-to-cook/knife-grip-and-claw/');
    const lesson = techniques[0];
    expect(h1(lesson.title)).toBeTruthy();
    expect(document.title).toBe(recipeDocumentTitle(lesson.title));
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'What you need', 'Steps', 'Common mistakes', 'Stay safe', 'Practice recipe', 'Sources',
    ]);
    const steps = screen.getByRole('heading', { name: 'Steps' }).nextElementSibling;
    expect(steps.tagName).toBe('OL');
    expect(steps.children).toHaveLength(lesson.steps.length);
    lesson.steps.forEach((s, i) => {
      expect(steps.children[i].textContent).toBe(`${s.step}${s.detail}${s.why ?? ''}`);
    });
    for (const d of lesson.diagrams) {
      expect(screen.getByRole('img', { name: d.alt }).getAttribute('src')).toBe(`/${d.src}`);
    }
    expect(screen.getByText(`Lesson 1 of 5`, { exact: false })).toBeTruthy();
  });

  it('previous and next follow the class order, with none past either end', () => {
    knife.lessons.forEach((id, i) => {
      mount(`/learning-to-cook/${id}/`);
      const nav = screen.getByRole('navigation', { name: 'Lessons' });
      const hrefs = within(nav).getAllByRole('link').map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual([knife.lessons[i - 1], knife.lessons[i + 1]].filter(Boolean).map((x) => `/learning-to-cook/${x}/`));
      cleanup();
    });
  });

  it('the practice recipe is its real card; it opens as a full page and Back returns to the lesson', async () => {
    mount('/learning-to-cook/carrot-roll-cut/', LIST_STATE);
    const link = screen.getByRole('link', { name: 'Honey Carrots' });
    expect(link.getAttribute('href')).toBe('/r/honey-carrots/');
    fireEvent.click(link);
    expect(window.location.pathname).toBe('/r/honey-carrots/');
    expect(h1('Honey Carrots')).toBeTruthy();
    await goBack();
    await waitFor(() => expect(h1('Roll-cutting carrots')).toBeTruthy());
    expect(window.location.pathname).toBe('/learning-to-cook/carrot-roll-cut/');
  });
});

describe('Back', () => {
  it('steps back through lesson, lesson, class page and list', async () => {
    mount('/', LIST_STATE);
    fireEvent.click(screen.getByRole('link', { name: 'Learn to Cook' }));
    fireEvent.click(screen.getByRole('link', { name: 'Cut an even dice' }));
    expect(window.location.pathname).toBe('/learning-to-cook/even-dice/');
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Lessons' })).getByRole('link', { name: /Dice an onion/ }));
    expect(h1('Dice an onion')).toBeTruthy();

    await goBack();
    await waitFor(() => expect(h1('Cut an even dice')).toBeTruthy());
    await goBack();
    await waitFor(() => expect(h1('Learn to Cook')).toBeTruthy());
    expect(window.location.pathname).toBe('/learning-to-cook/');
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(screen.getByRole('searchbox')).toBeTruthy();
  });

  it('after a direct load of a lesson lands on the recipe list, not off the site', async () => {
    mount('/learning-to-cook/even-dice/');
    expect(window.history.state).toEqual(LIST_STATE);
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(screen.getByRole('searchbox')).toBeTruthy();
  });

  it('the link above a lesson and the site menu both go to the class page, and it is not marked current on a lesson', () => {
    mount('/learning-to-cook/even-dice/', LIST_STATE);
    fireEvent.click(screen.getByRole('link', { name: 'Learn to Cook' }));
    expect(window.location.pathname).toBe('/learning-to-cook/');
    cleanup();
    mount('/learning-to-cook/even-dice/', LIST_STATE);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const item = within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Learn to Cook' });
    expect(item.getAttribute('aria-current')).toBeNull();
    fireEvent.click(item);
    expect(window.location.pathname).toBe('/learning-to-cook/');
    expect(h1('Learn to Cook')).toBeTruthy();
  });
});

describe('old and wrong addresses', () => {
  it.each([
    ['carrot-roll-cut', 'Roll-cutting carrots'],
    ['chicken-breast-cutlets', 'Cutting chicken breasts into cutlets'],
  ])('the old /learning-to-cook/#%s lands on its lesson, with the list behind it', async (id, title) => {
    mount(`/learning-to-cook/#${id}`);
    expect(h1(title)).toBeTruthy();
    expect(window.location.pathname).toBe(`/learning-to-cook/${id}/`);
    expect(window.location.hash).toBe('');
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
  });

  it('an old address reached by Back or a typed # settles on the lesson too', async () => {
    mount('/learning-to-cook/', LIST_STATE);
    await act(async () => { window.location.hash = '#carrot-roll-cut'; });
    await waitFor(() => expect(h1('Roll-cutting carrots')).toBeTruthy());
    expect(window.location.pathname).toBe('/learning-to-cook/carrot-roll-cut/');
  });

  it.each(['/learning-to-cook/no-such-lesson/', '/learning-to-cook/#no-such-lesson'])('%s shows the class page', (url) => {
    mount(url);
    expect(h1('Learn to Cook')).toBeTruthy();
    expect(window.location.pathname).toBe('/learning-to-cook/');
  });
});

describe('done marks', () => {
  it('are toggled on the lesson, shown on the class page and kept for the next visit', () => {
    mount('/learning-to-cook/even-dice/', LIST_STATE);
    expect(doneButton().getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(doneButton());
    expect(doneButton().getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(localStorage.getItem(LESSONS_DONE_KEY))).toEqual(['even-dice']);

    cleanup();
    mount('/learning-to-cook/', LIST_STATE);
    expect(screen.getByText('1 of 5 lessons done')).toBeTruthy();
    expect(within(lessonRow('Cut an even dice')).getByText('Done')).toBeTruthy();
    expect(within(lessonRow('Dice an onion')).queryByText('Done')).toBeNull();

    fireEvent.click(screen.getByRole('link', { name: 'Cut an even dice' }));
    fireEvent.click(doneButton());
    expect(doneButton().getAttribute('aria-pressed')).toBe('false');
    expect(JSON.parse(localStorage.getItem(LESSONS_DONE_KEY))).toEqual([]);
  });

  it('hold for the visit when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    mount('/learning-to-cook/even-dice/', LIST_STATE);
    fireEvent.click(doneButton());
    expect(doneButton().getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('link', { name: 'Learn to Cook' }));
    expect(screen.getByText('1 of 5 lessons done')).toBeTruthy();
  });

  it.each(['not json', '{"a":1}', 'null'])('ignore a damaged stored value (%s)', (value) => {
    localStorage.setItem(LESSONS_DONE_KEY, value);
    mount('/learning-to-cook/', LIST_STATE);
    expect(screen.getByText('0 of 5 lessons done')).toBeTruthy();
  });
});

describe('search', () => {
  it('does not find lessons', () => {
    // The one lesson title no recipe shares a word run with.
    const title = 'Hold the knife, hold the food';
    expect(rawRecipes.some((r) => JSON.stringify(r).includes(title))).toBe(false);
    mount(`/?q=${encodeURIComponent(title)}`);
    expect(screen.queryByRole('link', { name: title })).toBeNull();
    expect(document.querySelector('a[href^="/learning-to-cook/knife"]')).toBeNull();
  });
});

describe('from a lesson into a meal', () => {
  it('lesson 5, its practice recipe, the meal it is in, and Back retraces all of it', async () => {
    const heading = async (name) => waitFor(() => expect(h1(name)).toBeTruthy());
    mount('/learning-to-cook/', LIST_STATE);
    fireEvent.click(screen.getByRole('link', { name: 'Cutting chicken breasts into cutlets' }));
    window.scrollTo.mockClear();
    fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Sheet-Pan Chicken Shawarma (Breast)' }));
    await heading('Sheet-Pan Chicken Shawarma (Breast)');
    // The card is near the bottom of the lesson; the recipe opens at its top.
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
    fireEvent.click(screen.getByRole('link', { name: 'Make it a meal: Shawarma wrap night' }));
    await heading('Shawarma wrap night');
    expect(window.location.pathname).toBe('/meals/shawarma-wrap-night/');
    await goBack();
    await heading('Sheet-Pan Chicken Shawarma (Breast)');
    await goBack();
    await heading('Cutting chicken breasts into cutlets');
    await goBack();
    await heading('Learn to Cook');
    expect(window.location.pathname).toBe('/learning-to-cook/');
  });

  it('a recipe opened at a meal\'s amount keeps it through a lesson and Back', async () => {
    mount('/r/honey-carrots/', { ...LIST_STATE, page: true, scale: 3 });
    const amount = () => screen.getByText(/^12 servings/).textContent;
    const before = amount();
    act(() => { window.history.pushState(LIST_STATE, '', '/learning-to-cook/carrot-roll-cut/'); window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(h1('Roll-cutting carrots')).toBeTruthy();
    await goBack();
    await waitFor(() => expect(amount()).toBe(before));
  });
});

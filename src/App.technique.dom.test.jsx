// @vitest-environment jsdom
// The technique popup inside the whole app, with App's own history handling
// listening: on the recipe PAGE and over the list (the card). Back must close
// the popup and leave the reader on the recipe; the popup's links must reach
// the lesson and Learn to Cook with Back returning to the recipe, popup closed.
// The pages themselves are App.lessons.dom.test.jsx. vitest's BASE_URL is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';

const trigger = () => screen.getByRole('button', { name: 'How to: Roll-cutting carrots' });
const popup = () => screen.queryByRole('dialog', { name: 'Roll-cutting carrots' });
const goBack = async () => { await act(async () => { window.history.back(); }); };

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

describe.each([
  ['the recipe page', true, 1],
  ['the recipe card over the list', false, 2],
])('technique popup on %s', (_label, page, level) => {
  const mount = () => {
    window.history.replaceState({ overlays: [], page, tab: 'recipes' }, '', '/r/honey-carrots/');
    render(<App />);
  };
  const recipeHeading = () => screen.getByRole('heading', { level, name: 'Honey Carrots' });

  it('Back closes the popup, leaving the recipe open at the same address', async () => {
    mount();
    fireEvent.click(trigger());
    expect(popup()).toBeTruthy();
    await goBack();
    await waitFor(() => expect(popup()).toBeNull());
    expect(window.location.pathname).toBe('/r/honey-carrots/');
    expect(recipeHeading()).toBeTruthy();
    expect(window.history.state).toMatchObject({ page });
    expect(window.history.state.technique).toBeUndefined();
  });

  it('Escape closes the popup first and the recipe still stands', async () => {
    mount();
    fireEvent.click(trigger());
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(popup()).toBeNull());
    expect(window.location.pathname).toBe('/r/honey-carrots/');
    expect(recipeHeading()).toBeTruthy();
  });

  it.each([
    ['Open the full lesson', '/learning-to-cook/carrot-roll-cut/', 'Roll-cutting carrots'],
    ['All lessons in Learn to Cook', '/learning-to-cook/', 'Learn to Cook'],
  ])('"%s" goes there; Back returns to the recipe, popup closed', async (name, path, title) => {
    mount();
    fireEvent.click(trigger());
    fireEvent.click(within(popup()).getByRole('link', { name }));
    expect(window.location.pathname).toBe(path);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
    expect(popup()).toBeNull();

    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/r/honey-carrots/'));
    await waitFor(() => expect(recipeHeading()).toBeTruthy());
    expect(popup()).toBeNull();
    expect(window.history.state.technique).toBeUndefined();
  });
});

describe('Learn to Cook footer link', () => {
  it('sits under the Recipes list and opens the page on a new entry; Back returns to the list', async () => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', '/');
    render(<App />);
    const link = screen.getByRole('link', { name: 'Learn to Cook' });
    expect(link.getAttribute('href')).toBe('/learning-to-cook/');
    fireEvent.click(link);
    expect(window.location.pathname).toBe('/learning-to-cook/');
    expect(screen.getByRole('heading', { level: 1, name: 'Learn to Cook' })).toBeTruthy();
    await goBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(screen.getByRole('link', { name: 'Learn to Cook' })).toBeTruthy();
  });
});

describe('Sheet-Pan Chicken Shawarma (Breast)', () => {
  it('has the (i) on step 1, opening the cutlets popup', () => {
    window.history.replaceState({ overlays: [], page: true, tab: 'recipes' }, '', '/r/sheet-pan-chicken-shawarma-breasts/');
    render(<App />);
    const buttons = screen.getAllByRole('button', { name: /^How to: / });
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['How to: Cutting chicken breasts into cutlets']);
    expect(buttons[0].closest('li').getAttribute('data-n')).toBe('1');
    fireEvent.click(buttons[0]);
    expect(screen.getByRole('dialog', { name: 'Cutting chicken breasts into cutlets' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Cutting chicken breasts into cutlets: lay each breast/ })).toBeTruthy();
  });
});

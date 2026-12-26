// @vitest-environment jsdom
// About against real (jsdom) history. About left the masthead for the site
// menu, so these run through the menu's About item: off About it opens the
// page on one new history entry; on About it is marked current and choosing it
// only closes the menu by stepping Back, never by pushing another entry.
// vitest's BASE_URL is '/', so About lives at /about/.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App.jsx';

const masthead = () => screen.getByRole('button', { name: 'Menu' }).closest('header');
const openMenu = () => {
  fireEvent.click(within(masthead()).getByRole('button', { name: 'Menu' }));
  return screen.getByRole('dialog', { name: 'Menu' });
};
const aboutItem = () => within(openMenu()).getByRole('link', { name: 'About' });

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

describe('site menu About item', () => {
  it('the masthead itself carries no About link any more', () => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', '/');
    render(<App />);
    expect(within(masthead()).queryByRole('link', { name: /about/i })).toBeNull();
  });

  it('off About: opens /about/ on a new history entry', () => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', '/');
    render(<App />);
    const before = window.history.length;
    const push = vi.spyOn(window.history, 'pushState');
    const item = aboutItem();
    expect(item.getAttribute('href')).toBe('/about/');
    expect(item.getAttribute('aria-current')).toBeNull();

    fireEvent.click(item);
    expect(window.location.pathname).toBe('/about/');
    // One entry in all: the menu's own entry became About's.
    expect(window.history.length).toBe(before + 1);
    expect(push).toHaveBeenCalledTimes(1);
    expect(window.history.state.overlays).toEqual([]);
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: "About Baker's Recipe List" })).toBeTruthy();
  });

  it('on About: marks itself current and only closes the menu by stepping Back, pushing nothing', () => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', '/about/');
    render(<App />);
    const item = aboutItem();
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const push = vi.spyOn(window.history, 'pushState');
    const replace = vi.spyOn(window.history, 'replaceState');
    const before = window.history.length;
    expect(item.getAttribute('aria-current')).toBe('page');
    expect(item.getAttribute('href')).toBe('/about/');

    fireEvent.click(item);
    expect(back).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(window.history.length).toBe(before);
    expect(window.location.pathname).toBe('/about/');
  });

  it('a modified click is left to the browser (a new tab)', () => {
    window.history.replaceState({ overlays: [], page: false, tab: 'recipes' }, '', '/about/');
    render(<App />);
    const item = aboutItem();
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    item.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    expect(back).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/about/');
  });
});

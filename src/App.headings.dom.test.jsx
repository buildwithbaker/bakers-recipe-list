// @vitest-environment jsdom
// An old #sec-<SECTION> link opens the list on the heading that section now
// shows under, with that heading's chip pressed.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import App from './App.jsx';

const pressed = (hash) => {
  window.history.replaceState(null, '', `/${hash}`);
  render(<App />);
  const row = screen.getByRole('group', { name: 'Categories and filters' });
  return within(row).getAllByRole('button', { pressed: true }).map((b) => b.dataset.cat);
};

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

describe('old #sec- links', () => {
  it.each([
    ['#sec-MIDDLE-EASTERN', 'mains'], ['#sec-SLOW-COOKER', 'mains'], ['#sec-GREEK', 'mains'],
    ['#sec-SOUPS', 'soups'], ['#sec-BREAD', 'breads'], ['#sec-MARINADES', 'seasonings'],
  ])('%s opens %s', (hash, id) => {
    expect(pressed(hash)).toEqual([id]);
  });

  it.each(['#sec-CHEFS-DRAFTS', '#sec-TO-TRY-ASIAN', '#sec-%', ''])('%s opens the whole list', (hash) => {
    expect(pressed(hash)).toEqual(['']);
  });
});

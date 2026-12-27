// @vitest-environment jsdom
// Printing prints the shopping list, or the open recipe, and nothing else: no
// page behind it and no blank sheets. A page that is only made invisible still
// takes up its height on paper (blank pages before the list), and an open
// recipe has its own print rule that shows it. jsdom has no print mode, so the
// @media print rules of globals.css are applied as ordinary rules. Page counts
// need a browser.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App.jsx';

const GLOBALS = readFileSync('src/styles/globals.css', 'utf8');

/** What is inside the file's one `@media print { ... }`. */
function printRules(css) {
  const start = css.indexOf('{', css.indexOf('@media print')) + 1;
  let depth = 1;
  let end = start;
  for (; depth > 0; end++) {
    if (css[end] === '{') depth++;
    if (css[end] === '}') depth--;
  }
  return css.slice(start, end - 1);
}

const LIST_STATE = { overlays: [], page: false, tab: 'recipes' };
const hidden = (el) => {
  for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).display === 'none') return true;
  return false;
};
const openList = () => fireEvent.click(screen.getAllByRole('button', { name: /^Shopping/ })[0]);
let style;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('brl_shopping_list', JSON.stringify([{ id: '1', text: '3 test onions', recipe: 'meatloaf', checked: false }]));
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  style = document.createElement('style');
  style.textContent = printRules(GLOBALS);
});
afterEach(() => {
  cleanup();
  style.remove();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function visit(url, state = LIST_STATE) {
  window.history.replaceState(state, '', url);
  render(<App />);
}

describe('printing the shopping list', () => {
  it.each([
    ['the recipe list', '/', LIST_STATE],
    ['a meal page', '/meals/persian-chicken-plate/', LIST_STATE],
    ['a recipe page', '/r/meatloaf/', { ...LIST_STATE, page: true }],
    ['a recipe card', '/r/meatloaf/', LIST_STATE],
  ])('over %s: the list alone', (_, url, state) => {
    visit(url, state);
    openList();
    document.head.append(style);
    const list = document.querySelector('[data-print-list]');
    expect(hidden(list)).toBe(false);
    expect(hidden(screen.getByText('3 test onions'))).toBe(false);

    const beside = [...list.parentElement.children].filter((el) => el !== list);
    expect(beside.length).toBeGreaterThan(1);
    expect(beside.filter((el) => !hidden(el)).map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
    // Nothing is left between the list and the page itself either.
    for (let e = list.parentElement; e !== document.body; e = e.parentElement) {
      const others = [...e.parentElement.children].filter((el) => el !== e && !['SCRIPT', 'STYLE'].includes(el.tagName));
      expect(others.filter((el) => !hidden(el))).toEqual([]);
    }
  });

  it('with the list closed, a recipe card prints alone, in the normal flow of the page', () => {
    visit('/r/meatloaf/');
    document.head.append(style);
    const card = document.querySelector('[role="dialog"][data-print-modal]');
    expect(hidden(card)).toBe(false);
    expect(getComputedStyle(card).visibility).toBe('visible');
    // Anything fixed, or scrolling by itself, prints one page over and over.
    const backdrop = card.parentElement;
    Object.assign(backdrop.style, { position: 'fixed', overflow: 'auto' });   // its on-screen look, from RecipeModal.module.css
    expect(getComputedStyle(backdrop).position).toBe('static');
    expect(getComputedStyle(backdrop).overflow).toBe('visible');
    const behind = [...backdrop.parentElement.children].filter((el) => el !== backdrop);
    expect(behind.length).toBeGreaterThan(1);
    expect(behind.filter((el) => !hidden(el)).map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
  });

  it('with the list closed, a recipe page still prints', () => {
    visit('/r/meatloaf/', { ...LIST_STATE, page: true });
    document.head.append(style);
    const recipe = document.querySelector('[data-print-modal]');
    expect(hidden(recipe)).toBe(false);
    expect(getComputedStyle(recipe).visibility).toBe('visible');
  });

  it('a recipe page is not stretched to a full sheet, so a short one has no blank sheet after it', () => {
    visit('/r/meatloaf/', { ...LIST_STATE, page: true });
    // The on-screen height, from the base styles in globals.css.
    const screenStyle = document.createElement('style');
    screenStyle.textContent = 'body { min-height: 100vh; }';
    document.head.append(screenStyle);
    expect(parseFloat(getComputedStyle(document.body).minHeight)).toBeGreaterThan(0);
    document.head.append(style);
    expect(getComputedStyle(document.body).minHeight).toMatch(/^0(px)?$/);
    screenStyle.remove();
  });

  it('a recipe page leaves no room under the recipe, which could spill onto a blank sheet', () => {
    visit('/r/meatloaf/', { ...LIST_STATE, page: true });
    const frame = document.querySelector('[data-print-modal]').parentElement;
    // The on-screen room, from RecipePage.module.css.
    const screenStyle = document.createElement('style');
    screenStyle.textContent = '.page-frame { padding-bottom: 64px; }';
    frame.classList.add('page-frame');
    document.head.append(screenStyle);
    expect(getComputedStyle(frame).paddingBottom).toBe('64px');
    document.head.append(style);
    expect(getComputedStyle(frame).paddingBottom).toMatch(/^0(px)?$/);
    screenStyle.remove();
  });
});

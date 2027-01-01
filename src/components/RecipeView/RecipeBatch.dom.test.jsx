// @vitest-environment jsdom
// A recipe sized to one pan (`batch`): the control counts whole batches, the
// list scales, the steps do not, and the page says to make it again.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { displayRecipes } from '../../data/recipeIndex.js';
import { batchLine, batchNote, panLabel } from '../../utils/batch.js';
import { SCALED_STEPS_NOTE } from '../../utils/stepAmounts.js';
import RecipeView from './RecipeView.jsx';

const plain = { ...displayRecipes.find((r) => r.id === 'chicken-tetrazzini'), batch: undefined };
const recipe = { ...plain, batch: 'one 9x13' };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const button = (name) => screen.getByRole('button', { name });
const more = () => fireEvent.click(button('More batches'));
const line = () => button('More batches').parentElement.querySelector('span').textContent;
const ingredients = () => screen.getByRole('region', { name: /ingredients/i });
const method = () => screen.getByRole('region', { name: /method/i });
const stepText = () => within(method()).getAllByRole('listitem').map((li) => li.textContent).join('\n');

describe('batch wording', () => {
  it('names the pans', () => {
    expect([1, 2, 3, 4].map((n) => panLabel('one 9x13', n))).toEqual(['one 9x13', 'two 9x13s', 'three 9x13s', 'four 9x13s']);
    expect(panLabel('a sheet pan', 2)).toBe('a sheet pan ×2');
    expect(panLabel('one 9x5 loaf', 2)).toBe('two 9x5 loaves');
    expect(batchLine('one 9x13', 2, { servings: 8, unit: 'serving', about: true })).toBe('2 batches (two 9x13s) · about 16 servings');
    expect(batchLine('one 9x13', 1, null)).toBe('1 batch (one 9x13)');
  });

  it.each([[2, 'twice'], [3, 'three times'], [4, 'four times']])('says at %i to make it %s', (count, times) => {
    expect(batchNote('one 9x13', count))
      .toBe(`Sized for one 9x13. The list above is for ${count} batches; the steps are for one batch. Make it ${times}.`);
  });
});

describe('RecipeView with a batch recipe', () => {
  it('counts whole batches, 1 to 4', () => {
    render(<RecipeView recipe={recipe} headingLevel={1} />);
    expect(line()).toBe('1 batch (one 9x13) · 6 servings');
    expect(button('Fewer batches').disabled).toBe(true);
    more();
    expect(line()).toBe('2 batches (two 9x13s) · 12 servings');
    more();
    more();
    expect(line()).toBe('4 batches (four 9x13s) · 24 servings');
    expect(button('More batches').disabled).toBe(true);
  });

  it('scales the list by the batch count and says so above the method', () => {
    render(<RecipeView recipe={recipe} headingLevel={1} />);
    expect(within(ingredients()).getByText('1 cup heavy cream')).toBeTruthy();
    expect(screen.queryByText(/Sized for/)).toBeNull();
    more();
    expect(within(ingredients()).getByText('2 cups heavy cream')).toBeTruthy();
    expect(screen.getByText(batchNote('one 9x13', 2))).toBeTruthy();
    expect(screen.queryByText(SCALED_STEPS_NOTE)).toBeNull();
  });

  it('never scales the steps, with amounts in steps on or off', () => {
    render(<RecipeView recipe={recipe} headingLevel={1} />);
    const on = stepText();
    more();
    expect(stepText()).toBe(on);
    fireEvent.click(within(method()).getByRole('button', { name: 'Display' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Amounts in steps' }));
    const off = stepText();
    expect(off).not.toBe(on);
    fireEvent.click(button('Fewer batches'));
    expect(stepText()).toBe(off);
  });

  it('leaves a recipe without batch scaling servings and steps', () => {
    render(<RecipeView recipe={plain} headingLevel={1} />);
    const before = stepText();
    for (let i = 0; i < 6; i++) fireEvent.click(button('More servings'));
    expect(button('More servings').parentElement.querySelector('span').textContent).toBe('12 servings (×2)');
    expect(stepText()).not.toBe(before);
    expect(screen.getByText(SCALED_STEPS_NOTE)).toBeTruthy();
    expect(screen.queryByText(/Sized for/)).toBeNull();
  });
});

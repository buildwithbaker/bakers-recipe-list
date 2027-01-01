// The shopping list's rules on plain arrays: what a recipe puts on it, what
// adding again keeps, and what Undo brings back.
import { describe, it, expect } from 'vitest';
import recipes from '../data/recipes.json';
import nutrition from '../data/nutrition/lines.json';
import { addLines, isWaterLine, removeLines, restoreLines, shoppingTexts } from './shoppingLines.js';

const line = (id, text, recipe = 'soup', extra = {}) => ({ id, text, recipe, checked: false, ...extra });
let n = 0;
const nextId = () => `n${++n}`;
const add = (items, recipe, texts, meal) => addLines(items, recipe, texts, meal, nextId);
const view = (items) => items.map((i) => [i.text, i.checked]);

describe('adding again', () => {
  it('keeps the check mark on a line whose text is the same, and only there', () => {
    const before = [line('1', '1 onion', 'soup', { checked: true }), line('2', '2 cups broth', 'soup', { checked: true }), line('3', '1 leek')];
    expect(view(add(before, 'soup', ['1 onion', '4 cups broth', '1 leek']))).toEqual([['1 onion', true], ['4 cups broth', false], ['1 leek', false]]);
  });

  it('matches equal lines one for one, so one check does not become two', () => {
    const before = [line('1', '1 tsp table salt', 'soup', { checked: true }), line('2', '1 tsp table salt')];
    expect(view(add(before, 'soup', ['1 tsp table salt', '1 tsp table salt', '1 tsp table salt'])).filter(([, c]) => c)).toHaveLength(1);
  });

  it('does not take a check mark from another recipe or another meal', () => {
    const before = [line('1', '1 onion', 'stew', { checked: true }), line('2', '1 onion', 'soup', { meal: 'm1', checked: true })];
    const after = add(before, 'soup', ['1 onion'], 'm2');
    expect(after.slice(0, 2)).toEqual(before);
    expect(after[2]).toMatchObject({ text: '1 onion', recipe: 'soup', meal: 'm2', checked: false });
  });

  it('gives every line its own id', () => {
    const after = add([line('1', '1 onion')], 'soup', ['1 onion', '1 onion', '1 leek']);
    expect(new Set(after.map((i) => i.id)).size).toBe(3);
  });
});

describe('Undo', () => {
  const list = [line('a', 'one'), line('b', 'two', 'soup', { checked: true }), line('c', 'three'), line('d', 'four', 'soup', { checked: true })];

  it('puts removed lines back where they were, check marks and all', () => {
    const left = removeLines(list, ['b', 'd']);
    expect(left.map((i) => i.id)).toEqual(['a', 'c']);
    expect(restoreLines(left, list, ['b', 'd'])).toEqual(list);
    expect(restoreLines(removeLines(list, list.map((i) => i.id)), list, list.map((i) => i.id))).toEqual(list);
  });

  it('keeps what was done to the list in between', () => {
    const left = removeLines(list, ['b', 'd']).filter((i) => i.id !== 'c').map((i) => ({ ...i, checked: true }));
    const after = restoreLines([...left, line('e', 'new')], list, ['b', 'd']);
    expect(after.map((i) => [i.id, i.checked])).toEqual([['a', true], ['b', true], ['d', true], ['e', false]]);
  });
});

describe('water is never a shopping line', () => {
  it.each([
    '1 cup water', '1 cup water, warm (about 110°F)', '8 cups water (for blanching)', '1 Tbsp hot water', '4 to 5 qt cold water',
    '4 to 6 Tbsp ice water', '¼ cup reserved noodle water', '3 quarts water', '1 to 2 Tbsp water, only if needed', '4 cups water, divided',
  ])('%s', (text) => expect(isWaterLine(text)).toBe(true));

  it.each([
    '1 Tbsp table salt, for the cooking water', '2 tsp oil, for the blanching water', '¼ cup water or chicken broth',
    '1⅓ cups low-sodium chicken broth (or water)', '1 can (8 oz) water chestnuts', '1 cup watermelon, diced', '1 cup coconut water',
  ])('but %s is', (text) => expect(isWaterLine(text)).toBe(false));

  // The other way round does not hold, on purpose: the nutrition data also calls
  // cooking-water salt and quinoa's "chicken broth (or water)" water.
  it('is never called on a line the nutrition data counts as another food', () => {
    const wrong = [];
    for (const [id, { lines }] of Object.entries(nutrition.recipes)) {
      for (const [text, { food }] of Object.entries(lines ?? {})) {
        if (food && food !== 'water' && isWaterLine(text)) wrong.push(`${id}: ${text}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('is left out of what a recipe adds, and so are headings', () => {
    const r = recipes.find((x) => x.id === 'coconut-rice');
    const texts = shoppingTexts(r.ingredients, 1);
    expect(r.ingredients.some((i) => /water/.test(i.text))).toBe(true);
    expect(texts.some((t) => /water/.test(t))).toBe(false);
    expect(shoppingTexts([{ type: 'header', text: 'Sauce' }, { type: 'item', text: '1 cup milk' }], 2)).toEqual(['2 cups milk']);
  });
});

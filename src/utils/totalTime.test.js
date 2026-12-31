import { describe, it, expect } from 'vitest';
import { quickestFirst, totalMinutes } from './totalTime.js';

const r = (id, prepTime, cookTime, extra = {}) => ({ id, section: 'AMERICAN', prepTime, cookTime, ...extra });
const ids = (rows) => rows.map((x) => x.id);

describe('totalMinutes', () => {
  it('adds prep, cooking and the wait', () => {
    expect(totalMinutes(r('a', 'PT20M', 'PT1H'))).toBe(80);
    expect(totalMinutes(r('a', 'PT10M', 'PT20M', { waitTime: 'PT8H' }))).toBe(510);
  });

  it('is null without both times, even with a wait', () => {
    expect(totalMinutes(r('a', 'PT20M', undefined))).toBeNull();
    expect(totalMinutes(r('a', undefined, undefined, { waitTime: 'PT8H' }))).toBeNull();
  });
});

describe('quickestFirst', () => {
  it('puts the shortest total first, so an overnight marinade is not quick', () => {
    const rows = [r('stew', 'PT20M', 'PT2H'), r('kebab', 'PT10M', 'PT10M', { waitTime: 'PT8H' }), r('eggs', 'PT5M', 'PT5M')];
    expect(ids(quickestFirst(rows))).toEqual(['eggs', 'stew', 'kebab']);
    expect(ids(rows)).toEqual(['stew', 'kebab', 'eggs']); // the rows given are left alone
  });

  it('puts recipes with no time last, and drafts after those', () => {
    const draft = (id, ...t) => r(id, ...t, { section: 'CHEFS DRAFTS' });
    const rows = [draft('d-slow', 'PT1H', 'PT1H'), draft('d-quick', 'PT1M', 'PT1M'), r('untimed'), r('timed', 'PT5M', 'PT9H')];
    expect(ids(quickestFirst(rows))).toEqual(['timed', 'untimed', 'd-quick', 'd-slow']);
  });

  it('keeps ties in the order given, and sorts rows that wrap a recipe', () => {
    const hits = ['b', 'a', 'c'].map((id) => ({ recipe: r(id, 'PT5M', 'PT5M') }));
    expect(quickestFirst(hits, (h) => h.recipe).map((h) => h.recipe.id)).toEqual(['b', 'a', 'c']);
  });
});

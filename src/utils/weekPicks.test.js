// The dinners ticked for this week and how many each is for: which meals can be
// ticked, what is kept on the device, and what a damaged or old copy does.
import { beforeEach, describe, it, expect, vi, afterEach } from 'vitest';
import mealSets from '../data/mealSets.json';
import { NOT_WEEKLY, isWeekly, readWeek, rememberPeople, rememberedPeople, writeWeek } from './weekPicks.js';

const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
};
const KEY = 'brl_week_picks';
beforeEach(() => {
  vi.stubGlobal('localStorage', memory());
  vi.stubGlobal('sessionStorage', memory());
});
afterEach(() => vi.unstubAllGlobals());

describe('which meals can be ticked', () => {
  it('is every meal but the ones named, and each one named is a real meal', () => {
    for (const id of NOT_WEEKLY) expect(mealSets.map((m) => m.id)).toContain(id);
    expect(NOT_WEEKLY).toEqual(['thanksgiving-dinner', 'game-day-snacks']);
    expect(mealSets.filter((m) => isWeekly(m.id)).length).toBe(mealSets.length - NOT_WEEKLY.length);
    expect(isWeekly('no-such-meal')).toBe(false);
    expect(isWeekly(undefined)).toBe(false);
  });
});

describe('what is kept', () => {
  it('comes back as it was saved', () => {
    writeWeek({ 'meatloaf-supper': 8, 'char-siu-night': 4 });
    expect(readWeek()).toEqual({ 'meatloaf-supper': 8, 'char-siu-night': 4 });
  });

  it('skips meals that are gone or cannot be ticked, and numbers that are not a count', () => {
    localStorage.setItem(KEY, JSON.stringify({
      'gone-meal': 4, 'thanksgiving-dinner': 16, 'meatloaf-supper': 6, 'char-siu-night': 0,
      'persian-chicken-plate': 2.5, 'shawarma-wrap-night': '4', constructor: 3,
    }));
    expect(readWeek()).toEqual({ 'meatloaf-supper': 6 });
  });

  it.each(['', '{', 'null', '7', '"x"', '["meatloaf-supper"]'])('reads a damaged copy (%j) as nothing ticked', (raw) => {
    localStorage.setItem(KEY, raw);
    expect(readWeek()).toEqual({});
  });

  it('never throws when the browser refuses storage', () => {
    const refuse = () => { throw new Error('refused'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    vi.stubGlobal('sessionStorage', { getItem: refuse, setItem: refuse });
    expect(readWeek()).toEqual({});
    expect(() => writeWeek({ 'meatloaf-supper': 8 })).not.toThrow();
    expect(rememberedPeople('meatloaf-supper')).toBeNull();
    expect(() => rememberPeople('meatloaf-supper', 8)).not.toThrow();
  });
});

describe('one number for the Meals page and the meal page', () => {
  it('a ticked dinner keeps its number for the next visit; an unticked one for this session only', () => {
    writeWeek({ 'meatloaf-supper': 8 });
    rememberPeople('meatloaf-supper', 12);
    rememberPeople('char-siu-night', 6);
    expect(readWeek()).toEqual({ 'meatloaf-supper': 12 });
    expect(rememberedPeople('char-siu-night')).toBe(6);
    vi.stubGlobal('sessionStorage', memory());   // a new visit
    expect(rememberedPeople('meatloaf-supper')).toBe(12);
    expect(rememberedPeople('char-siu-night')).toBeNull();
  });
});

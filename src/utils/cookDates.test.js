import { describe, it, expect } from 'vitest';
import { addCook, cookCount, formatCookDate, lastCooked, newestMadeFirst } from './cookDates.js';

// Local times, so the day is the reader's own whatever zone the suite runs in.
const at = (month, day, hour = 12) => new Date(2026, month - 1, day, hour);
const iso = (...a) => at(...a).toISOString();

describe('cook dates', () => {
  it('adds a day once: a second cook on the same day changes nothing', () => {
    const once = addCook([], at(12, 28, 9));
    expect(once).toEqual([iso(12, 28, 9)]);
    expect(addCook(once, at(12, 28, 23))).toBe(once);
    expect(addCook(once, at(12, 29, 0))).toHaveLength(2);
  });

  it('counts days, so a day already saved twice reads as one', () => {
    expect(cookCount([iso(12, 28, 9), iso(12, 28, 10), iso(11, 2)])).toBe(2);
    expect(cookCount(undefined)).toBe(0);
    expect(cookCount(['junk'])).toBe(0);
  });

  it('finds the newest date wherever it sits', () => {
    expect(lastCooked([iso(12, 28), iso(3, 1)])).toBe(at(12, 28).getTime());
    expect(lastCooked([])).toBeNull();
    expect(formatCookDate(at(12, 28))).toMatch(/28/);
  });

  it('orders rows newest first, undated ones last', () => {
    const rows = ['none', 'old', 'also-none', 'new'].map((id) => ({ id }));
    const log = { old: { dates: [iso(3, 1)] }, new: { dates: [iso(12, 28)] }, none: { dates: [], notes: 'x' } };
    expect(newestMadeFirst(rows, log).map((r) => r.id)).toEqual(['new', 'old', 'none', 'also-none']);
  });
});

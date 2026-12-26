import { describe, it, expect } from 'vitest';
import { COLLAGE_COLS, COLLAGE_MAX, COLLAGE_ROWS, collageCells } from './mealCollage.js';

describe('collageCells', () => {
  it('covers the whole grid once, for every number of photos', () => {
    for (let n = 1; n <= COLLAGE_MAX; n++) {
      const cells = collageCells(n);
      expect(cells, String(n)).toHaveLength(n);
      const hit = new Map();
      for (const c of cells) {
        for (let x = c.x; x < c.x + c.w; x++) {
          for (let y = c.y; y < c.y + c.h; y++) hit.set(`${x},${y}`, (hit.get(`${x},${y}`) ?? 0) + 1);
        }
      }
      expect(hit.size, String(n)).toBe(COLLAGE_COLS * COLLAGE_ROWS);
      expect([...hit.values()].every((v) => v === 1), String(n)).toBe(true);
    }
  });

  it('is empty for none and stops at the most it can lay out', () => {
    expect(collageCells(0)).toEqual([]);
    expect(collageCells(12)).toHaveLength(COLLAGE_MAX);
  });
});

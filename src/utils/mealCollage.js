// The layout of a meal's photo collage, on a grid 12 wide and 2 high. One
// function for the page (MealCollage) and the link-preview image
// (scripts/prerender.mjs), so the two are the same picture.
export const COLLAGE_COLS = 12;
export const COLLAGE_ROWS = 2;
export const COLLAGE_MAX = 8;

const row = (n, y) => Array.from({ length: n }, (_, i) => ({ x: (i * COLLAGE_COLS) / n, y, w: COLLAGE_COLS / n, h: 1 }));

/** One cell per photo, filling the whole grid with no gap: { x, y, w, h }. */
export function collageCells(count) {
  const n = Math.min(count, COLLAGE_MAX);
  if (n <= 0) return [];
  if (n === 1) return [{ x: 0, y: 0, w: 12, h: 2 }];
  if (n === 2) return [{ x: 0, y: 0, w: 6, h: 2 }, { x: 6, y: 0, w: 6, h: 2 }];
  if (n === 3) return [{ x: 0, y: 0, w: 6, h: 2 }, { x: 6, y: 0, w: 6, h: 1 }, { x: 6, y: 1, w: 6, h: 1 }];
  if (n === 5) {
    return [{ x: 0, y: 0, w: 6, h: 2 }, ...[0, 1].flatMap((y) => [6, 9].map((x) => ({ x, y, w: 3, h: 1 })))];
  }
  const top = Math.floor(n / 2);
  return [...row(top, 0), ...row(n - top, 1)];
}

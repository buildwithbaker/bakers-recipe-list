// The amounts the servings control steps through, as multiples of the recipe.
//
// A quarter of the recipe up to four times it, in whole numbers a cook can ask
// for: a recipe for 6 goes 2, 3, 4 ... 24. Recipes counted in pieces by the
// dozen ("24 balls", "30 rolls") keep the plain multiples (half, double ...)
// that come out whole: nobody taps from 24 balls to 48 one at a time.
//
// A batch recipe does not use this: it goes by whole pans (utils/batch.js).
const LEAST = 0.25;
const MOST = 4;
const MULTIPLES = [LEAST, 0.5, 0.75, 1, 1.5, 2, 3, MOST];
const BY_THE_DOZEN = 12;

/**
 * @param servings estimateServings()'s result, or null when a recipe has no count
 * @returns {number[]} ascending scales; 1 (the recipe as written) is always one
 */
export function servingSteps(servings) {
  const count = servings?.servings;
  if (!Number.isInteger(count) || count < 1) return MULTIPLES;
  if (servings.unit !== 'serving' && count >= BY_THE_DOZEN) {
    return MULTIPLES.filter((m) => Number.isInteger(count * m));
  }
  const first = Math.ceil(count * LEAST);
  return Array.from({ length: count * MOST - first + 1 }, (_, i) => (first + i) / count);
}

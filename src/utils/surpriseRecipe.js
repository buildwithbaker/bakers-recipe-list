// The site menu's "Surprise me": one random recipe from the Cookbook.
//
// Only a recipe someone can cook: written (not a coming-soon placeholder) and
// in the Cookbook (not a Chef's Draft, which has not been cooked yet). ROWS is
// the Cookbook without drafts, so isWritten is the only filter left.
import { ROWS, isWritten } from '../data/catalog.js';

export const SURPRISE_POOL = ROWS.filter(isWritten);

/**
 * Picks one recipe from `pool`, never the one with id `exclude` (the recipe
 * already on screen) unless it is the only one. `random` is injectable so the
 * choice can be tested. Returns null for an empty pool.
 */
export function pickSurprise({ pool = SURPRISE_POOL, exclude = '', random = Math.random } = {}) {
  const others = pool.filter((r) => r.id !== exclude);
  const from = others.length ? others : pool;
  if (!from.length) return null;
  const i = Math.min(from.length - 1, Math.max(0, Math.floor(random() * from.length)));
  return from[i];
}

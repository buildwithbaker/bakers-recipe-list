// "Quickest first": rows ordered by how soon the dish could be on the table.
//
// The time is prep + cooking + any required wait (marinate, chill, rise), so a
// 30-minute dish that marinates overnight does not come up for tonight. The
// card shows the first two together and the wait on its own "Plan ahead" line.
// `waitTime` is the least of a range ("8-12 hr" counts as 8).
import { isDraft } from '../data/sections.js';
import { isoToMinutes, recipeTimes } from './isoDuration.js';

export const QUICKEST_LABEL = 'Quickest first';
export const QUICKEST_NOTE = 'Prep, cooking and any waiting, added up.';

/** Prep + cooking + wait in minutes, or null for a recipe with no times. */
export function totalMinutes(recipe) {
  const times = recipeTimes(recipe);
  return times ? times.ready + (isoToMinutes(recipe.waitTime) ?? 0) : null;
}

/**
 * A new array, quickest first. Rows with no time go last, and Chef's Drafts
 * after all of those. Ties keep the order they came in.
 * @param rows     anything holding a recipe
 * @param recipeOf row -> its recipe (search results wrap theirs)
 */
export function quickestFirst(rows, recipeOf = (row) => row) {
  const rank = (row) => {
    const recipe = recipeOf(row);
    return [isDraft(recipe) ? 1 : 0, totalMinutes(recipe) ?? Number.MAX_SAFE_INTEGER];
  };
  return rows
    .map((row) => ({ row, rank: rank(row) }))
    .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1])
    .map(({ row }) => row);
}

// Nutrition for one plate of a meal: one serving of each recipe, added up from
// the same per-serving numbers the recipe pages show (utils/nutrition.js), so
// the sum always agrees with them. A recipe that has no number of its own is
// left out and named, with the reason.
import { parseAuthoredYield } from './authoredYield.js';
import { computeMacros } from './nutrition.js';

const KEYS = ['calories', 'protein', 'fat', 'carbs', 'fiber'];

/**
 * @returns {{
 *   perServing: object | null,                        null when nothing could be counted
 *   counted: {id, name, unit, calories}[],            unit: "serving", "roll", ...
 *   leftOut: {id, name, reason}[],
 * }}
 */
export function mealPlate(recipes, foods, lines) {
  const total = { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };
  const counted = [];
  const leftOut = [];
  for (const recipe of recipes) {
    const y = parseAuthoredYield(recipe.recipeYield);
    const m = computeMacros(recipe, y?.count, foods, lines);
    if (m.status !== 'ok') {
      const reason = m.status === 'skipped' ? m.reason
        : m.status === 'incomplete' ? 'some of its ingredients have no nutrition data'
          : 'its recipe has no serving count';
      leftOut.push({ id: recipe.id, name: recipe.name, reason: reason.replace(/\.$/, '') });
      continue;
    }
    for (const k of KEYS) total[k] += m.perServing[k];
    counted.push({ id: recipe.id, name: recipe.name, unit: y.unit, calories: m.perServing.calories });
  }
  return { perServing: counted.length ? total : null, counted, leftOut };
}

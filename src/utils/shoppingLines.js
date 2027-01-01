// The shopping list's rules, on plain arrays: no storage and no React
// (hooks/useShoppingList.js has those).
//
// A line: { id, text, recipe (recipe id), meal? (meal id), checked }
import { AMOUNT_PATTERN, scaleIngredientText } from './scaleIngredient.js';

// "1 cup water", "8 cups water (for blanching)", "¼ cup reserved noodle water".
// Not "water or chicken broth" (a choice), "water chestnuts" or "coconut water".
const WATER = new RegExp(
  `^(?:${AMOUNT_PATTERN})?(?:\\s*(?:-|to)\\s*(?:${AMOUNT_PATTERN}))?\\s*`
  + '(?:(?:cups?|tbsp|tsp|qt|quarts?|pints?|gal|gallons?|oz|ml|l)\\s+)?'
  + '(?:(?:hot|warm|cold|cool|ice|iced|boiling|lukewarm|tap|reserved|noodle|pasta|potato|cooking)\\s+)*'
  + 'water(?=$|\\s*[,(])', 'i',
);

/** Whether an ingredient line is only water: it comes out of the tap, not the store. */
export const isWaterLine = (text) => WATER.test(text.trim());

/** What a recipe's ingredients put on the list: its items at this scale, without headings or water. */
export const shoppingTexts = (ingredients, scale) => ingredients
  .filter((ing) => ing.type === 'item' && !isWaterLine(ing.text))
  .map((ing) => scaleIngredientText(ing.text, scale));

const sameSource = (line, recipe, meal) => line.recipe === recipe && (line.meal ?? null) === meal;

/**
 * Puts a recipe's lines on the list. The same recipe from the same place
 * (a meal, or its own page) is replaced, never doubled, and a line whose text
 * has not changed keeps its check mark.
 */
export function addLines(items, recipe, texts, meal = null, nextId) {
  const checked = new Map();   // text -> how many of its lines are checked
  for (const line of items) {
    if (line.checked && sameSource(line, recipe, meal)) checked.set(line.text, (checked.get(line.text) ?? 0) + 1);
  }
  const added = texts.map((text) => {
    const left = checked.get(text) ?? 0;
    if (left) checked.set(text, left - 1);
    return { id: nextId(), text, recipe, ...(meal && { meal }), checked: left > 0 };
  });
  return [...items.filter((line) => !sameSource(line, recipe, meal)), ...added];
}

export function removeLines(items, ids) {
  const gone = new Set(ids);
  return items.filter((line) => !gone.has(line.id));
}

/**
 * Undo for removeLines: the lines `ids`, as they were in `before`, back where
 * they were. What was done to the list since is kept.
 */
export function restoreLines(items, before, ids) {
  const back = new Set(ids);
  const now = new Map(items.map((line) => [line.id, line]));
  const old = new Set(before.map((line) => line.id));
  return [
    ...before.filter((line) => back.has(line.id) || now.has(line.id)).map((line) => now.get(line.id) ?? line),
    ...items.filter((line) => !old.has(line.id)),
  ];
}

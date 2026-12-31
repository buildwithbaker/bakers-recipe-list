// One servings control for a whole meal: how much of each recipe serves that
// many people. No JSON and no Vite imports, so plain Node can read it too.
//
//   a count ("4 servings", "30 rolls")   scaled to that many, one each, or as
//                                        many each as the meal's `perPerson` says
//   a batch recipe ("one 9x13")          whole pans, rounded up: half a pan is
//                                        not a thing you can bake
//   no count ("enough for one turkey")   once, as written, and it says so
//
// Only an authored count is used (authoredYield.js). The estimate a recipe page
// falls back on is a guess from the category, too loose to size a dinner by.
import { parseAuthoredYield, pluralUnit } from './authoredYield.js';
import { BATCH_STEPS, batchLine } from './batch.js';
import { formatQuantity } from './fractions.js';

// The least of a recipe a meal asks for: the smallest amount the recipe page's
// own scaler offers. A jar of pickled onions for two is still a jar.
export const MIN_SCALE = 0.25;
// The most, like the recipe page: four times.
const MAX_SCALE = 4;
// When the amount needed is this close to the recipe (percent, either way), a
// recipe counted in pieces, or with a range or "about" yield, stays as written:
// two rolls each for 16 is the recipe's 30 rolls, not 1.07 of it and 1⅛ eggs.
const CLOSE_PERCENT = 10;

/** How many of a recipe one person gets: the meal's `perPerson` (mealSets.json), else 1. */
export const eachOf = (meal, recipeId) => meal?.perPerson?.[recipeId] ?? 1;

/** How much of one recipe serves `people` at `each` apiece: { scale, known, yield }. */
export function mealPortion(recipe, people, each = 1) {
  const y = parseAuthoredYield(recipe.recipeYield);
  if (!y) return { scale: 1, known: false, yield: null };
  const needed = people * each;
  const exact = needed / y.count;
  if (recipe.batch) return { scale: Math.max(1, Math.ceil(exact)), known: true, yield: y };
  // In whole numbers: 33 / 30 - 1 comes out a hair over 0.1.
  const close = Math.abs(needed - y.count) * 100 <= y.count * CLOSE_PERCENT;
  if (close && (y.about || y.unit !== 'serving')) return { scale: 1, known: true, yield: y };
  return { scale: Math.max(MIN_SCALE, exact), known: true, yield: y };
}

/** A whole meal for `people`: [{ recipe, scale }], in the meal's order. What the shopping list is given. */
export const mealPortions = (recipes, meal, people) =>
  recipes.map((recipe) => ({ recipe, scale: mealPortion(recipe, people, eachOf(meal, recipe.id)).scale }));

const times = (scale) => `×${Number.isInteger(scale) ? scale : scale.toFixed(2).replace(/0$/, '')}`;

/**
 * The words beside a recipe's name under the control, in the recipe page's own
 * form: "8 servings (×1.33)". Pieces say how many each: "32 rolls, 2 each", or
 * "about 2 each" when the recipe was close enough to leave as written.
 */
export function portionLine(recipe, people, each = 1) {
  const { scale, known, yield: y } = mealPortion(recipe, people, each);
  if (!known) {
    const says = recipe.recipeYield ? ` (${recipe.recipeYield})` : '';
    return `Made once, as written${says}. Its recipe has no serving count, so it does not change.`;
  }
  if (recipe.batch) {
    return `${batchLine(recipe.batch, scale, { servings: y.count, unit: y.unit, about: y.about })}. Whole pans only.`;
  }
  const made = Math.round(y.count * scale * 100) / 100;
  const count = Number.isInteger(made) ? String(made) : formatQuantity(made);
  const line = `${y.about ? 'About ' : ''}${count} ${pluralUnit(y.unit, made)}`;
  const needed = people * each;
  const apiece = y.unit === 'serving' ? ''
    : made === needed ? `, ${each} each`
      : scale === 1 ? `, about ${each} each` : '';
  const amount = scale === 1 ? 'as written' : times(scale);
  const least = scale === MIN_SCALE && (people * each) / y.count < MIN_SCALE ? ', the smallest amount' : '';
  return `${line}${apiece} (${amount}${least})`;
}

// How many people `n` of something feeds at `each` apiece; never under one.
const feeds = (n, each) => Math.max(1, Math.floor(n / each));

/** How many a meal starts at: its first recipe counted in servings, else its first counted at all. */
export function defaultPeople(recipes, meal) {
  const counted = recipes
    .map((r) => ({ y: parseAuthoredYield(r.recipeYield), each: eachOf(meal, r.id) }))
    .filter(({ y }) => y);
  const first = counted.find(({ y }) => y.unit === 'serving') ?? counted[0];
  return first ? feeds(first.y.count, first.each) : 1;
}

/** The most the control goes to: four times the start, and never past the pans a batch recipe goes to. */
export function maxPeople(recipes, meal) {
  const pans = recipes
    .filter((r) => r.batch)
    .map((r) => ({ y: parseAuthoredYield(r.recipeYield), each: eachOf(meal, r.id) }))
    .filter(({ y }) => y)
    .map(({ y, each }) => feeds(y.count * BATCH_STEPS.at(-1), each));
  return Math.min(defaultPeople(recipes, meal) * MAX_SCALE, ...pans);
}

/** Whether there is anything to scale: a meal of uncounted recipes has no control. */
export const canScale = (recipes) => recipes.some((r) => parseAuthoredYield(r.recipeYield));

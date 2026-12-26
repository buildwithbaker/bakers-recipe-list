// The words on the Meals page and a meal's page, shared with
// scripts/prerender.mjs so the file on disk and the app say the same thing.
// Plain module: no React, no Vite.
import { joinNames } from '../../utils/mealPlan.js';

export const MEALS_HEADING = 'Meals';
export const MEALS_INTRO =
  'Recipes made to go together. Each meal has one servings control, one shopping list and a plan for what to start first.';
export const MEAL_RECIPES_HEADING = 'The recipes';

export const mealCountLine = (n) => `${n} recipes made to go together`;
/** The one-line description a link preview shows. */
export const mealDescription = (names) => `${mealCountLine(names.length)}: ${joinNames(names)}.`;

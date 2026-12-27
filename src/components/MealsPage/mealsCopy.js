// The words on the Meals page and a meal's page, shared with
// scripts/prerender.mjs so the file on disk and the app say the same thing.
// Plain module: no React, no Vite.
import { joinNames } from '../../utils/mealPlan.js';

export const MEALS_HEADING = 'Meals';
export const MEALS_INTRO =
  'Recipes made to go together. Each meal has one servings control, one shopping list and a plan for what to start first.';
// "This week" on the Meals page. The fridge times are FoodSafety.gov's cold
// storage chart: raw ground meat 1 to 2 days, raw chicken 1 to 2 days.
export const WEEK_LABEL = 'This week';
export const WEEK_HINT = 'Tick the dinners you want this week and add them all to one shopping list.';
export const WEEK_STORAGE = 'Raw chicken and ground meat keep 1 to 2 days in the fridge. Freeze what you will cook later than that.';
export const WEEK_ADD = 'Add to shopping list';
export const weekCountLine = (n) => `${n} dinner${n === 1 ? '' : 's'}`;
export const ON_LIST = 'On your shopping list.';
export const LIST_DIFFERS = 'Your shopping list has other amounts. Add again to update it.';
export const STILL_ON_LIST = 'Not ticked, but still on your shopping list. Remove it there.';
export const MEAL_RECIPES_HEADING = 'The recipes';

export const mealCountLine = (n) => `${n} recipes made to go together`;
/** The one-line description a link preview shows. */
export const mealDescription = (names) => `${mealCountLine(names.length)}: ${joinNames(names)}.`;

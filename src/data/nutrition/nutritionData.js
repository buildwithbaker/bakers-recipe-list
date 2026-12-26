// The two pinned nutrition data files, as one module. This is the ONLY module
// in src/ that imports them, and nothing imports it statically: loadNutrition.js
// loads it with a dynamic import() the first time a recipe needs it, so the
// build puts the data (about 290 KB) in its own chunk and the list never
// downloads it. lazyNutrition.test.js fails if a static import path from
// main.jsx reaches this file or either JSON file.
//
// Data only, no code and no imports from the rest of the app: the chunk's file
// name then changes only when the data does, so a returning visitor does not
// download it again after a deploy that left the data alone. The math lives in
// src/utils/nutrition.js.
//
// Plain-Node callers (scripts/validate-recipes.mjs) read the JSON with fs.
import FOODS from './foods.json';
import LINES from './lines.json';

export const foods = FOODS.foods;
export const lines = LINES.recipes;

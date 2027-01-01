// The amount a recipe is set to (1 is the recipe as written).
//
// Kept for the browser session, per recipe, like the ingredient ticks
// (useIngredientTicks), so a refresh mid-cook or "Open full page" does not put
// every amount in the steps back. Never in the address: a shared link is always
// the recipe as written.
//
// `start` is the amount the recipe was opened at (a meal's servings, else 1).
// It is saved beside the choice, so an amount chosen while cooking a meal is
// not waiting when the same recipe is next opened from the list.
import { useCallback, useState } from 'react';

const KEY = 'brl_recipe_scale';

function readAll() {
  try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; }
  catch { return {}; }
}

function writeAll(all) {
  try { sessionStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode / quota */ }
}

function savedScale(recipeId, start) {
  const saved = readAll()[recipeId];
  return saved?.start === start && Number.isFinite(saved.scale) && saved.scale > 0 ? saved.scale : start;
}

/** Forgets the amount chosen for a recipe: a meal opening it sets the amount itself. */
export function forgetScale(recipeId) {
  const all = readAll();
  if (!(recipeId in all)) return;
  delete all[recipeId];
  writeAll(all);
}

/** @returns {[number, (scale: number) => void]} */
export function useRecipeScale(recipeId, start) {
  const load = () => ({ recipeId, start, scale: savedScale(recipeId, start) });
  const [held, setHeld] = useState(load);
  let now = held;
  // Another recipe, or the same one opened at another amount.
  if (held.recipeId !== recipeId || held.start !== start) {
    now = load();
    setHeld(now);
  }
  const change = useCallback((scale) => {
    setHeld({ recipeId, start, scale });
    const all = readAll();
    if (scale === start) delete all[recipeId]; else all[recipeId] = { start, scale };
    writeAll(all);
  }, [recipeId, start]);
  return [now.scale, change];
}

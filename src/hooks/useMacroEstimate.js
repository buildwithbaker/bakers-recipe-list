// Per-serving macros for one recipe, from the pinned nutrition data. The math
// is a plain synchronous calculation (computeMacros); the DATA is loaded on
// demand, the first time a recipe that can have an estimate opens, so the list
// never downloads it (see data/nutrition/loadNutrition.js). Serving counts
// still come from estimateServings (passed in as servingEstimate).
//
// Returns:
//   { status: 'none' }                      blank, Seasonings/Doughs, or no serving estimate
//   { status: 'loading' }                   the data is on its way (first recipe opened only)
//   { status: 'unavailable' }               the data could not be loaded
//   { status: 'skipped', reason }           the recipe is deliberately not estimated
//   { status: 'incomplete', missing }       unmapped ingredient lines (the build prevents this)
//   { status: 'ok', perServing, excluded, counted }
// The last four are computeMacros' own results.
//
// Before the data is in, a recipe with no serving estimate reports 'none', not
// 'loading': with no servings the only thing the data can still say is
// "skipped", and showing a section that then vanishes is worse than one that
// appears. The data is still loaded for it, so a skip reason shows once it is.

import { useEffect, useMemo, useState } from 'react';
import { computeMacros, NO_MACRO_SECTIONS } from '../utils/nutrition.js';
import { loadNutrition, loadedNutrition } from '../data/nutrition/loadNutrition.js';

const NONE = { status: 'none' };
const LOADING = { status: 'loading' };
const UNAVAILABLE = { status: 'unavailable' };

export function useMacroEstimate(recipe, servingEstimate) {
  const servings = servingEstimate?.servings;
  // Known without the data: these never have an estimate, so never load it.
  const wanted = Boolean(recipe) && !recipe.is_blank && !NO_MACRO_SECTIONS.has(recipe.section);
  const [data, setData] = useState(loadedNutrition);
  const [failed, setFailed] = useState(false);
  // Another view may have finished the load since this one last looked.
  const ready = data || loadedNutrition();

  useEffect(() => {
    if (!wanted || ready) return undefined;
    let live = true;
    loadNutrition().then(
      (loaded) => { if (live) { setData(loaded); setFailed(false); } },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
    // `recipe` is a dependency on purpose: after a failed load, opening
    // another recipe tries again.
  }, [wanted, ready, recipe]);

  return useMemo(() => {
    if (!wanted) return NONE;
    if (ready) return computeMacros(recipe, servings, ready.foods, ready.lines);
    if (!servings || servings <= 0) return NONE;
    return failed ? UNAVAILABLE : LOADING;
  }, [wanted, ready, failed, recipe, servings]);
}

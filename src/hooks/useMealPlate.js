// Nutrition per plate for a meal page. The data is loaded on demand
// (data/nutrition/loadNutrition.js), the first time a meal page or a recipe
// opens: the home page and the Meals page never download it.
//
// Returns { status: 'loading' } | { status: 'unavailable' } |
//         { status: 'ok', perServing, counted, leftOut }   (utils/mealPlate.js)
import { useEffect, useMemo, useState } from 'react';
import { loadNutrition, loadedNutrition } from '../data/nutrition/loadNutrition.js';
import { mealPlate } from '../utils/mealPlate.js';

export function useMealPlate(recipes, meal) {
  const [data, setData] = useState(loadedNutrition);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (data) return undefined;
    let live = true;
    loadNutrition().then(
      (loaded) => { if (live) setData(loaded); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [data]);

  return useMemo(() => {
    if (data) return { status: 'ok', ...mealPlate(recipes, data.foods, data.lines, meal) };
    return { status: failed ? 'unavailable' : 'loading' };
  }, [data, failed, recipes, meal]);
}

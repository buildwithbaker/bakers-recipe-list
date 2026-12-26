// How many people a meal is being cooked for. Kept for the browser session,
// per meal, so opening one of its recipes and coming Back (which draws the page
// again) does not put it back to the start.
import { useCallback, useState } from 'react';

const KEY = 'brl_meal_servings';

function readAll() {
  try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; }
  catch { return {}; }
}

/** @returns {[number, (n: number) => void]} always a whole number from 1 to `max` */
export function useMealServings(mealId, start, max) {
  const clamp = (n) => Math.min(max, Math.max(1, n));
  const [people, setPeople] = useState(() => {
    const saved = readAll()[mealId];
    return clamp(Number.isInteger(saved) ? saved : start);
  });
  const change = useCallback((n) => {
    const next = Math.min(max, Math.max(1, n));
    setPeople(next);
    try { sessionStorage.setItem(KEY, JSON.stringify({ ...readAll(), [mealId]: next })); }
    catch { /* private mode / quota */ }
  }, [mealId, max]);
  return [people, change];
}

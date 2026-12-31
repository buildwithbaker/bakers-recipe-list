// How many people a meal is being cooked for. Kept for the browser session,
// per meal, so opening one of its recipes and coming Back (which draws the page
// again) does not put it back to the start. A dinner ticked for this week keeps
// it for longer (utils/weekPicks.js, which owns both stores).
import { useCallback, useState } from 'react';
import { rememberPeople, rememberedPeople } from '../utils/weekPicks.js';

/** @returns {[number, (n: number) => void]} always a whole number from 1 to `max` */
export function useMealServings(mealId, start, max) {
  const [people, setPeople] = useState(() => Math.min(max, Math.max(1, rememberedPeople(mealId) ?? start)));
  const change = useCallback((n) => {
    const next = Math.min(max, Math.max(1, n));
    setPeople(next);
    rememberPeople(mealId, next);
  }, [mealId, max]);
  return [people, change];
}

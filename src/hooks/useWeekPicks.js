// The dinners ticked for this week, as { mealId: people } (utils/weekPicks.js).
import { useCallback, useState } from 'react';
import { readWeek, rememberPeople, writeWeek } from '../utils/weekPicks.js';

/** @returns {[Object, (mealId: string, people: number|null) => void]} null unticks */
export function useWeekPicks() {
  const [week, setWeek] = useState(readWeek);
  const pick = useCallback((mealId, people) => {
    // From storage, not from this page's copy: another tab may have ticked one.
    const { [mealId]: _was, ...rest } = readWeek();
    writeWeek(people === null ? rest : { ...rest, [mealId]: people });
    if (people !== null) rememberPeople(mealId, people);
    setWeek((prev) => {
      const { [mealId]: _gone, ...others } = prev;
      return people === null ? others : { ...others, [mealId]: people };
    });
  }, []);
  return [week, pick];
}

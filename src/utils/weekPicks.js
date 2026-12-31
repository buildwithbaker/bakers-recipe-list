// "This week": the dinners ticked on the Meals page and how many each is for.
// Kept on the device (localStorage), { mealId: people }, never sent anywhere.
//
// The number is the same one the meal's own page uses. That page keeps its
// number for the session (brl_meal_servings); a ticked dinner's is also kept
// here, so it survives to the next visit. Both pages read and write through
// this file, so they cannot disagree.
import mealSets from '../data/mealSets.json';

const WEEK_KEY = 'brl_week_picks';
const SESSION_KEY = 'brl_meal_servings';

/** Meals that are an occasion, not a weeknight dinner: they get no tick box. */
export const NOT_WEEKLY = ['thanksgiving-dinner', 'game-day-snacks'];
const WEEKLY = new Set(mealSets.map((m) => m.id).filter((id) => !NOT_WEEKLY.includes(id)));
export const isWeekly = (mealId) => WEEKLY.has(mealId);

const isCount = (n) => Number.isInteger(n) && n >= 1;

function read(storageName, key) {
  try {
    const value = JSON.parse(globalThis[storageName].getItem(key));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

function write(storageName, key, value) {
  try { globalThis[storageName].setItem(key, JSON.stringify(value)); }
  catch { /* private mode / quota */ }
}

/** The ticked dinners. A meal that has left the site, or a number that is not a count, is skipped. */
export function readWeek() {
  return Object.fromEntries(
    Object.entries(read('localStorage', WEEK_KEY)).filter(([id, n]) => isWeekly(id) && isCount(n)),
  );
}

export const writeWeek = (week) => write('localStorage', WEEK_KEY, week);

/** The number last chosen for a meal, or null. Not checked against what the meal allows. */
export function rememberedPeople(mealId) {
  const session = read('sessionStorage', SESSION_KEY)[mealId];
  return isCount(session) ? session : readWeek()[mealId] ?? null;
}

export function rememberPeople(mealId, people) {
  write('sessionStorage', SESSION_KEY, { ...read('sessionStorage', SESSION_KEY), [mealId]: people });
  const week = readWeek();
  if (Object.hasOwn(week, mealId)) writeWeek({ ...week, [mealId]: people });
}

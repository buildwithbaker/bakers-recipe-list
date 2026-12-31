// The dates in a recipe's cook log (hooks/useCookLog.js), read by the day.
//
// A day counts once. "Made it" logs today by itself, so "Log a cook" after it
// is the same meal, not a second one. Days are the reader's own (local time).
const dayOf = (when) => {
  const d = new Date(when);
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** The dates with `now` added; the same array back when that day is already in it. */
export function addCook(dates, now = new Date()) {
  return dates.some((d) => dayOf(d) === dayOf(now)) ? dates : [...dates, now.toISOString()];
}

/** How many days it was cooked on. */
export const cookCount = (dates = []) => new Set(dates.map(dayOf).filter(Boolean)).size;

/** When it was last cooked, in milliseconds, or null. */
export function lastCooked(dates = []) {
  const times = dates.map((d) => new Date(d).getTime()).filter((t) => !Number.isNaN(t));
  return times.length ? Math.max(...times) : null;
}

/** "Dec 28, 2026" */
export const formatCookDate = (when) => (
  new Date(when).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
);

/** Rows by when each was last made, newest first; those with no date last, in the order given. */
export function newestMadeFirst(rows, cookLog) {
  return rows
    .map((row) => ({ row, at: lastCooked(cookLog[row.id]?.dates) ?? -Infinity }))
    .sort((a, b) => (a.at === b.at ? 0 : b.at - a.at))
    .map(({ row }) => row);
}

// Where a lesson sits: its class, its number there, and its neighbours.
// Pure over the data it is given (no JSON imports), so scripts/prerender.mjs
// can import it too.

/** { group, number, total, prevId, nextId } for a lesson id, or null. */
export function lessonPlaceIn(classes, lessonId) {
  const group = (classes ?? []).find((c) => c.lessons.includes(lessonId));
  if (!group) return null;
  const i = group.lessons.indexOf(lessonId);
  return {
    group,
    number: i + 1,
    total: group.lessons.length,
    prevId: group.lessons[i - 1] ?? '',
    nextId: group.lessons[i + 1] ?? '',
  };
}

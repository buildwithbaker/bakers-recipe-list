// Which lessons the reader has marked as done: a Set of lesson ids, kept in
// localStorage like Pinned. App owns it and hands it to both Learn to Cook
// pages, so with storage blocked (private mode, a full quota) a mark still
// holds until the tab closes; it just is not there next time.
import { useCallback, useState } from 'react';

export const LESSONS_DONE_KEY = 'brl_lessons_done_v1';

function load() {
  try {
    const ids = JSON.parse(localStorage.getItem(LESSONS_DONE_KEY));
    return new Set(Array.isArray(ids) ? ids : []);
  } catch { return new Set(); }
}

function save(set) {
  try { localStorage.setItem(LESSONS_DONE_KEY, JSON.stringify([...set])); }
  catch { /* blocked or full: the mark lasts for this visit */ }
}

export function useLessonsDone() {
  const [done, setDone] = useState(load);

  const toggleDone = useCallback((lessonId) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(lessonId)) next.delete(lessonId);
      else next.add(lessonId);
      save(next);
      return next;
    });
  }, []);

  return [done, toggleDone];
}

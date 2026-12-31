// Per-recipe cook log: tracks every date the user marked a recipe as made,
// plus freetext notes. Stored separately from the made-Set so toggling
// "unmade" doesn't erase the history.
//
// localStorage key: 'brl_cook_log'
// schema: { [recipeId]: { dates: string[], notes: string } }

import { useCallback, useState } from 'react';
import { addCook } from '../utils/cookDates.js';

const STORAGE_KEY = 'brl_cook_log';

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function save(log) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(log)); }
  catch { /* quota — ignore */ }
}

export function useCookLog() {
  const [cookLog, setCookLog] = useState(load);

  // Called when the user marks a recipe as made (not when unmarking) and by
  // "Log a cook". A day is logged once, however many times it is asked for.
  const logCook = useCallback((name) => {
    setCookLog((prev) => {
      const entry = prev[name] ?? { dates: [], notes: '' };
      const dates = addCook(entry.dates ?? []);
      if (dates === entry.dates) return prev;
      const next = { ...prev, [name]: { ...entry, dates } };
      save(next);
      return next;
    });
  }, []);

  // Called from the notes textarea in RecipeModal.
  const updateNotes = useCallback((name, text) => {
    setCookLog((prev) => {
      const entry = prev[name] ?? { dates: [], notes: '' };
      const next = { ...prev, [name]: { ...entry, notes: text } };
      save(next);
      return next;
    });
  }, []);

  return [cookLog, logCook, updateNotes];
}

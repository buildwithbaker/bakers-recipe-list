// Shopping list: persisted to localStorage. Lines are grouped by dinner and
// recipe on screen (ShoppingList resolves the names). Checked lines are crossed
// out but kept until explicitly cleared, so the user can shop at their own pace.
//
// A line also remembers where it came from: `meal` is the id of the meal that
// added it, and is absent when the recipe's own page did. Two dinners that share
// a recipe each keep their own lines; adding the same meal, or the same recipe
// page, again replaces only its own. Lines saved before `meal` existed have
// none, so they count as the recipe page's. The rules are utils/shoppingLines.js.
//
// schema: [{ id, text, recipe (recipe id), meal? (meal id), checked }]

import { useCallback, useState } from 'react';
import { addLines, removeLines, restoreLines } from '../utils/shoppingLines.js';

const STORAGE_KEY = 'brl_shopping_list';

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function save(items) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }
  catch { /* quota: ignore */ }
}

let idCounter = Date.now();
function nextId() { return String(++idCounter); }

export function useShoppingList() {
  const [items, setItems] = useState(load);

  const change = useCallback((fn) => {
    setItems((prev) => {
      const next = fn(prev);
      save(next);
      return next;
    });
  }, []);

  // `texts` are already scaled. `mealId` is the meal they are for; leave it out
  // for the recipe on its own.
  const addItems = useCallback((recipeId, texts, mealId = null) => {
    change((prev) => addLines(prev, recipeId, texts, mealId, nextId));
  }, [change]);

  const toggleItem = useCallback((id) => {
    change((prev) => prev.map((it) => it.id === id ? { ...it, checked: !it.checked } : it));
  }, [change]);

  const removeItems = useCallback((ids) => { change((prev) => removeLines(prev, ids)); }, [change]);

  // Undo for removeItems: `before` is the list as it was, `ids` what was taken off.
  const restoreItems = useCallback((before, ids) => { change((prev) => restoreLines(prev, before, ids)); }, [change]);

  return { items, addItems, toggleItem, removeItems, restoreItems };
}

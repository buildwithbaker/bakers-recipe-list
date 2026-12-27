// Shopping list — persisted to localStorage.
// Items are grouped by recipe id (ShoppingList resolves the label). Checked
// items are crossed out but kept
// until explicitly cleared so the user can shop at their own pace.
//
// A line also remembers where it came from: `meal` is the id of the meal that
// added it, and is absent when the recipe's own page did. Two dinners that share
// a recipe each keep their own lines; adding the same meal, or the same recipe
// page, again replaces only its own. Lines saved before `meal` existed have
// none, so they count as the recipe page's.
//
// schema: [{ id, text, recipe (recipe id), meal? (meal id), checked }]

import { useCallback, useState } from 'react';

const STORAGE_KEY = 'brl_shopping_list';

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function save(items) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }
  catch { /* quota — ignore */ }
}

let idCounter = Date.now();
function nextId() { return String(++idCounter); }

export function useShoppingList() {
  const [items, setItems] = useState(load);

  // Add all ingredients from a recipe (already scaled text). `mealId` is the
  // meal they are for; leave it out for the recipe on its own.
  const addItems = useCallback((recipeId, scaledTexts, mealId = null) => {
    setItems((prev) => {
      // Same recipe from the same place: re-adding replaces, never doubles.
      const without = prev.filter((it) => it.recipe !== recipeId || (it.meal ?? null) !== mealId);
      const added = scaledTexts.map((text) => ({
        id: nextId(),
        text,
        recipe: recipeId,
        ...(mealId && { meal: mealId }),
        checked: false,
      }));
      const next = [...without, ...added];
      save(next);
      return next;
    });
  }, []);

  const toggleItem = useCallback((id) => {
    setItems((prev) => {
      const next = prev.map((it) => it.id === id ? { ...it, checked: !it.checked } : it);
      save(next);
      return next;
    });
  }, []);

  const removeItem = useCallback((id) => {
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== id);
      save(next);
      return next;
    });
  }, []);

  const clearChecked = useCallback(() => {
    setItems((prev) => {
      const next = prev.filter((it) => !it.checked);
      save(next);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    save([]);
    setItems([]);
  }, []);

  return [items, addItems, toggleItem, removeItem, clearChecked, clearAll];
}

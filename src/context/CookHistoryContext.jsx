import { createContext, useCallback, useContext, useMemo } from 'react';
import { useCookHistory } from '../hooks/useCookHistory.js';
import { useCookLog } from '../hooks/useCookLog.js';
import { usePinnedRecipes } from '../hooks/usePinnedRecipes.js';

const CookHistoryContext = createContext({
  madeSet: new Set(),
  toggleMade: () => {},
  cookLog: {},
  logCook: () => {},
  updateNotes: () => {},
  pinnedSet: new Set(),
  togglePinned: () => {},
});

export function CookHistoryProvider({ children }) {
  const [madeSet, toggleMadeRaw] = useCookHistory();
  const [cookLog, logCookRaw, updateNotes] = useCookLog();
  const [pinnedSet, togglePinned] = usePinnedRecipes();

  // Wrap toggleMade so the first time a recipe is ever marked made also logs a
  // dated cook entry. Only the first time: repeat cooks use the explicit
  // "Log a cook" button, so toggling made off→on→off→on no longer inflates the
  // "Cooked N×" count.
  const toggleMade = useCallback((name) => {
    const wasAlreadyMade = madeSet.has(name);
    const hasCookHistory = (cookLog[name]?.dates?.length ?? 0) > 0;
    toggleMadeRaw(name);
    if (!wasAlreadyMade && !hasCookHistory) logCookRaw(name);
  }, [madeSet, cookLog, toggleMadeRaw, logCookRaw]);

  // Logging a cook marks the recipe made too, so it is in the Made list
  // whichever of the two buttons was used.
  const logCook = useCallback((name) => {
    if (!madeSet.has(name)) toggleMadeRaw(name);
    logCookRaw(name);
  }, [madeSet, toggleMadeRaw, logCookRaw]);

  const value = useMemo(
    () => ({ madeSet, toggleMade, cookLog, logCook, updateNotes, pinnedSet, togglePinned }),
    [madeSet, toggleMade, cookLog, logCook, updateNotes, pinnedSet, togglePinned]
  );

  return (
    <CookHistoryContext.Provider value={value}>
      {children}
    </CookHistoryContext.Provider>
  );
}

export function useCookHistoryContext() {
  return useContext(CookHistoryContext);
}

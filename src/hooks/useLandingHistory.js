// Puts the recipe list behind the entry a visitor arrived on, so Back stays on
// the site. Runs once per arrival; `landing` is initialRoute()'s result.
import { useEffect, useState } from 'react';
import {
  isAboutPath, isDraftsPath, isLearningPath, lessonKeyFromPath, mealKeyFromPath, mealsPath,
} from '../utils/recipeRoute.js';
import { mealById } from '../utils/mealSets.js';
import { TAB_RECIPES, makeEntry } from '../utils/navHistory.js';
import { currentUrl, listUrl, urlForRecipe } from '../utils/currentEntry.js';

export function useLandingHistory(landing) {
  // A shared link — /r/spicy-pork-patties/ or the legacy ?recipe=Chili — opens
  // straight into a recipe with nothing behind it. Rewrite that first entry to
  // the plain list, then push the recipe on top, so Back has an in-app
  // destination instead of dumping the visitor off the site. That push is also
  // what turns a legacy `?recipe=` link into its `/r/<slug>/` equivalent.
  //
  // `history.state` is the "this entry is ours" marker: a reload preserves it,
  // so re-running would duplicate the entry. A link that resolves to nothing
  // (a stale id, a renamed recipe) just gets its URL cleaned back to the list —
  // being shown the list beats being shown an error.
  useEffect(() => {
    if (!landing.key || window.history.state) return;
    try {
      window.history.replaceState(makeEntry([], false, TAB_RECIPES), '', listUrl());
      if (!landing.id) return;
      window.history.pushState(makeEntry([], true, TAB_RECIPES), '', urlForRecipe(landing.id));
    } catch { /* ignore */ }
  }, [landing]);

  // The same rule for a direct load of /about/, /drafts/, /meals/, Learn to Cook
  // or one of its lessons: the list goes in
  // behind it, so Back lands on the recipes rather than off the site. The URL
  // is kept whole (query and #photos). Same "this entry is ours" marker as
  // above, so a reload or an in-app arrival never adds a second entry.
  const [landedOnPage] = useState(() => (
    isAboutPath(window.location.pathname) || isDraftsPath(window.location.pathname)
    || isLearningPath(window.location.pathname) || lessonKeyFromPath(window.location.pathname) !== ''
    || mealKeyFromPath(window.location.pathname) !== null
  ));
  useEffect(() => {
    if (!landedOnPage || window.history.state) return;
    try {
      // A meal that does not exist shows the Meals page: give it that address.
      const meal = mealKeyFromPath(window.location.pathname);
      const pageUrl = meal && !mealById(meal) ? mealsPath() : currentUrl();
      window.history.replaceState(makeEntry([], false, TAB_RECIPES), '', listUrl());
      window.history.pushState(makeEntry([], false, TAB_RECIPES), '', pageUrl);
    } catch { /* ignore */ }
  }, [landedOnPage]);
}

// Which view is on screen, and every way of getting from one to another. App.jsx
// renders what this returns; nothing else writes a history entry for a view.
// (Exceptions: useLandingHistory, for the entry the visitor arrived on, and
// useTechniquePopup, for its own popup.)
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { resolveRecipe } from '../data/recipeIndex.js';
import { mealById } from '../utils/mealSets.js';
import {
  aboutPath, draftsPath, isAboutPath, isDraftsPath, learningPath, mealKeyFromPath, mealsPath, recipeKeyFromPath,
} from '../utils/recipeRoute.js';
import {
  LIST, MADE_ALL, MADE_ONLY, MENU, TAB_PINNED, TAB_RECIPES, VIEW_ABOUT, VIEW_DRAFTS, VIEW_LEARN, VIEW_LESSON,
  VIEW_MADE, VIEW_MEAL, VIEW_MEALS, VIEW_RECIPE, VIEW_UNMADE, enterView, entryExtras, entryFromList, entryMade,
  entryScale, goToTab, makeEntry, menuGoAction, popOverlay, pushOverlay, tabTapAction, withMade, withoutMenu,
} from '../utils/navHistory.js';
import {
  currentEntryTab, currentUrl, entryOverlays, initialRoute, isPageEntry, learningRoute, listUrl, searchWithoutRecipe,
  settleLearningUrl, urlForRecipe,
} from '../utils/currentEntry.js';
import { glide } from '../utils/glide.js';
import { useLandingHistory } from './useLandingHistory.js';
import { forgetScale } from './useRecipeScale.js';

/*
 * Routing model
 * -------------
 * THE PATH IS THE OPEN RECIPE. /r/<slug>/ names one recipe and nothing else,
 * which is what lets scripts/prerender.mjs put a real file with real Open Graph
 * tags at that address — a link-preview crawler runs no JavaScript, so a query
 * string could never have carried this. `?recipe=` still resolves forever; a
 * legacy link is rewritten to its path on load.
 *
 * /about/ is the one other page, prerendered the same way. Going there is a
 * push like opening a recipe, so Back returns to whatever was on screen
 * before: the list, a tab, a card, a recipe page.
 *
 * /drafts/ (Chef's Drafts) is routed exactly the same way. Its only way in is
 * the footer link under the Recipes list. A draft opened from it opens as a
 * full page, so Back from the draft lands on /drafts/ again.
 *
 * /learning-to-cook/ is the class page and /learning-to-cook/<id>/ one lesson,
 * both routed the same way: going from the class to a lesson, or from one
 * lesson to the next, is a push. The old address of a technique,
 * /learning-to-cook/#<id>, is rewritten to its lesson on arrival.
 *
 * /meals/ (the Meals page) and /meals/<id>/ (one meal) are routed the same way
 * too. A recipe opened from a meal is a full page at the meal's amount: the
 * amount is on the history entry (`state.scale`), never in the address, so a
 * shared recipe link is always the recipe as written.
 *
 * Overlay history model
 * ---------------------
 * A dismissable layer (the shopping list, the site menu) pushes a history
 * entry when it opens. The entry's `history.state.overlays` array
 * records the full stack open at that entry, so Back pops exactly one layer
 * instead of leaving the site, and Forward restores it. The recipe is NOT in
 * that array: it is in the URL, so Back pops it for free.
 *
 * Layers nest: the card's "List" button opens the shopping list on top of the
 * card, so Back closes the list first, then the card, then leaves the site.
 * Only the topmost layer responds to Back / Escape / its own close button —
 * that is what stops a single Escape from closing two stacked layers at once,
 * and it is why closing the recipe is refused while an overlay sits above it.
 *
 * The site menu
 * -------------
 * The menu is a layer like the shopping list: Back, Escape or its Close button
 * pops it and the address never changes. Choosing a destination in it does not
 * push on top of the menu's entry: that entry BECOMES the destination's
 * (enterView in utils/navHistory.js), so Back from the destination returns to
 * where the menu was opened. A destination already on screen only closes it.
 *
 * Tabs
 * ----
 * Recipes and Pinned are views; Shopping opens the shopping list layer. Each
 * entry records its `tab`, and a tab switch pushes an entry, only from the
 * tap itself, so Back returns to the previous tab. The rules, and the state
 * shape every entry carries, live in utils/navHistory.js (unit-tested).
 *
 * The made filter
 * ---------------
 * "Made" in the site menu is the Recipes list with its made filter on, so the
 * filter is on the history entry (`state.made`): Back from it returns to where
 * the menu was opened, and Back to it, or a reload, brings it back. Changing the
 * filter in the Filters sheet rewrites the entry in place. A tab tap or "All
 * recipes" opens the whole list.
 */

// Which meals page the address names: null for none, '' for the Meals page,
// else a meal's id. An id that is no meal lands on the Meals page.
function mealsViewNow() {
  const key = mealKeyFromPath(window.location.pathname);
  return key && !mealById(key) ? '' : key;
}
const madeNow = () => {
  try { return entryMade(window.history.state); } catch { return MADE_ALL; }
};
const extrasNow = () => {
  try { return entryExtras(window.history.state); } catch { return {}; }
};
const startScaleNow = () => {
  try { return entryScale(window.history.state); } catch { return 1; }
};

/**
 * @param addToHistory (recipe) -> recently viewed; called for every recipe opened
 * @param onLanded     called at the end of every Back / Forward, once the view has
 *                     been read off the entry. Both must be stable (useCallback).
 */
export function useAppNavigation({ addToHistory, onLanded }) {
  const [landing] = useState(initialRoute);
  const [recipeId, setRecipeId] = useState(landing.id);
  // Modal or page — a presentation choice on ONE route, recorded per history
  // entry as `state.page` so Back, Forward and RELOAD all restore what was on
  // screen. A reload keeps history.state, so that entry is the authority; only
  // a fresh arrival has no state to read, and arriving on /r/<slug>/ itself
  // means a page, because there is no list behind it to lay a card over.
  const [pageView, setPageView] = useState(() => (window.history.state ? isPageEntry() : !!landing.id));
  // The About page: read off the path, like the recipe.
  const [aboutView, setAboutView] = useState(() => isAboutPath(window.location.pathname));
  // Chef's Drafts: the same, off its own path.
  const [draftsView, setDraftsView] = useState(() => isDraftsPath(window.location.pathname));
  // Learn to Cook: the same, off its own path. `lessonId` is '' on the class page.
  const [learningView, setLearningView] = useState(() => learningRoute().on);
  const [lessonId, setLessonId] = useState(() => learningRoute().lessonId);
  // Meals: the same, off its own path.
  const [mealsView, setMealsView] = useState(mealsViewNow);
  // The amount the open recipe starts at (a meal's servings), 1 otherwise.
  const [startScale, setStartScale] = useState(startScaleNow);
  // The Recipes list's made filter, off the entry.
  const [made, setMade] = useState(madeNow);
  const [overlays, setOverlays] = useState(entryOverlays);
  const [tab, setTab] = useState(currentEntryTab);
  // Mirrors `overlays` for use inside callbacks that must not re-create on every change.
  const overlaysRef = useRef(overlays);
  // Same, for the open recipe — closeRecipe must not be rebuilt per navigation.
  const recipeIdRef = useRef(recipeId);
  // Same, for the tab: every entry written records it.
  const tabRef = useRef(tab);
  // Same, for About: a tab tap from it has to leave it.
  const aboutRef = useRef(aboutView);
  // Same, for Chef's Drafts.
  const draftsRef = useRef(draftsView);
  // Same, for Learn to Cook.
  const learningRef = useRef(learningView);
  const lessonRef = useRef(lessonId);
  // Same, for Meals.
  const mealsRef = useRef(mealsView);
  // Same, for the made filter.
  const madeRef = useRef(made);

  const selectedRecipe = recipeId ? resolveRecipe(recipeId) : null;
  const fullPage = !!selectedRecipe && pageView;

  const applyOverlays = useCallback((next) => {
    overlaysRef.current = next;
    setOverlays(next);
  }, []);

  const applyRecipe = useCallback((id) => {
    recipeIdRef.current = id;
    setRecipeId(id);
  }, []);

  const applyTab = useCallback((next) => {
    tabRef.current = next;
    setTab(next);
  }, []);

  const applyAbout = useCallback((on) => {
    aboutRef.current = on;
    setAboutView(on);
  }, []);

  const applyDrafts = useCallback((on) => {
    draftsRef.current = on;
    setDraftsView(on);
  }, []);

  const applyLearning = useCallback((on, lesson = '') => {
    learningRef.current = on;
    lessonRef.current = lesson;
    setLearningView(on);
    setLessonId(lesson);
  }, []);

  const applyMeals = useCallback((view) => {
    mealsRef.current = view;
    setMealsView(view);
  }, []);

  const applyMade = useCallback((next) => {
    madeRef.current = next;
    setMade(next);
  }, []);

  // The Filters sheet's made choice: same view, same entry, so nothing to step
  // Back through.
  const handleMadeFilter = useCallback((next) => {
    try {
      const entry = window.history.state ?? makeEntry([], false, tabRef.current);
      window.history.replaceState(withMade(entry, next), '', currentUrl());
    } catch { /* ignore */ }
    applyMade(next);
  }, [applyMade]);

  // Opening a layer PUSHES a history entry, so Back pops the layer, not the site.
  // The URL does not change: only the recipe is mirrored into it. `page` rides
  // along so that popping back to this entry restores the same rendering.
  const openOverlay = useCallback((token) => {
    try {
      applyOverlays(pushOverlay(window.history, overlaysRef.current, token, {
        page: isPageEntry(), tab: tabRef.current, url: currentUrl(), extras: extrasNow(),
      }));
    } catch { /* ignore */ }
  }, [applyOverlays]);

  // Closing the topmost layer steps Back through its entry, keeping the stack in sync.
  // Returns true when a back navigation is in flight (popstate will finish the close).
  // A layer buried under another is refused: the topmost layer owns Back and
  // Escape. If history.state was lost (e.g. an external replaceState), it
  // closes without navigating.
  const closeOverlay = useCallback((token) => {
    try {
      const r = popOverlay(window.history, overlaysRef.current, token, { page: isPageEntry(), tab: tabRef.current, url: currentUrl() });
      if (r.navigating) return true;
      if (!r.refused) applyOverlays(r.next);
    } catch { /* ignore */ }
    return false;
  }, [applyOverlays]);

  // Opening a recipe is a real navigation: the path changes and a history entry
  // is pushed, carrying whatever overlays were already open so Forward restores
  // them. No overlay bookkeeping for the card itself — Back pops the path.
  // Opened from the site menu (Surprise me), the menu's entry becomes the
  // recipe's and the menu comes off the stack.
  const openRecipe = useCallback((recipe, asPage, scale = 1) => {
    const stack = overlaysRef.current;
    const under = withoutMenu(stack);
    try {
      // A card keeps the list under it as it was, made filter and all.
      const entry = withMade(makeEntry(under, asPage, tabRef.current), asPage ? MADE_ALL : madeRef.current);
      if (scale !== 1) entry.scale = scale;
      enterView(window.history, stack, entry, urlForRecipe(recipe.id));
    } catch { /* ignore */ }
    if (under !== stack) applyOverlays(under);
    applyRecipe(recipe.id);
    applyAbout(false);
    applyDrafts(false);
    applyLearning(false);
    applyMeals(null);
    setPageView(asPage);
    setStartScale(scale);
    addToHistory(recipe);
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals, addToHistory]);

  // From the list: a card over the list the visitor is already looking at.
  // From Chef's Drafts there is no list behind it, so the draft opens as a
  // full page and Back returns to the Drafts page.
  // Same from Learn to Cook: no list behind it, so a full page. A full page
  // starts at its top: the link was well down the page it was on.
  const handleViewRecipe = useCallback((recipe) => {
    const asPage = draftsRef.current || learningRef.current;
    openRecipe(recipe, asPage);
    if (asPage) window.scrollTo({ top: 0 });
  }, [openRecipe]);

  // From a related link on a full page: another full page. The href on that
  // link points at /r/<slug>/, and someone with JavaScript off lands on the
  // page — so a click with JavaScript on has to arrive somewhere that matches,
  // not at a card over a list they have never seen.
  const handleViewRelated = useCallback((recipe) => {
    openRecipe(recipe, true);
    window.scrollTo({ top: 0 });
  }, [openRecipe]);

  // From a meal page: a full page, already at the amount the meal asks for.
  // The meal's amount wins over one chosen on the recipe earlier.
  const handleMealRecipe = useCallback((recipe, scale) => {
    forgetScale(recipe.id);
    openRecipe(recipe, true, scale);
    window.scrollTo({ top: 0 });
  }, [openRecipe]);

  // Leaves the recipe for the list WITHOUT a back navigation — used when the
  // destination is the list plus something else (a section anchor, a tag
  // search), where stepping back would land on an entry we then have to fight.
  // Lands on the Recipes tab, where search and the categories live.
  const goToList = useCallback(() => {
    try { window.history.pushState(makeEntry([], false, TAB_RECIPES), '', listUrl()); } catch { /* ignore */ }
    applyOverlays([]);
    applyRecipe('');
    applyAbout(false);
    applyDrafts(false);
    applyLearning(false);
    applyMeals(null);
    applyTab(TAB_RECIPES);
    applyMade(MADE_ALL);
    setPageView(false);
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals, applyTab, applyMade]);

  // Returns true when a back navigation is in flight (popstate finishes the close).
  const closeRecipe = useCallback(() => {
    if (!recipeIdRef.current) return false;
    // An overlay sits above the card — it owns Back and Escape until it closes.
    if (overlaysRef.current.length) return false;
    // The bootstrap effect below guarantees a list entry behind every recipe
    // entry, so Back is the normal path. If history.state is missing the push
    // never happened, and stepping back would leave the site — rewrite instead.
    if (window.history.state) {
      window.history.back();
      return true;
    }
    try { window.history.replaceState(makeEntry([], false, tabRef.current), '', listUrl()); } catch { /* ignore */ }
    applyRecipe('');
    setPageView(false);
    return false;
  }, [applyRecipe]);

  const handleCloseModal = useCallback(() => { closeRecipe(); }, [closeRecipe]);

  // "All recipes" on a full recipe page. When the page was opened from a card,
  // the list is right behind it: step Back, which keeps the reader's place.
  // Otherwise go forward to the list, so Back from there returns to the recipe
  // instead of leaving the site (a shared link) or landing on a meal.
  const handleAllRecipes = useCallback(() => {
    try {
      if (entryFromList(window.history.state)) { closeRecipe(); return; }
    } catch { /* ignore */ }
    goToList();
    window.scrollTo({ top: 0 });
  }, [closeRecipe, goToList]);

  // The modal and the page are the same route, so "open full page" is not a
  // navigation: same URL, same history entry, different rendering. Recording it
  // on the entry is what makes Back out of a layer opened from the page return
  // to the page rather than to a card.
  const handleOpenFullPage = useCallback(() => {
    try {
      const entry = makeEntry(overlaysRef.current, true, tabRef.current);
      // Pinned is not "All recipes": from there the button goes to the list.
      if (tabRef.current === TAB_RECIPES) entry.fromList = true;
      window.history.replaceState(entry, '', currentUrl());
    } catch { /* ignore */ }
    setPageView(true);
    window.scrollTo({ top: 0 });
  }, []);

  // The site menu's About, and the AI photo caption (with `hash` 'photos'): a
  // real navigation to /about/, so Back returns to where it was opened from.
  // Already there: only the anchor changes, on the same entry.
  const handleAbout = useCallback((hash = '') => {
    try {
      const url = `${aboutPath()}${searchWithoutRecipe()}${hash ? `#${hash}` : ''}`;
      if (aboutRef.current) window.history.replaceState(window.history.state, '', url);
      else enterView(window.history, overlaysRef.current, makeEntry([], false, tabRef.current), url);
    } catch { /* ignore */ }
    applyOverlays([]);
    applyRecipe('');
    applyDrafts(false);
    applyLearning(false);
    applyMeals(null);
    setPageView(false);
    if (aboutRef.current) {
      const target = hash && document.getElementById(hash);
      if (target) target.scrollIntoView(); else window.scrollTo({ top: 0 });
    }
    applyAbout(true);
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals]);

  // Learn to Cook: the class page, or one lesson when `id` names it. From the
  // site menu, the footer link, the technique popup, the class's own list and a
  // lesson's previous and next links. Pushed like About, so Back returns to
  // where it was opened from. Already there: only back to the top.
  const handleLearn = useCallback((id = '') => {
    const here = learningRef.current && lessonRef.current === id;
    if (!here) {
      try {
        enterView(window.history, overlaysRef.current, makeEntry([], false, tabRef.current), learningPath(undefined, id));
      } catch { /* ignore */ }
    }
    applyOverlays([]);
    applyRecipe('');
    applyAbout(false);
    applyDrafts(false);
    applyMeals(null);
    setPageView(false);
    applyLearning(true, id);
    if (here) window.scrollTo({ top: 0 });
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals]);

  // The footer link under the Recipes list: a real navigation to /drafts/,
  // pushed like About, so Back returns to the list.
  const handleDrafts = useCallback(() => {
    try {
      window.history.pushState(makeEntry([], false, tabRef.current), '', `${draftsPath()}${searchWithoutRecipe()}`);
    } catch { /* ignore */ }
    applyOverlays([]);
    applyRecipe('');
    applyAbout(false);
    applyLearning(false);
    applyMeals(null);
    setPageView(false);
    applyDrafts(true);
    window.scrollTo({ top: 0 });
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals]);

  // The Meals page (no id) or one meal's page: a real navigation, pushed like
  // Chef's Drafts, or taking over the site menu's entry when chosen there.
  const handleMeals = useCallback((id = '') => {
    try {
      enterView(window.history, overlaysRef.current, makeEntry([], false, tabRef.current), mealsPath(undefined, id));
    } catch { /* ignore */ }
    applyOverlays([]);
    applyRecipe('');
    applyAbout(false);
    applyDrafts(false);
    applyLearning(false);
    setPageView(false);
    applyMeals(id);
    window.scrollTo({ top: 0 });
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals]);

  // Lands on a tab's view: writes its entry (push or replace) and clears
  // everything that was on top of the list.
  const landOnTab = useCallback((action) => {
    try { goToTab(window.history, action, listUrl()); } catch { /* ignore */ }
    applyOverlays([]);
    applyRecipe('');
    applyAbout(false);
    applyDrafts(false);
    applyLearning(false);
    applyMeals(null);
    setPageView(false);
    applyTab(action.tab);
    applyMade(action.made ?? MADE_ALL);
    window.scrollTo({ top: 0 });
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals, applyTab, applyMade]);

  // A tab tap: the only place a tab switch writes history (besides the site
  // menu's All recipes and Pinned, below).
  const handleTab = useCallback((tapped) => {
    const action = tabTapAction({
      tapped,
      tab: tabRef.current,
      overlays: overlaysRef.current,
      // About and Chef's Drafts are pages of their own: any tab leaves them,
      // the current one too.
      onRecipePage: !!recipeIdRef.current || aboutRef.current || draftsRef.current || learningRef.current || mealsRef.current !== null,
    });
    if (action.type === 'scrollTop') { window.scrollTo({ top: 0, behavior: glide() }); return; }
    if (action.type === 'openList') { openOverlay(LIST); return; }
    if (action.type === 'closeList') { closeOverlay(LIST); return; }
    landOnTab(action);
  }, [openOverlay, closeOverlay, landOnTab]);

  // What is on screen under the site menu, as navHistory names it.
  const viewNow = useCallback(() => {
    if (recipeIdRef.current) return VIEW_RECIPE;
    if (aboutRef.current) return VIEW_ABOUT;
    if (draftsRef.current) return VIEW_DRAFTS;
    if (learningRef.current) return lessonRef.current ? VIEW_LESSON : VIEW_LEARN;
    if (mealsRef.current !== null) return mealsRef.current ? VIEW_MEAL : VIEW_MEALS;
    // A filtered list is not "All recipes": going there from it is a real move.
    if (tabRef.current === TAB_RECIPES && madeRef.current !== MADE_ALL) {
      return madeRef.current === MADE_ONLY ? VIEW_MADE : VIEW_UNMADE;
    }
    return tabRef.current;
  }, []);

  // A destination chosen in the site menu: TAB_RECIPES (All recipes),
  // TAB_PINNED, VIEW_MADE, VIEW_LEARN, VIEW_MEALS or VIEW_ABOUT. Returns what
  // happened:
  //   'went'     the menu's entry became the destination's
  //   'closing'  already there: the menu is closing by a Back still in flight
  //              (popstate finishes it, then onLanded runs)
  //   'closed'   already there, and the menu closed without a Back
  const handleMenuGo = useCallback((dest) => {
    if (menuGoAction({ dest, view: viewNow() }).type === 'close') {
      return closeOverlay(MENU) ? 'closing' : 'closed';
    }
    if (dest === VIEW_ABOUT) handleAbout();
    else if (dest === VIEW_LEARN) handleLearn();
    else if (dest === VIEW_MEALS) handleMeals();
    else {
      const type = overlaysRef.current.includes(MENU) ? 'replace' : 'push';
      landOnTab(dest === VIEW_MADE ? { type, tab: TAB_RECIPES, made: MADE_ONLY } : { type, tab: dest });
    }
    return 'went';
  }, [viewNow, closeOverlay, handleAbout, handleLearn, handleMeals, landOnTab]);

  // The site menu's Surprise me: a card over the list when a list is what is
  // underneath, a full page anywhere else (there is no list to lay it over).
  const handleMenuRecipe = useCallback((recipe) => {
    const view = viewNow();
    const asPage = ![TAB_RECIPES, TAB_PINNED, VIEW_MADE, VIEW_UNMADE].includes(view);
    openRecipe(recipe, asPage);
    if (asPage) window.scrollTo({ top: 0 });
  }, [viewNow, openRecipe]);

  // Back/forward is the single source of truth for what is on screen: the path
  // says which recipe, `state.overlays` says which layers, `state.page` says
  // card or page. Nothing here decides — it reads the entry we landed on.
  useEffect(() => {
    const onPopState = () => {
      applyOverlays(entryOverlays());
      const key = recipeKeyFromPath(window.location.pathname);
      const recipe = key ? resolveRecipe(key) : null;
      // A layer closing over the open recipe must not touch the amount the
      // cook has since chosen; any other recipe starts at its entry's own.
      if (recipe?.id !== recipeIdRef.current) setStartScale(startScaleNow());
      applyRecipe(recipe ? recipe.id : '');
      applyAbout(isAboutPath(window.location.pathname));
      applyDrafts(isDraftsPath(window.location.pathname));
      settleLearningUrl();
      const learning = learningRoute();
      applyLearning(learning.on, learning.lessonId);
      applyMeals(mealsViewNow());
      setPageView(isPageEntry());
      applyTab(currentEntryTab());
      applyMade(madeNow());
      onLanded();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applyOverlays, applyRecipe, applyAbout, applyDrafts, applyLearning, applyMeals, applyTab, applyMade, onLanded]);

  // On Back the browser puts the old scroll position back right after the new
  // view is drawn. Firefox checks it against the length of the page being left
  // unless the new one has been measured, and stops short on a longer page.
  // Reading the height measures it.
  useLayoutEffect(() => {
    void document.documentElement.scrollHeight;
  }, [recipeId, pageView, aboutView, draftsView, learningView, lessonId, mealsView, tab]);

  // Before useLandingHistory, which copies the address onto the entry it pushes.
  useEffect(settleLearningUrl, []);
  useLandingHistory(landing);

  return {
    selectedRecipe, fullPage, aboutView, draftsView, learningView, lessonId, mealsView, startScale, overlays, tab, tabRef,
    made, handleMadeFilter, handleAllRecipes,
    openOverlay, closeOverlay, goToList, closeRecipe,
    handleViewRecipe, handleViewRelated, handleCloseModal, handleOpenFullPage,
    handleAbout, handleLearn, handleDrafts, handleMeals, handleMealRecipe, handleTab, handleMenuGo, handleMenuRecipe,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { categoryForHash } from './data/catalog.js';
import Masthead from './components/Masthead/Masthead.jsx';
import RecipeList from './components/RecipeList/RecipeList.jsx';
import RecipeModal from './components/RecipeModal/RecipeModal.jsx';
import RecipePage from './components/RecipePage/RecipePage.jsx';
import SearchBar from './components/SearchBar/SearchBar.jsx';
import { SearchModeContext } from './components/SearchResults/searchModeContext.js';
import ErrorBoundary from './components/ErrorBoundary/ErrorBoundary.jsx';
import ShoppingList from './components/ShoppingList/ShoppingList.jsx';
import TabBar from './components/TabBar/TabBar.jsx';
import PinnedList from './components/PinnedList/PinnedList.jsx';
import AboutPage from './components/AboutPage/AboutPage.jsx';
import DraftsPage from './components/DraftsPage/DraftsPage.jsx';
import LearningPage from './components/LearningPage/LearningPage.jsx';
import LessonPage from './components/LessonPage/LessonPage.jsx';
import MealsPage from './components/MealsPage/MealsPage.jsx';
import MealPage from './components/MealPage/MealPage.jsx';
import SiteMenu from './components/SiteMenu/SiteMenu.jsx';
import { CookHistoryProvider } from './context/CookHistoryContext.jsx';
import { useAppNavigation } from './hooks/useAppNavigation.js';
import { useRecentlyViewed } from './hooks/useRecentlyViewed.js';
import { useShoppingList } from './hooks/useShoppingList.js';
import { useLessonsDone } from './hooks/useLessonsDone.js';
import { useInstallPrompt } from './hooks/useInstallPrompt.js';
import { useToast } from './hooks/useToast.jsx';
import { shoppingTexts } from './utils/shoppingLines.js';
import { SEARCH_MODES } from './utils/search.js';
import {
  LIST, MADE_ALL, MADE_ONLY, MENU, TAB_RECIPES, VIEW_ABOUT, VIEW_LEARN, VIEW_MADE, VIEW_MEALS, activeTab,
} from './utils/navHistory.js';
import { getParam, setParam } from './utils/currentEntry.js';
import { BASE_PATH } from './utils/recipeRoute.js';
import { shareLink } from './utils/shareLink.js';
import { SITE_NAME } from './utils/siteTitle.js';
import { mealById } from './utils/mealSets.js';
import { pickSurprise } from './utils/surpriseRecipe.js';

// What is on screen (list, tab, card, page) and every history entry behind it
// live in hooks/useAppNavigation.js, with the routing model written out at the
// top. This file owns the search, the category, the shopping list and what
// each site menu item does, and renders the view.

// An old #sec-<SECTION> link from the retired sections drawer lands on the
// heading that section now shows under (#sec-MEXICAN on Mains) rather than
// nowhere. A link to a removed To Try or For Review section (#sec-TO-TRY-*,
// #sec-FOR-REVIEW-*) matches nothing and lands on the whole Cookbook list, and
// so do #sec-CHEFS-DRAFTS (drafts are not a category of the list) and a
// heading with no written recipe.
function landingCategory() {
  try {
    return categoryForHash(decodeURIComponent(window.location.hash));
  } catch { /* a malformed escape */ }
  return '';
}

function AppInner() {
  const [searchQuery, setSearchQuery] = useState(() => getParam('q'));
  // Name / Ingredient / All. Not in the URL: a shared ?q= link always
  // searches everything.
  const [searchMode, setSearchMode] = useState(SEARCH_MODES.ALL);
  // Which category the list shows. Owned here so it survives the list
  // unmounting behind a full recipe page.
  const [category, setCategory] = useState(landingCategory);
  // "Quickest first", for the list and for search results alike. Owned here for
  // the same reason.
  const [quickest, setQuickest] = useState(false);
  const searchBarRef = useRef(null);
  // Holds a tag search that must be applied after a back navigation lands.
  const pendingSearchRef = useRef(null);
  // Set when the view should go to its top once a back navigation lands.
  const pendingTopRef = useRef(false);
  // Bumped by the menu's "All recipes" to remount the list, which is what
  // clears the Filters sheet's choices (they are the list's own state).
  const [listEpoch, setListEpoch] = useState(0);
  // The masthead's Menu button: the site menu hands focus back to it.
  const menuButtonRef = useRef(null);
  const [toastNode, toast] = useToast();
  const [canInstall, install] = useInstallPrompt();
  const [lessonsDone, toggleLessonDone] = useLessonsDone();
  const [recentHistory, addToHistory, clearHistory] = useRecentlyViewed();
  const {
    items: listItems, addItems: addListItems, toggleItem: toggleListItem, removeItems: removeListItems, restoreItems: restoreListItems,
  } = useShoppingList();

  // A Back or Forward has landed: run the tag search that was waiting for it.
  const applyPendingSearch = useCallback(() => {
    const pending = pendingSearchRef.current;
    if (pending !== null) {
      pendingSearchRef.current = null;
      setSearchQuery(pending);
      setParam('q', pending);
    }
    if (pendingTopRef.current) {
      pendingTopRef.current = false;
      // After the browser has put back the scroll position it saved for the
      // entry just landed on, which it does once popstate has run.
      setTimeout(() => window.scrollTo({ top: 0 }), 0);
    }
  }, []);

  const {
    selectedRecipe, fullPage, aboutView, draftsView, learningView, lessonId, mealsView, startScale, overlays, tab, tabRef,
    made, handleMadeFilter, handleAllRecipes,
    openOverlay, closeOverlay, goToList, closeRecipe,
    handleViewRecipe, handleViewRelated, handleCloseModal, handleOpenFullPage,
    handleAbout, handleLearn, handleDrafts, handleMeals, handleMealRecipe, handleTab, handleMenuGo, handleMenuRecipe,
  } = useAppNavigation({ addToHistory, onLanded: applyPendingSearch });

  const listOpen = overlays.includes(LIST);
  const handleListClose = useCallback(() => { closeOverlay(LIST); }, [closeOverlay]);

  const handleSearch = useCallback((query) => {
    setSearchQuery(query);
    setParam('q', query);
  }, []);

  // Tag click leaves the recipe and searches the tag. When the close triggers a back
  // navigation the search is deferred until the pop lands, otherwise the popstate
  // handler would overwrite the URL and drop `q`. A tag is not a name or an
  // ingredient, so the mode goes back to All.
  const handleTagClick = useCallback((tag) => {
    setSearchMode(SEARCH_MODES.ALL);
    // Search lives on the Recipes tab: from a page, or from a card over
    // Pinned, go there instead of stepping Back to a view without it.
    if (fullPage || tabRef.current !== TAB_RECIPES) {
      goToList();
      handleSearch(tag);
      return;
    }
    pendingSearchRef.current = tag;
    if (!closeRecipe()) {
      pendingSearchRef.current = null;
      handleSearch(tag);
    }
  }, [closeRecipe, handleSearch, fullPage, goToList, tabRef]);

  // Called from RecipeModal's "List" button — adds scaled ingredients to shopping list.
  // The list opens on TOP of the card, so Back closes the list and leaves the card open.
  const handleAddToList = useCallback((recipeId, ingredients, scale) => {
    addListItems(recipeId, shoppingTexts(ingredients, scale));
    openOverlay(LIST);
  }, [addListItems, openOverlay]);

  // Meals, one or the week's: every recipe in each, at its own amount, through
  // the same per-recipe list as above, marked as that meal's.
  const handleAddMeals = useCallback((meals) => {
    for (const { mealId, portions } of meals) {
      for (const { recipe, scale } of portions) {
        addListItems(recipe.id, shoppingTexts(recipe.ingredients, scale), mealId);
      }
    }
    openOverlay(LIST);
  }, [addListItems, openOverlay]);
  const handleAddMeal = useCallback((portions, mealId) => {
    handleAddMeals([{ mealId, portions }]);
  }, [handleAddMeals]);

  // ---- The site menu (components/SiteMenu). A layer, like the shopping list.
  const menuOpen = overlays[overlays.length - 1] === MENU;
  const handleMenuOpen = useCallback(() => { openOverlay(MENU); }, [openOverlay]);
  const handleMenuClose = useCallback(() => { closeOverlay(MENU); }, [closeOverlay]);

  // A page or tab chosen in the menu. "All recipes" means all of them: the
  // search, the category, the filters and the order are cleared on the way.
  // "Made" clears them too, then shows every made recipe, newest first. A
  // destination already on screen closes the menu by stepping Back, so what
  // has to happen on that view waits until the Back lands (applyPendingSearch).
  const handleMenuGoTo = useCallback((dest) => {
    const all = dest === TAB_RECIPES || dest === VIEW_MADE;
    const result = handleMenuGo(dest);
    if (all) {
      setSearchMode(SEARCH_MODES.ALL);
      setCategory('');
      setQuickest(false);
      setListEpoch((n) => n + 1);
    }
    if (result === 'closing') {
      if (all) pendingSearchRef.current = '';
      pendingTopRef.current = true;
      return;
    }
    if (all) handleSearch('');
    if (result === 'closed') window.scrollTo({ top: 0 });
  }, [handleMenuGo, handleSearch]);

  // One random written Cookbook recipe, never the one already open.
  const openRecipeId = selectedRecipe?.id ?? '';
  const handleMenuSurprise = useCallback(() => {
    const recipe = pickSurprise({ exclude: openRecipeId });
    if (recipe) handleMenuRecipe(recipe);
    else closeOverlay(MENU);
  }, [openRecipeId, handleMenuRecipe, closeOverlay]);

  // Always the site home, never the page the menu was opened on. Called in
  // the tap itself: a share sheet only opens from a user gesture.
  const handleMenuShare = useCallback(() => {
    closeOverlay(MENU);
    shareLink({ title: SITE_NAME, url: `${window.location.origin}${BASE_PATH}`, toast });
  }, [closeOverlay, toast]);

  const handleMenuInstall = useCallback(() => {
    closeOverlay(MENU);
    install();
  }, [closeOverlay, install]);

  // "/" focuses the search bar when nothing is layered over the list.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/') return;
      if (overlays.length) return;
      const active = document.activeElement;
      if (active?.tagName === 'INPUT' || active?.tagName === 'TEXTAREA') return;
      e.preventDefault();
      searchBarRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [overlays]);

  const uncheckedCount = listItems.filter((it) => !it.checked).length;

  const pinnedView = tab !== TAB_RECIPES;
  // null: no meals page on screen; '': the Meals page; else a meal's id.
  const mealsOpen = mealsView !== null;
  const openMeal = mealsView ? mealById(mealsView) : null;
  // About, Learn to Cook, Chef's Drafts and Meals are none of the three tabs.
  const offTabs = aboutView || draftsView || learningView || mealsOpen;
  const navProps = { active: activeTab(tab, overlays), onTab: handleTab, listCount: uncheckedCount, offTabs };
  // The view the menu marks as current: a page of its own, or the tab showing.
  const menuCurrent = aboutView ? VIEW_ABOUT
    : (learningView && !lessonId) ? VIEW_LEARN
      : mealsView === '' ? VIEW_MEALS
        : (learningView || draftsView || mealsOpen || selectedRecipe) ? '' : (tab === TAB_RECIPES && made === MADE_ONLY) ? VIEW_MADE : tab;

  return (
    <ErrorBoundary>
      <Masthead
        nav={<TabBar placement="header" {...navProps} />}
        onMenu={handleMenuOpen}
        menuOpen={menuOpen}
        menuButtonRef={menuButtonRef}
        siteTitleIsHeading={!fullPage && !offTabs}
        slim={fullPage || pinnedView || offTabs}
        onHome={fullPage || offTabs ? goToList : undefined}
      />
      {aboutView ? (
        <ErrorBoundary key="__about__">
          <AboutPage />
        </ErrorBoundary>
      ) : draftsView ? (
        <ErrorBoundary key="__drafts__">
          <DraftsPage onViewRecipe={handleViewRecipe} />
        </ErrorBoundary>
      ) : learningView ? (
        <ErrorBoundary key={`__learning__${lessonId}`}>
          {lessonId ? (
            <LessonPage
              lessonId={lessonId}
              done={lessonsDone.has(lessonId)}
              onToggleDone={toggleLessonDone}
              onLearn={handleLearn}
              onViewRecipe={handleViewRecipe}
            />
          ) : (
            <LearningPage done={lessonsDone} onLearn={handleLearn} />
          )}
        </ErrorBoundary>
      ) : openMeal ? (
        <ErrorBoundary key={`meal-${openMeal.id}`}>
          <MealPage
            key={openMeal.id}
            meal={openMeal}
            onOpenMeals={handleMeals}
            onViewRecipe={handleMealRecipe}
            onAddToList={handleAddMeal}
            onAbout={handleAbout}
          />
        </ErrorBoundary>
      ) : mealsOpen ? (
        <ErrorBoundary key="__meals__">
          <MealsPage onOpenMeals={handleMeals} listItems={listItems} onAddMeals={handleAddMeals} />
        </ErrorBoundary>
      ) : fullPage ? (
        // Arrived here from a shared link: there is no list to lay a card over,
        // so the recipe IS the page. Same URL either way.
        <ErrorBoundary key={selectedRecipe.id}>
          <RecipePage
            recipe={selectedRecipe}
            startScale={startScale}
            onOpenMeals={handleMeals}
            onBackToList={handleAllRecipes}
            onTagClick={handleTagClick}
            onAddToList={handleAddToList}
            onViewRelated={handleViewRelated}
            onAbout={handleAbout}
            onLearn={handleLearn}
          />
        </ErrorBoundary>
      ) : (
        <>
          {pinnedView ? (
            <PinnedList onViewRecipe={handleViewRecipe} />
          ) : (
            <>
              <SearchBar
                ref={searchBarRef}
                value={searchQuery}
                onChange={handleSearch}
                mode={searchMode}
                onModeChange={setSearchMode}
              />
              <SearchModeContext.Provider value={searchMode}>
                <RecipeList
                  key={listEpoch}
                  onViewRecipe={handleViewRecipe}
                  searchQuery={searchQuery}
                  onSearch={handleSearch}
                  category={category}
                  onCategoryChange={setCategory}
                  made={made}
                  onMadeChange={handleMadeFilter}
                  onShowAll={() => handleMenuGoTo(TAB_RECIPES)}
                  quickest={quickest}
                  onQuickestChange={setQuickest}
                  recentHistory={recentHistory}
                  onClearRecent={clearHistory}
                  onOpenDrafts={handleDrafts}
                  onOpenLearning={() => handleLearn()}
                  onOpenMeals={handleMeals}
                />
              </SearchModeContext.Provider>
            </>
          )}
          <ErrorBoundary key={selectedRecipe?.id ?? '__none__'}>
            <RecipeModal
              recipe={selectedRecipe}
              onClose={handleCloseModal}
              onOpenFullPage={handleOpenFullPage}
              onTagClick={handleTagClick}
              onAddToList={handleAddToList}
              onAbout={handleAbout}
              onLearn={handleLearn}
              onViewRecipe={handleViewRelated}
            />
          </ErrorBoundary>
        </>
      )}
      <ShoppingList
        items={listItems}
        open={listOpen}
        onClose={handleListClose}
        onToggle={toggleListItem}
        onRemove={removeListItems}
        onRestore={restoreListItems}
      />
      <SiteMenu
        open={menuOpen}
        onClose={handleMenuClose}
        returnFocusRef={menuButtonRef}
        current={menuCurrent}
        onGo={handleMenuGoTo}
        onSurprise={handleMenuSurprise}
        onShare={handleMenuShare}
        canInstall={canInstall}
        onInstall={handleMenuInstall}
      />
      <TabBar placement="bottom" {...navProps} />
      {toastNode}
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <CookHistoryProvider>
      <AppInner />
    </CookHistoryProvider>
  );
}

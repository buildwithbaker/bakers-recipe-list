// Reads and writes the browser's CURRENT address and history entry for the app:
// the query string, the URLs built from it, and the overlays / page / tab
// recorded on the entry. The entry's shape and the tab and layer rules are in
// navHistory.js; the paths are in recipeRoute.js. Used by App.jsx and the
// navigation hooks (useAppNavigation, useLandingHistory).
import { resolveRecipe } from '../data/recipeIndex.js';
import { techniquesById } from '../data/techniqueIndex.js';
import {
  BASE_PATH, isLearningPath, learningPath, lessonKeyFromPath, recipePath, recipeKeyFromPath,
} from './recipeRoute.js';
import { TAB_RECIPES, entryIsPage, entryOverlays as overlaysOf, entryTab } from './navHistory.js';

export function getParam(key) {
  try { return new URLSearchParams(window.location.search).get(key) || ''; }
  catch { return ''; }
}

// The current query string with `recipe` dropped — the path carries the recipe
// now, so keeping the legacy parameter alongside it would mean two sources of
// truth in one URL. `?q=` and anything else survives untouched.
export function searchWithoutRecipe() {
  try {
    const params = new URLSearchParams(window.location.search);
    params.delete('recipe');
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  } catch { return ''; }
}

export const listUrl = () => `${BASE_PATH}${searchWithoutRecipe()}`;
export const urlForRecipe = (id) => `${recipePath(id)}${searchWithoutRecipe()}`;

// Builds a URL string from the current location with `key` set (or removed when
// falsy). Keeps the pathname: it is the route now, not decoration.
export function urlWithParam(key, value) {
  const params = new URLSearchParams(window.location.search);
  if (value) params.set(key, value); else params.delete(key);
  const qs = params.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
}

// Rewrites the current history entry. Used for search — typing must not create
// a back-button stop for every keystroke. Preserves history.state so the overlay
// stack recorded on this entry survives.
export function setParam(key, value) {
  try {
    window.history.replaceState(window.history.state, '', urlWithParam(key, value));
  } catch { /* ignore */ }
}

// The overlay stack recorded on the current history entry.
export function entryOverlays() {
  try { return overlaysOf(window.history.state); } catch { return []; }
}

// Whether the current history entry renders its recipe as a full page.
export function isPageEntry() {
  try { return entryIsPage(window.history.state); } catch { return false; }
}

// The tab recorded on the current history entry.
export function currentEntryTab() {
  try { return entryTab(window.history.state); } catch { return TAB_RECIPES; }
}

// Nothing but the recipe is mirrored into the URL, so opening or closing an
// overlay keeps the address exactly as it is — path, query and hash.
export function currentUrl() {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

// Where the app starts, read once. The path wins; `?recipe=` is the legacy form
// and is accepted by id, display name, raw pre-expansion name, or the frozen
// manifest's legacy name (resolveRecipe in recipeIndex.js), so every link ever
// shared still opens. `key` is kept alongside `id` because a key that does NOT
// resolve still has to be cleaned out of the URL.
export function initialRoute() {
  const key = recipeKeyFromPath(window.location.pathname) || getParam('recipe');
  const recipe = key ? resolveRecipe(key) : null;
  return { key, id: recipe ? recipe.id : '' };
}

// What the address says about Learn to Cook: `on` for the class page or a
// lesson, `lessonId` for the lesson ('' on the class page). Before the lessons
// had pages of their own, /learning-to-cook/#<id> was a technique's address, so
// that id after the # still names its lesson. An unknown lesson is the class page.
export function learningRoute() {
  const { pathname, hash } = window.location;
  const key = lessonKeyFromPath(pathname);
  const on = !!key || isLearningPath(pathname);
  const named = key || (on ? hash.slice(1) : '');
  return { on, lessonId: techniquesById.has(named) ? named : '' };
}

// Rewrites the current entry's address to the one learningRoute() resolved it
// to: an old #<id> link gets its lesson's path, a dead lesson path the class
// page's. Same entry, so Back is untouched.
export function settleLearningUrl() {
  const { on, lessonId } = learningRoute();
  if (!on) return;
  const path = learningPath(undefined, lessonId);
  const stale = lessonId ? window.location.pathname !== path : !isLearningPath(window.location.pathname);
  if (!stale) return;
  try {
    window.history.replaceState(window.history.state, '', `${path}${window.location.search}`);
  } catch { /* ignore */ }
}

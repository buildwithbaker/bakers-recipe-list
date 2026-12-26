// The app's URL contract: which recipe a path names, and what path a recipe gets.
//
// The path is the SOURCE OF TRUTH for the open recipe. `?recipe=` used to carry
// it, but a query string cannot be prerendered to a file, and a crawler that
// never runs JavaScript only ever sees the bytes on disk. scripts/prerender.mjs
// writes dist/r/<slug>/index.html per recipe, so the app has to read the same
// shape back. src/utils/recipeSlug.js owns the id <-> slug half of it.
//
// `?recipe=` keeps working forever - currentEntry.js resolves it on load and rewrites
// the entry to the equivalent path.
import { idToSlug, slugToId } from './recipeSlug.js';

// '/bakers-recipe-list/' in both dev and prod - Vite serves `base` in dev too.
export const BASE_PATH = import.meta.env.BASE_URL || '/';

const withTrailingSlash = (p) => (p.endsWith('/') ? p : `${p}/`);

export function recipePath(id, base = BASE_PATH) {
  return `${withTrailingSlash(base)}r/${idToSlug(id)}/`;
}

// The recipe key a pathname names, or '' when the path is the list (or anything
// else). The caller still has to resolve the key - an unknown slug returns a
// key that resolveRecipe rejects, which is what keeps a stale link on the list
// instead of 404ing it.
export function recipeKeyFromPath(pathname, base = BASE_PATH) {
  const raw = String(pathname ?? (typeof window !== 'undefined' ? window.location.pathname : ''));
  let path = raw;
  // A slug is [a-z0-9-] so nothing here needs decoding; a malformed % would
  // throw, and a throw on first paint would take the whole app down.
  try { path = decodeURIComponent(raw); } catch { /* use the raw path */ }
  const prefix = withTrailingSlash(base);
  if (!path.startsWith(prefix)) return '';
  const match = /^r\/([^/]+)\/?$/.exec(path.slice(prefix.length));
  return match ? slugToId(match[1]) : '';
}

// The About page lives at <base>/about/, a real file prerendered like a recipe
// page (scripts/prerender.mjs writes dist/about/index.html). `hash` names a
// question on it, e.g. 'photos' for the AI photo caption's link.
export function aboutPath(base = BASE_PATH, hash = '') {
  return `${withTrailingSlash(base)}about/${hash ? `#${hash}` : ''}`;
}

export function isAboutPath(pathname, base = BASE_PATH) {
  const path = String(pathname ?? '');
  const prefix = withTrailingSlash(base);
  return path.startsWith(prefix) && /^about\/?$/.test(path.slice(prefix.length));
}

// Chef's Drafts is a page of its own at <base>/drafts/, routed like About and
// prerendered the same way (dist/drafts/index.html). It is reached from a
// footer link under the Recipes list, never from the navigation.
export function draftsPath(base = BASE_PATH) {
  return `${withTrailingSlash(base)}drafts/`;
}

export function isDraftsPath(pathname, base = BASE_PATH) {
  const path = String(pathname ?? '');
  const prefix = withTrailingSlash(base);
  return path.startsWith(prefix) && /^drafts\/?$/.test(path.slice(prefix.length));
}

// Meals live at <base>/meals/ (the list of them) and <base>/meals/<id>/ (one
// meal, by its id in mealSets.json), routed and prerendered like About.
export function mealsPath(base = BASE_PATH, id = '') {
  return `${withTrailingSlash(base)}meals/${id ? `${id}/` : ''}`;
}

// What a pathname says about meals: null when it is not a meals address, ''
// for the Meals page, else the id it names (which may be no meal at all).
export function mealKeyFromPath(pathname, base = BASE_PATH) {
  const path = String(pathname ?? '');
  const prefix = withTrailingSlash(base);
  if (!path.startsWith(prefix)) return null;
  const m = /^meals(?:\/([^/]*))?\/?$/.exec(path.slice(prefix.length));
  return m ? m[1] ?? '' : null;
}

// Learn to Cook lives at <base>/learning-to-cook/, routed and prerendered
// like About (dist/learning-to-cook/index.html). Each lesson is a page of its
// own under it: /learning-to-cook/<lesson id>/.
export function learningPath(base = BASE_PATH, lessonId = '') {
  return `${withTrailingSlash(base)}learning-to-cook/${lessonId ? `${lessonId}/` : ''}`;
}

// The class page only. A lesson's page is lessonKeyFromPath.
export function isLearningPath(pathname, base = BASE_PATH) {
  const path = String(pathname ?? '');
  const prefix = withTrailingSlash(base);
  return path.startsWith(prefix) && /^learning-to-cook\/?$/.test(path.slice(prefix.length));
}

// The lesson id a pathname names, or '' when it is not a lesson's address. The
// caller still has to check that the lesson exists.
export function lessonKeyFromPath(pathname, base = BASE_PATH) {
  const path = String(pathname ?? '');
  const prefix = withTrailingSlash(base);
  if (!path.startsWith(prefix)) return '';
  return /^learning-to-cook\/([a-z0-9-]+)\/?$/.exec(path.slice(prefix.length))?.[1] ?? '';
}

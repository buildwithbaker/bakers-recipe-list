// The history rules for tabs and layers, kept free of React and of `window`
// so they are unit-tested against a fake history (navHistory.test.js).
// useAppNavigation passes window.history in.
//
// Every entry the app writes carries the same state shape:
//   { overlays: [...layer tokens], page: bool, tab: 'recipes' | 'pinned' }
// plus, only when they apply, `scale`, `made` and `fromList` (each below).
// `overlays` is the layer stack open at that entry, `page` whether the recipe
// in the path renders as a full page, `tab` which main view sits underneath.
// Back therefore pops exactly one step: a layer, a recipe, or a tab switch.

export const LIST = 'list';     // the shopping list layer
export const MENU = 'menu';     // the site menu layer (components/SiteMenu)
// Every layer the app still has. An entry written by an older build can carry
// a token that no longer exists ('about', before About became a page at
// /about/); kept, it would be an invisible layer that swallows Back and Escape.
const LAYERS = [LIST, MENU];

export const TAB_RECIPES = 'recipes';
export const TAB_PINNED = 'pinned';
export const TAB_SHOPPING = 'shopping';
const VIEW_TABS = [TAB_RECIPES, TAB_PINNED];

export const entryOverlays = (state) => (Array.isArray(state?.overlays) ? state.overlays.filter((t) => LAYERS.includes(t)) : []);
export const entryIsPage = (state) => !!state?.page;
export const entryTab = (state) => (VIEW_TABS.includes(state?.tab) ? state.tab : TAB_RECIPES);

// The amount a recipe was opened at from a meal page (MealPage), kept on its
// entry so Back, Forward and a reload bring it back. 1 everywhere else.
export const entryScale = (state) => (Number.isFinite(state?.scale) && state.scale > 0 ? state.scale : 1);

export const makeEntry = (overlays, page, tab) => ({ overlays, page: !!page, tab });

// The Recipes list's made filter: 'all', 'made' (the menu's Made list) or
// 'unmade'. It is on the entry, so Back, Forward and a reload bring it back.
export const MADE_ALL = 'all';
export const MADE_ONLY = 'made';
export const MADE_NOT = 'unmade';
export const entryMade = (state) => ([MADE_ONLY, MADE_NOT].includes(state?.made) ? state.made : MADE_ALL);

// Whether the list a full recipe page was opened from is right behind it: a
// card, then "Open full page". That is when "All recipes" can step Back, which
// keeps the reader's place in the list. Anywhere else (a shared link, a meal,
// About) the entry behind is something else, or the last one on the site.
export const entryFromList = (state) => !!state?.fromList;

/** What a layer opened over an entry has to carry along, for a reload while it is open. */
export function entryExtras(state) {
  const extras = {};
  if (entryScale(state) !== 1) extras.scale = entryScale(state);
  if (entryMade(state) !== MADE_ALL) extras.made = entryMade(state);
  return extras;
}

/** An entry with the made filter set; the plain list carries no mark. */
export function withMade(entry, made) {
  const { made: _old, ...rest } = entry;
  return made === MADE_ALL ? rest : { ...rest, made };
}

// What can be on screen under the site menu, and where a menu item can go.
// The two tab views use their tab names (TAB_RECIPES, TAB_PINNED).
export const VIEW_ABOUT = 'about';
export const VIEW_LEARN = 'learn';     // the Learn to Cook class page
export const VIEW_LESSON = 'lesson';   // one lesson: never a menu destination
export const VIEW_DRAFTS = 'drafts';
export const VIEW_RECIPE = 'recipe';
export const VIEW_MEALS = 'meals';   // the Meals page
export const VIEW_MEAL = 'meal';     // one meal's page: not a menu item
export const VIEW_MADE = 'made';     // the Recipes list, made recipes only
export const VIEW_UNMADE = 'unmade'; // the same, not made yet: a filter, not a menu item

const menuOnTop = (stack) => stack[stack.length - 1] === MENU;

/** The layer stack with the site menu taken off the top. */
export const withoutMenu = (stack) => (menuOnTop(stack) ? stack.slice(0, -1) : stack);

/**
 * What choosing a destination in the site menu does. Pure: App carries it out.
 *   close    the destination is already on screen: the menu closes by stepping
 *            Back and nothing is written
 *   replace  the menu's own entry becomes the destination's entry, so Back
 *            from there returns to where the menu was opened, never to the
 *            menu (the rule a tab tapped over the shopping list follows)
 */
export function menuGoAction({ dest, view }) {
  return { type: dest === view ? 'close' : 'replace' };
}

/**
 * Writes the entry for a view the visitor is going to. Normally a push (a real
 * Back stop). From the site menu it replaces the menu's entry instead: see
 * menuGoAction.
 */
export function enterView(history, stack, entry, url) {
  if (menuOnTop(stack)) history.replaceState(entry, '', url);
  else history.pushState(entry, '', url);
}

/** The tab the bar marks as current: Shopping while its list is the top layer. */
export function activeTab(tab, overlays) {
  return overlays[overlays.length - 1] === LIST ? TAB_SHOPPING : tab;
}

/**
 * What a tap on a tab does. Pure: App carries the action out.
 *   scrollTop  the tab is already showing: back to the top of it
 *   openList / closeList
 *   push       a new entry for the tab (a real Back stop)
 *   replace    the shopping list's entry becomes the tab's entry, so Back from
 *              the new tab returns to where the list was opened, not to the list
 */
export function tabTapAction({ tapped, tab, overlays, onRecipePage }) {
  const listOnTop = overlays[overlays.length - 1] === LIST;
  if (tapped === TAB_SHOPPING) return { type: listOnTop ? 'closeList' : 'openList' };
  if (listOnTop) return { type: 'replace', tab: tapped };
  if (onRecipePage || tapped !== tab) return { type: 'push', tab: tapped };
  return { type: 'scrollTop' };
}

/**
 * Writes the entry for a push/replace tab action; returns the new entry.
 * `action.made` is the made filter the list opens with.
 */
export function goToTab(history, action, url) {
  const entry = withMade(makeEntry([], false, action.tab), action.made ?? MADE_ALL);
  if (action.type === 'replace') history.replaceState(entry, '', url);
  else history.pushState(entry, '', url);
  return entry;
}

/**
 * Opens a layer on a new entry. Returns the new stack (unchanged if already
 * open). `extras` is entryExtras() of the entry underneath.
 */
export function pushOverlay(history, stack, token, { page, tab, url, extras = {} }) {
  if (stack.includes(token)) return stack;
  const next = [...stack, token];
  history.pushState({ ...makeEntry(next, page, tab), ...extras }, '', url);
  return next;
}

/**
 * Closes the top layer. Normally by stepping Back (the popstate handler then
 * reads the entry and finishes the close): `{ navigating: true }`. If the
 * entry's state was lost, rewrites it instead: `{ navigating: false, next }`.
 * A layer that is not on top is refused: the top layer owns Back and Escape.
 */
export function popOverlay(history, stack, token, { page, tab, url }) {
  if (stack[stack.length - 1] !== token) return { navigating: false, next: stack, refused: true };
  if (entryOverlays(history.state).length === stack.length) {
    history.back();
    return { navigating: true };
  }
  const next = stack.slice(0, -1);
  history.replaceState(makeEntry(next, page, tab), '', url);
  return { navigating: false, next };
}

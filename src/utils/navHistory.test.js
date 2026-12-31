import { describe, it, expect } from 'vitest';
import {
  LIST, MENU, TAB_PINNED, TAB_RECIPES, TAB_SHOPPING, VIEW_ABOUT, VIEW_LEARN, VIEW_RECIPE,
  activeTab, enterView, entryExtras, entryMade, entryOverlays, entryScale, entryTab, goToTab, makeEntry, menuGoAction, popOverlay, pushOverlay, withMade,
  tabTapAction, withoutMenu,
} from './navHistory.js';

// A browser history in miniature: a stack of entries and a cursor. back()
// moves the cursor and fires `onpop` synchronously, the way App's popstate
// handler would see it.
function fakeHistory(first = null, url = '/') {
  const entries = [{ state: first, url }];
  let i = 0;
  const h = {
    onpop: () => {},
    get state() { return entries[i].state; },
    get url() { return entries[i].url; },
    get length() { return entries.length; },
    get index() { return i; },
    pushState(state, _t, u) { entries.splice(i + 1); entries.push({ state, url: u }); i += 1; },
    replaceState(state, _t, u) { entries[i] = { state, url: u }; },
    back() { if (i === 0) throw new Error('left the site'); i -= 1; h.onpop(); },
  };
  return h;
}

describe('tab taps', () => {
  const at = (tab, overlays = [], onRecipePage = false) => ({ tab, overlays, onRecipePage });

  it('pushes a switch, and scrolls to the top when the tab is already showing', () => {
    expect(tabTapAction({ tapped: TAB_PINNED, ...at(TAB_RECIPES) })).toEqual({ type: 'push', tab: TAB_PINNED });
    expect(tabTapAction({ tapped: TAB_RECIPES, ...at(TAB_RECIPES) })).toEqual({ type: 'scrollTop' });
  });

  it('leaves a full recipe page for the tab with a push, even the same tab', () => {
    expect(tabTapAction({ tapped: TAB_RECIPES, ...at(TAB_RECIPES, [], true) })).toEqual({ type: 'push', tab: TAB_RECIPES });
  });

  it('opens and closes the shopping list, and marks Shopping current while it is on top', () => {
    expect(tabTapAction({ tapped: TAB_SHOPPING, ...at(TAB_PINNED) })).toEqual({ type: 'openList' });
    expect(tabTapAction({ tapped: TAB_SHOPPING, ...at(TAB_PINNED, [LIST]) })).toEqual({ type: 'closeList' });
    expect(activeTab(TAB_PINNED, [LIST])).toBe(TAB_SHOPPING);
    expect(activeTab(TAB_PINNED, [])).toBe(TAB_PINNED);
  });

  it('replaces the list entry when another tab is tapped over the list', () => {
    expect(tabTapAction({ tapped: TAB_RECIPES, ...at(TAB_PINNED, [LIST]) })).toEqual({ type: 'replace', tab: TAB_RECIPES });
  });

  it('reads an entry with no state as the Recipes tab with nothing open', () => {
    expect(entryTab(null)).toBe(TAB_RECIPES);
    expect(entryTab({ tab: 'bogus' })).toBe(TAB_RECIPES);
    expect(entryOverlays(null)).toEqual([]);
  });
});

describe('Back through tabs and layers never leaves the site', () => {
  it('Recipes -> Pinned -> Shopping -> Recipes, then Back twice', () => {
    const h = fakeHistory();
    const entry = goToTab(h, { type: 'push', tab: TAB_PINNED }, '/');
    expect(entry).toEqual(makeEntry([], false, TAB_PINNED));

    const stack = pushOverlay(h, [], LIST, { page: false, tab: TAB_PINNED, url: '/' });
    expect(stack).toEqual([LIST]);
    expect(activeTab(entryTab(h.state), entryOverlays(h.state))).toBe(TAB_SHOPPING);

    // Recipes tapped over the list: the list entry becomes Recipes.
    const action = tabTapAction({ tapped: TAB_RECIPES, tab: TAB_PINNED, overlays: stack, onRecipePage: false });
    goToTab(h, action, '/');
    expect(h.length).toBe(3);
    expect(h.state).toEqual(makeEntry([], false, TAB_RECIPES));

    h.back();
    expect(entryTab(h.state)).toBe(TAB_PINNED);
    expect(entryOverlays(h.state)).toEqual([]);
    h.back();
    expect(entryTab(h.state)).toBe(TAB_RECIPES);
    expect(h.index).toBe(0);
  });

  it('opens a layer on its own entry; Back (or Close) pops only that layer', () => {
    const h = fakeHistory(makeEntry([], false, TAB_PINNED));
    const stack = pushOverlay(h, [], LIST, { page: false, tab: TAB_PINNED, url: '/' });
    expect(h.state).toEqual(makeEntry([LIST], false, TAB_PINNED));
    expect(pushOverlay(h, stack, LIST, { page: false, tab: TAB_PINNED, url: '/' })).toBe(stack); // no double push

    let popped = false;
    h.onpop = () => { popped = true; };
    expect(popOverlay(h, stack, LIST, { page: false, tab: TAB_PINNED, url: '/' })).toEqual({ navigating: true });
    expect(popped).toBe(true);
    expect(h.state).toEqual(makeEntry([], false, TAB_PINNED));
  });

  // The shopping list is the only layer the app has now (About became a page),
  // so the rule is exercised with a second, test-only token on top of it.
  it('refuses to close a layer that is not on top', () => {
    const h = fakeHistory(makeEntry([LIST, 'upper'], false, TAB_RECIPES));
    expect(popOverlay(h, [LIST, 'upper'], LIST, { page: false, tab: TAB_RECIPES, url: '/' }).refused).toBe(true);
    expect(h.index).toBe(0);
  });

  it('closes without navigating when the entry lost its state', () => {
    const h = fakeHistory(null);
    const r = popOverlay(h, [LIST], LIST, { page: false, tab: TAB_RECIPES, url: '/' });
    expect(r).toEqual({ navigating: false, next: [] });
    expect(h.index).toBe(0);
    expect(h.state).toEqual(makeEntry([], false, TAB_RECIPES));
  });

  // An entry written while the old About sheet was open still says 'about'.
  // Read back as a layer, it would be invisible and would own Back and Escape.
  it('ignores a layer token the app no longer has', () => {
    expect(entryOverlays(makeEntry(['about'], false, TAB_RECIPES))).toEqual([]);
    expect(entryOverlays(makeEntry([LIST, 'about'], false, TAB_RECIPES))).toEqual([LIST]);
  });
});

describe('the site menu layer', () => {
  const at = { page: false, tab: TAB_RECIPES, url: '/' };

  it('opens on its own entry at the same address; Back pops only the menu', () => {
    const h = fakeHistory(makeEntry([], false, TAB_RECIPES), '/r/lasagna/');
    const stack = pushOverlay(h, [], MENU, { page: true, tab: TAB_RECIPES, url: '/r/lasagna/' });
    expect(stack).toEqual([MENU]);
    expect(h.length).toBe(2);
    expect(h.url).toBe('/r/lasagna/');
    expect(h.state).toEqual(makeEntry([MENU], true, TAB_RECIPES));
    expect(pushOverlay(h, stack, MENU, { page: true, tab: TAB_RECIPES, url: '/r/lasagna/' })).toBe(stack); // no double push

    h.back();
    expect(entryOverlays(h.state)).toEqual([]);
    expect(h.url).toBe('/r/lasagna/');
    expect(h.index).toBe(0);
  });

  it('closes from Escape or Close by stepping Back, like the shopping list', () => {
    const h = fakeHistory(makeEntry([], false, TAB_PINNED));
    const stack = pushOverlay(h, [], MENU, { ...at, tab: TAB_PINNED });
    expect(popOverlay(h, stack, MENU, { ...at, tab: TAB_PINNED })).toEqual({ navigating: true });
    expect(h.state).toEqual(makeEntry([], false, TAB_PINNED));
    expect(h.index).toBe(0);
  });

  it('closes without navigating when the entry lost its state', () => {
    const h = fakeHistory(null);
    expect(popOverlay(h, [MENU], MENU, at)).toEqual({ navigating: false, next: [] });
    expect(h.index).toBe(0);
  });

  it('is a layer an entry can carry, and never the Shopping tab', () => {
    expect(entryOverlays(makeEntry([MENU], false, TAB_RECIPES))).toEqual([MENU]);
    expect(activeTab(TAB_PINNED, [MENU])).toBe(TAB_PINNED);
    expect(withoutMenu([MENU])).toEqual([]);
    expect(withoutMenu([LIST])).toEqual([LIST]);
    const empty = [];
    expect(withoutMenu(empty)).toBe(empty);
  });

  it('closes for a destination already on screen and replaces for any other', () => {
    expect(menuGoAction({ dest: VIEW_ABOUT, view: VIEW_ABOUT })).toEqual({ type: 'close' });
    expect(menuGoAction({ dest: TAB_RECIPES, view: TAB_RECIPES })).toEqual({ type: 'close' });
    expect(menuGoAction({ dest: TAB_RECIPES, view: TAB_PINNED })).toEqual({ type: 'replace' });
    expect(menuGoAction({ dest: VIEW_LEARN, view: VIEW_RECIPE })).toEqual({ type: 'replace' });
    // A recipe page on the Recipes tab is not the list: All recipes goes there.
    expect(menuGoAction({ dest: TAB_RECIPES, view: VIEW_RECIPE })).toEqual({ type: 'replace' });
  });

  it('a destination replaces the menu entry, so Back returns to where the menu was opened', () => {
    const h = fakeHistory(makeEntry([], false, TAB_RECIPES), '/');
    const stack = pushOverlay(h, [], MENU, at);
    enterView(h, stack, makeEntry([], false, TAB_RECIPES), '/about/');
    expect(h.length).toBe(2);
    expect(h.url).toBe('/about/');
    expect(entryOverlays(h.state)).toEqual([]);

    h.back();
    expect(h.url).toBe('/');
    expect(entryOverlays(h.state)).toEqual([]);
    expect(h.index).toBe(0);
  });

  it('the same for a tab chosen in the menu (Pinned, All recipes)', () => {
    const h = fakeHistory(makeEntry([], false, TAB_RECIPES), '/about/');
    pushOverlay(h, [], MENU, { ...at, url: '/about/' });
    goToTab(h, { type: 'replace', tab: TAB_PINNED }, '/');
    expect(h.length).toBe(2);
    expect(h.state).toEqual(makeEntry([], false, TAB_PINNED));
    h.back();
    expect(h.url).toBe('/about/');
  });

  it('with no menu open a view is entered by a push, as before', () => {
    const h = fakeHistory(makeEntry([], false, TAB_RECIPES), '/');
    enterView(h, [], makeEntry([], false, TAB_RECIPES), '/about/');
    expect(h.length).toBe(2);
    enterView(h, [LIST], makeEntry([LIST], false, TAB_RECIPES), '/r/lasagna/');
    expect(h.length).toBe(3);
  });
});

describe('the amount kept on an entry', () => {
  it('is 1 unless a sane one was recorded', () => {
    expect(entryScale({ scale: 1.5 })).toBe(1.5);
    for (const state of [null, {}, { scale: 0 }, { scale: -2 }, { scale: 'x' }, { scale: Infinity }]) {
      expect(entryScale(state)).toBe(1);
    }
  });
});

describe('what else an entry can carry', () => {
  it('reads the made filter, and only a known one', () => {
    expect(entryMade({ made: 'made' })).toBe('made');
    expect(entryMade({ made: 'unmade' })).toBe('unmade');
    expect(entryMade({ made: 'junk' })).toBe('all');
    expect(entryMade(null)).toBe('all');
  });

  it('marks an entry only when there is a filter', () => {
    const plain = makeEntry([], false, TAB_RECIPES);
    expect(withMade(plain, 'made')).toEqual({ ...plain, made: 'made' });
    expect(withMade({ ...plain, made: 'made' }, 'all')).toEqual(plain);
  });

  it('a layer carries the amount and the made filter of the entry under it', () => {
    const under = { ...makeEntry([], true, TAB_RECIPES), scale: 1.5, made: 'made' };
    const h = fakeHistory(under, '/r/lasagna/');
    pushOverlay(h, [], LIST, { page: true, tab: TAB_RECIPES, url: '/r/lasagna/', extras: entryExtras(h.state) });
    expect(h.state).toEqual({ ...under, overlays: [LIST] });
    expect(entryExtras(makeEntry([], true, TAB_RECIPES))).toEqual({});
  });

  it('opens a tab with the made filter it is asked for', () => {
    const h = fakeHistory(makeEntry([], false, TAB_PINNED));
    expect(goToTab(h, { type: 'push', tab: TAB_RECIPES, made: 'made' }, '/').made).toBe('made');
    expect('made' in goToTab(h, { type: 'push', tab: TAB_RECIPES }, '/')).toBe(false);
  });
});

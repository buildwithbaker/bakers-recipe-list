# Baker's Recipe List — Architecture Reference

Deep reference for how Baker's Recipe List is built, how it runs, and how to
extend it. Pairs with the root [`CLAUDE.md`](../../CLAUDE.md) (build/deploy/
do-not-touch quick rules) and [`AGENTS.md`](../../AGENTS.md) (how an AI edits
this repo, and the verification traps in it). Last rewritten 2026-09-09;
list and navigation sections updated for the 2026-09 redesign.

---

## 1. What it is

A static React (Vite) app for browsing a personal cookbook, with automatic
per-recipe macro estimates, and **one real HTML file per recipe on disk** so
shared links get a proper preview.

The site is the **Cookbook only**. The To Try and For Review collections were
removed on 2026-10-02; they are archived outside the repo and in git history at
`d58c4db`.

- **Live:** https://buildwithbaker.github.io/bakers-recipe-list/
- A Build with Baker product. MIT-licensed code; recipe content is the author's own.

The record count is **not written down here on purpose**. It lives in exactly
one place, `src/data/recordCount.js` (`EXPECTED_RECORDS`), which the integrity
tests assert against. A number restated in prose rots silently; read it from
there.

Features: one search (names, ingredients, tags; Name / Ingredient / All) · the Cookbook narrowed by
category chips (§3a) · a recipe card *and* a full page for every recipe, on
one URL · serving scaler · USDA macro estimates · shopping list · cook log ·
pinned + recently viewed · print · cook mode (screen wake lock) · meals (a
page per meal, §7) · Learn to Cook, a class of five lessons (§13a) · prerendered per-recipe pages with Open Graph metadata, `Recipe`
JSON-LD, and a no-JavaScript fallback. Light theme only, by decision; the
colours are role-named tokens so a dark block could be added later.

---

## 2. Tech stack

| Layer | Choice |
|---|---|
| Build | [Vite](https://vitejs.dev/) 8 (+ `vite-plugin-pwa`) |
| UI | [React](https://react.dev/) 19 |
| Styling | CSS Modules per component; design tokens in `src/styles/tokens.css`; base + print rules in `src/styles/globals.css` |
| Type | Young Serif (headings, self-hosted via `@fontsource/young-serif`, precached) + the system sans stack |
| Data | static `src/data/recipes.json`, bundled at build |
| Nutrition | pinned USDA FoodData Central data in `src/data/nutrition/`, loaded on demand (§11); no API call at runtime |
| Hosting | GitHub Pages via Actions |
| Node | 22 (see `.nvmrc`) |

`vite.config.js` sets `base: '/bakers-recipe-list/'` to match the Pages project
path. **It must stay that** — every asset URL and the whole routing model derive
from it.

---

## 3. Routing — the path is the source of truth

**`/bakers-recipe-list/r/<slug>/` names exactly one recipe, and nothing else.**
This is the single most important change from the app's original design and the
thing most likely to surprise you if you last read the old docs.

`src/utils/recipeRoute.js` owns it:

| export | does |
|---|---|
| `BASE_PATH` | `import.meta.env.BASE_URL` — `/bakers-recipe-list/` in dev *and* prod |
| `recipePath(id)` | id → `/bakers-recipe-list/r/<slug>/` |
| `recipeKeyFromPath(pathname)` | pathname → recipe key, or `''` when it is not a recipe route |
| `aboutPath(base, hash)` / `isAboutPath(pathname)` | the About page at `/bakers-recipe-list/about/` |
| `draftsPath(base)` / `isDraftsPath(pathname)` | the Chef's Drafts page at `/bakers-recipe-list/drafts/` |
| `learningPath(base, id)` / `isLearningPath(pathname)` / `lessonKeyFromPath(pathname)` | Learn to Cook at `/bakers-recipe-list/learning-to-cook/`, and one lesson under it |
| `mealsPath(base, id)` / `mealKeyFromPath(pathname)` | the Meals page at `/bakers-recipe-list/meals/` and one meal at `/meals/<id>/` (§7) |

`useAppNavigation` (`src/hooks/`, called once, by `App.jsx`) reads the path on first paint and on every `popstate`, resolves it
through `resolveRecipe`, and renders. Opening a recipe from the list is a real
`pushState` to its path, so Back pops the recipe for free.

### `?recipe=` is legacy and works forever

Old shared links carry `?recipe=<key>`. On load, `useAppNavigation` resolves that key and
`replaceState`s to the equivalent `/r/<slug>/`, preserving `?q=`. A key that
resolves to nothing leaves the visitor on the list with the URL cleaned, rather
than showing them an error. **Do not remove this path.** Links live in other
people's messages forever.

### The overlay model, and what is NOT in it

Only the dismissable *layers* (the shopping list, token `list`, and the site
menu, token `menu`) live in
`history.state.overlays`. The sections drawer that used to share it was
removed in the 2026-09 redesign (category chips replaced it), and the About
sheet became a page at `/about/`; `entryOverlays` drops the retired `about`
token from old entries. The recipe is not in it: the recipe is in the URL.

Each history entry also carries `state.page`, a boolean saying whether the
recipe on that entry renders as a modal or as a full page, and `state.tab`,
the main view underneath (`recipes` or `pinned`). That is what makes Back,
Forward **and reload** all restore what was actually on screen.

An entry carries three more marks, only when they apply (`navHistory.js`):
`scale` (the amount a meal opened the recipe at), `made` (the Recipes list's
made filter, below) and `fromList` (a full page that began as a card, so the
list is the entry right behind it). A layer copies the first two from the entry
under it (`entryExtras`), so a reload with the shopping list open loses nothing.

**"All recipes"** on a full recipe page steps Back only when the entry says
`fromList`, which keeps the reader's place in the list. Anywhere else (a shared
link, a meal, another recipe) it *pushes* the list, so Back from there returns
to the recipe instead of leaving the site.

### Tabs (2026-09 mobile navigation)

Three destinations: **Recipes** (the list), **Pinned** (`PinnedList`, every
pinned recipe as cards) and **Shopping** (opens the shopping list layer, and
shows as the current tab while it is on top). `TabBar` is a fixed bottom bar
below 720px and sits in the masthead above it; App renders it twice and CSS
shows one, because the sticky masthead is its own stacking context and a bar
inside it could not rise above the shopping list's scrim. Anything that
should hide the phone bar (the recipe modal, the Filters sheet, the site menu) marks
itself `data-hides-tabbar`; `globals.css` also zeroes `--tabbar-space` then.

On About, Learn to Cook, Chef's Drafts and Meals **no tab is marked current**:
those pages are none of the three. App passes `offTabs` and `currentTab` in
`TabBar.jsx` drops the mark (no `aria-current`, so no current styling) on both
bars. Shopping is still marked while its list is open over one of them. The
tabs themselves and what a tap does are unchanged.

A tab switch pushes an entry, only from the tap. A tap on the current tab
scrolls to the top (this replaced the back-to-top button). A tab tapped over
the shopping list *replaces* the list's entry, so Back from the new tab goes to
where the list was opened. The decisions and the entry shape live in
`src/utils/navHistory.js`, which takes `history` as an argument and is tested
against a fake history in `navHistory.test.js`.

The masthead is two siblings: a sticky row (the Menu button, the wordmark,
the header tabs) and a foot (tagline, the search-box overlap, the double rule) that
scrolls away. `--masthead-stuck` is the row's height; `RecipePage` pins its
bar there and `scroll-padding-top` keeps anchor jumps clear of it.

### The site menu (2026-12)

A **Menu** button (an icon and the word "Menu") sits on the left of the
masthead on a phone and on a desktop. It opens `SiteMenu`, a sheet from the
left edge that lists every page that is not a tab. The masthead no longer
carries an (i) or a share icon: About and "Share this site" live in the menu.

What it lists is fixed in `SiteMenu.jsx` (`menuGroups`), in this order:

| Group | Items |
|---|---|
| Browse | All recipes; Surprise me; Meals |
| Learn | Learn to Cook |
| My kitchen | Pinned; Made |
| This site | About; Share this site; Install the app |

Only pages that exist. Left out on purpose: Chef's Drafts, the shopping list
(a tab), recently viewed, search and the categories. The footer links under
the Recipes list are unchanged.

- **All recipes** lands on the Recipes tab and clears the search, the category
  and the Filters sheet (App remounts `RecipeList` to drop the filters).
- **Made** is the Recipes list with its made filter on, newest first, with the
  date last made in each card's Made pill (`utils/cookDates.js`). The filter is
  on the history entry (`state.made`, `withMade`), so Back from it returns to
  where the menu was opened and a reload keeps it. The Filters sheet's Made
  choice is the same state and rewrites the entry in place. `viewNow` names a
  filtered list `VIEW_MADE` / `VIEW_UNMADE`, so "All recipes" from it is a real
  move. A Chef's Draft marked made is in it too, with its draft pill, and gets
  a Chef's Drafts chip there: the one place the list shows a draft.
- **Surprise me** opens one random recipe from `SURPRISE_POOL`
  (`utils/surpriseRecipe.js`: written Cookbook recipes, so never a placeholder
  and never a Chef's Draft), never the recipe already open. Over a list it is
  a card; from any other page it is a full page.
- **Share this site** is the old masthead share: `shareLink` with the site
  home, never the current page.
- **Install the app** shows only while the browser is offering an install
  prompt (`hooks/useInstallPrompt.js`, the `beforeinstallprompt` event). Safari
  and Firefox never offer one, so it never shows there.

It is a modal dialog built like the shopping list: focus moves in and is
trapped, Escape, the scrim or Close shuts it, focus returns to the Menu
button, and it marks itself `data-hides-tabbar`. It is also a history layer:
opening pushes an entry at the same address, so Back closes it without
leaving the page. Choosing a destination does **not** push on top of that
entry: the menu's entry *becomes* the destination's (`enterView` in
`navHistory.js`, the same rule as a tab tapped over the shopping list), so
Back from the destination returns to where the menu was opened. A destination
already on screen only closes the menu (`menuGoAction`) and scrolls to the top.

### The Chef's Drafts page

Chef's Drafts (`section: "CHEFS DRAFTS"`, `isDraft` in `sections.js`) are
recipes built but not cooked yet, kept for Adam's own reference. They are **not
part of the Cookbook**: `catalog.js` `ROWS` leaves them out, so the list, its
chips and counts and the Filters sheet never show one (except the made filter,
once a draft has been cooked), and
`recipeIndex.js` `cookbookRecipes` is the Cookbook without them. Search is the exception: it finds drafts too (see §3a), each card
wearing its draft pill. Recently viewed skips them; Pinned, the shopping list and the cook
log keep a draft Adam put there.

`/drafts/` (`DraftsPage`, listing `DRAFT_ROWS`) is routed exactly like About:
a push in, Back out, a list entry put behind a direct load, and a prerendered
file (`noindex`, never in the sitemap). The only way in from the UI is a small
muted footer link after the last category on the Recipes tab. A draft opened
there opens as a full page, so Back returns to `/drafts/`. A draft's own page
still works by path and by `?recipe=`, labelled `DRAFT_LABEL`. Once it is marked
made on this device, its card, page and photo caption say only that it is a
draft (`draftLabel`, `photoCaptionFor`), never "not cooked yet".

Graduating a draft into the Cookbook is a one-field change to its `section`;
`isDraft` is the only test any surface uses. (Plus `added`, the go-live date,
which the validator requires on every new Cookbook recipe; `AGENTS.md`.)

Below the drafts, **Planned** (2026-10-31) lists every coming-soon placeholder
by name (`PLANNED_ROWS` in `catalog.js`), grouped by category. It is the one
place they show: the Cookbook list does not count them. A planned card is
plain text, not a link: a blank has no page of its own. The prerendered
`/drafts/` carries the same list in its `<noscript>`, names only.

### The Meals pages

`/meals/` (`MealsPage`) and `/meals/<id>/` (`MealPage`) are routed like Chef's
Drafts: a push in, Back out, a list entry put behind a direct load, and a
prerendered file each (in the sitemap). `useAppNavigation` holds them as one
value, `mealsView`: `null` (no meals page), `''` (the Meals page) or a meal's
id. An id that is no meal shows the Meals page at its own address. Ways in: the
site menu's Meals item (current on the Meals page only), the Meals shelf on the
home list, "Make it a meal" on a recipe page, and a shared link. What the pages
do is §7.

A recipe opened from a meal is a full page at the meal's amount. The amount is
on the history entry (`state.scale`, read by `entryScale`), never in the
address: Back, Forward and a reload keep it, and a shared recipe link is always
the recipe as written. `RecipeView` takes it as `startScale`; it can sit between
the scaler's steps, and the buttons move to the next step from there.

### The About page

`/about/` is the one route besides the list and the recipes. Going there is a
push, so Back returns to whatever was on screen (list, tab, card or page); a
direct load is a real prerendered file. `AboutPage` renders the copy in
`aboutCopy.js`, which `prerender.mjs` imports for the head and `<noscript>`, so
the words live in one place. The AI photo caption on every AI recipe photo
links to `about/#photos`. The way in from the UI is the site menu's About
item, marked current while About is showing; every way in leaves an in-site
entry behind (an in-app push, or the list entry put behind a direct load).

### Learn to Cook: a class page and a page per lesson

`/learning-to-cook/` (`LearningPage`) lists each class with its lessons in
order; `/learning-to-cook/<id>/` (`LessonPage`) is one lesson. Both are routed
like About: a push in, Back out, the recipe list put behind a direct load, a
prerendered file for each. In `useAppNavigation` they share `learningView`;
`lessonId` is `''` on the class page. A recipe opened from a lesson opens as a
full page, so Back returns to the lesson. On a lesson the site menu's Learn to
Cook item is not marked current, and choosing it goes to the class page.

**Old addresses keep working.** Before the lessons had pages, a technique's
address was `/learning-to-cook/#<id>`. `learningRoute()` in `currentEntry.js`
still reads that id as its lesson and `settleLearningUrl()` rewrites the address
on the same entry. A lesson path that names nothing shows the class page. The
class page's `<noscript>` keeps the ids as anchors, for a visitor with
JavaScript off. **Never change a lesson's id once it has been live.**

### Modal vs page: one route, two frames

| arrived by | renders |
|---|---|
| clicking from the list | `RecipeModal` over the list |
| landing on `/r/<slug>/` directly | `RecipePage`, a full page |
| "Open full page" in the modal header | same URL, `replaceState` to `page: true` |

Both render **`RecipeView`**, which owns the entire recipe body plus Share,
Print and cook mode. There is deliberately no second renderer: a card and its
page drift apart the moment they are two components.

Both frames give `RecipeView` a sticky bar (at most 56px, so the modal's Close
is always on screen at 390px) and put their own controls in it: the page's
"All recipes", the modal's "Open full page" and Close. A photo shows beside the
title only when one exists; there is no placeholder hero. On a phone the photo
is on top at 16:9 and the category and tags come after the actions
(`hooks/useNarrow.js` moves them in the page, so Tab order matches the screen):
the name and Start cook mode are on the first 390x844 screen of every recipe. The modal returns
focus to the card that opened it when it closes.

On a wide frame (760px and up) the ingredients sit beside the method. The
ingredient box is as tall as its list: it has no scrollbar of its own and is
not pinned, so the page (or the modal) scrolls as one.

---

## 3a. The browsing model — categories

`sections.js` is where a record is filed. `src/data/headings.js` says which
**heading** shows it (`SECTION_HEADING`, hand-written), and `catalog.js` builds
the browsing model on that. The code calls a heading a **category**. Several
sections can share one heading. `catalog.test.js` holds the approved list and
fails if a section is added without a heading, or a heading is declared that no
section uses.

The headings go by course (Adam, 2026-12-25), in this order:

| Heading | Sections |
|---|---|
| Breakfast | BREAKFAST |
| Mains | SLOW COOKER, AMERICAN, MEXICAN, ASIAN, INDIAN, ITALIAN, GREEK, MIDDLE EASTERN |
| Soups and Stews | SOUPS |
| Sandwiches | SANDWICHES |
| Sides | SIDES |
| Snacks | SNACKS |
| Desserts | DESSERTS |
| Smoothies | SMOOTHIES |
| Breads and Doughs | DOUGHS, BREAD |
| Seasonings and Marinades | SEASONINGS, MARINADES |
| Thanksgiving | THANKSGIVING |

- A heading with no written recipe does not show: no chip, no group, and an old
  link to it lands on the whole list.
- Mains is one list with no sub-headings. Its rows run in `SECTIONS` order.
- **Cuisine and slow cooker are tags, not headings.** `autoTags.js` derives them
  from the stored `category`, which a heading change never touches, so search,
  the recipe page's pills and the Filters sheet still find a main by cuisine.

The list shows the Cookbook (`LISTED_ROWS`); category chips narrow it and the
Filters sheet (pinned only, made, the 24 most-used tags plus every cuisine tag
with a listed recipe, `CUISINE_TAGS` in `autoTags.js`) narrows further. **Every chip's
count is counted from the rows that chip would show**, after the filters, so a
number never promises rows the list does not have. A search
(`src/utils/search.js`) ignores the chips and the filters and returns one flat
list of matching cards.

**Search.** `SearchResults` searches `ROWS` and then `DRAFT_ROWS`, so Chef's
Drafts are findable and come last, each with its draft pill; coming-soon
placeholders never are. A Name / Ingredient / All toggle under the box picks
what the query is matched against. The toggle is rendered only while the box
has text; with an empty box it is not in the page and takes no space, and the
mode it was left on is kept. The mode lives in `App.jsx` beside the
query, defaults to All, goes back to All when a tag is clicked (a tag search),
and stays out of the URL: `?q=` alone is mirrored, so a shared link searches
everything. `App` provides the mode through `SearchModeContext`
(`components/SearchResults/searchModeContext.js`) rather than through
`RecipeList`'s props.

- **All** is a substring match (case- and accent-insensitive) across the name,
  every ingredient line, the effective tags (manual + auto), the source and the
  category label. A tag's hyphens also read as spaces, so `slow cooker` finds
  `#slow-cooker`.
- **Name** is the same substring match on the name alone.
- **Ingredient** matches `type: "item"` lines only, on whole words:
  plural-tolerant both ways (`tomato` ⇄ `tomatoes`, `berry` ⇄ `berries`), with
  a multi-word query matched as a phrase (`red onion`). A match followed
  straight away by `powder` or `salt` does not count unless the query has that
  word: `onion` skips `onion powder` and `onion salt`, `onion powder` finds it,
  and `garlic` still finds `4 cloves garlic` on a line beside a `garlic powder`
  line.

Each result card gets a `matchedLine` saying why it matched: the first
matching ingredient line, `tag #x`, `source: x` or `category: x`; a name hit
has none (`matchRecipe` / `searchMatches`).

**Coming-soon placeholders are never listed**, and the category headers do
not count them (the "N more planned" text was removed on 2026-12-24). The
Chef's Drafts page names them under "Planned" (§3). They still have a URL and
still open in the app if someone has one; they just are not browsable.

**Quickest first** (`utils/totalTime.js`) is one switch, off by default, owned by
`App.jsx` and shown twice: beside Filters on the list and beside the result
count in search. The time is prep + cooking + `waitTime`, so a dish that
marinates overnight is not quick. Rows with no time go last, Chef's Drafts
after those. On the list it replaces the headings with one run of cards that
name their category; with a category chosen, the heading stays and the order
applies inside it. It is not in the URL and not saved.

**Category colour.** Each category owns one colour of its own (`HEADINGS[].color`).
Its 13% and 30% tints are mixed in JavaScript (`src/utils/colour.js`) and
passed as `--cc`, `--cc-soft` and `--cc-mid` via `categoryStyle()`, not with
CSS `color-mix()`: iOS before 16.2 lacks it, and a custom property holding an
unsupported value goes invalid instead of falling back. `contrast.test.js`
measures every category colour against the surface, under white text and on
its own tint.

**Pinned, Recently viewed and Meals** shelves show on the unfiltered list only.
The Meals shelf (`MealShelf`) is one short row that scrolls sideways on a phone.

The category is not persisted. An old `#sec-<SECTION>` link from the retired
drawer lands on the heading that section now shows under (`categoryForHash` in
`catalog.js`), so `#sec-MEXICAN` opens Mains; one for a removed To Try or For
Review section (`#sec-TO-TRY-*`, `#sec-FOR-REVIEW-*`) matches nothing and lands
on the whole list.

---

## 4. Identity: `id` is canonical, `name` is an alias

**`recipe.name` is NOT the canonical key.** Older docs said it was; that is
wrong and was the source of real bugs.

- **`id`** is frozen and permanent. It was a slug of the name *at assignment
  time*, and is never recomputed. It keys state (`madeSet`, `pinnedSet`, cook
  log, shopping list, recently viewed), `?recipe=` links, and the URL path.
- **`name`** is an alias layer. Names stay resolvable forever so no stored entry
  or shared link ever dies, but they are not identity.
- **`src/data/recipes.ids.json`** is the frozen `{id: nameAtAssignment}`
  manifest plus a `renamed` allowlist. `scripts/validate-recipes.mjs` enforces
  that an id never disappears, every record is listed, and a rename is declared
  rather than hidden by editing the manifest.
- Its **`removed`** map (`{ id: { to, note, versions? } }`) is the one way a
  record leaves the catalog. The id keeps its `ids` entry; `to` names a live
  successor (never another removed id) or is `null`. A removed id, the
  `<id>::vN` keys it had if it displayed as versions, and its legacy name
  resolve to the successor; a removed id also keeps its `renamed` exemption; `rekeyRemovedState`
  in `stateMigration.js` moves saved state onto it at load; prerender writes a
  redirect page for its old URLs. Rule and steps: `AGENTS.md`, "Removing a recipe".

`src/data/recipeIndex.js` builds the lookups once at module load:

```
rawRecipes          the stored catalog, file order
displayRecipes      every row the app renders: one per record
displayedBySection  display rows grouped by section key
recipesById         id → row
recipesByName       name → row; the alias layer, seeded in ascending precedence:
                      legacy manifest names, then current names (which win)
resolveRecipe(key)  THE resolution entry point: id first, then a removed id (-> its
                      successor, or null), then any name alias
```

Everything that turns a stored string back into a recipe goes through
`resolveRecipe`. Do not re-derive lookups in a component.

### Versioned rows (removed records only)

Until 2026-10-02, For Review records with "Version N" markers were expanded
into one row per version with a derived id `parent::v1`, `parent::v2`. That
collection was removed and nothing expands any more: every record is one row,
and `recipes.integrity.test.js` fails on a "Version N" marker. The `::vN` keys
survive only for the removed records, whose `versions` count keeps their old
links and saved state resolving.

### The `::` ↔ `--` slug transform

`src/utils/recipeSlug.js` is the one place this lives. It still matters for the
redirect pages of removed versioned records (`/r/parent--v2/`).

A colon is legal in a URL but **illegal in a Windows filename**, so
`mkdir dist/r/parent::v1` fails locally while succeeding in CI — a build that
breaks only on one machine. The path segment therefore uses `--`:

```
idToSlug('chili::v2')   →  'chili--v2'
slugToId('chili--v2')   →  'chili::v2'
```

Safe because the authored id pattern is `^[a-z0-9-]+$` and no record contains a
double dash, so `--` can only ever have come from a `::`. That invariant is
asserted in `recipes.integrity.test.js` ("no authored id containing a double
dash"). **Do not relax it.**

`recipeSlug.js` and `recipeRoute.js` are also the only two files allowed to say
"slug" — see §11.

---

## 5. The prerender pipeline

`npm run build` is `vite build && node scripts/prerender.mjs`.

### Why it exists

Link-preview crawlers — iMessage, Slack, Facebook, Discord, X — **do not execute
JavaScript**. They fetch the URL, parse the bytes the server returned, and stop.
A single-page app serving one `index.html` therefore gives every shared recipe
the *same* generic preview no matter what React writes into the head at runtime.
The only fix on static hosting is to have the right HTML already on disk before
anyone clicks.

### What it writes

For every **non-blank** display row, `dist/r/<slug>/index.html`: the built shell
with its site-level `<title>` and description stripped, and per-recipe
`<title>`, canonical link, description, Open Graph and Twitter tags, and a
`Recipe` JSON-LD block injected into the head. For every recipe with a photo
in `src/photos/`, `dist/og/<id>.jpg` (§13). Plus `dist/sitemap.xml`,
`dist/about/index.html` (the About page, also in the sitemap),
`dist/learning-to-cook/index.html` and one `dist/learning-to-cook/<id>/index.html`
per lesson (the whole lesson in `<noscript>`, all in the sitemap),
`dist/drafts/index.html` (Chef's Drafts, `noindex`; drafts' own pages are
written but left out of the sitemap),
`dist/meals/index.html` and `dist/meals/<id>/index.html` (§7, in the sitemap)
with `dist/og/meals/<id>.jpg`, the meal's collage at 1200x630,
`dist/robots.txt`, and `dist/404.html` (the shell, so an unknown path lands on
the app; Pages returns a real 404 for it, which is correct).

Blank "coming soon" records get no file — publishing them would be thin content
and a dead link for anyone they were shared with. They still open in the app.

**Only the HEAD is prerendered.** The body is the `<noscript>` fallback plus an
empty `<div id="root">`. This is not a server-rendering setup and should not be
mistaken for one.

Absolute URLs in `og:image` and `og:url` are mandatory — nothing obliges a
crawler to resolve a relative one, and that is the most common preview failure.

### `vite.config.js` is deliberately untouched by this

VitePWA builds its precache manifest during `vite build`, which runs **before**
prerender, so `dist/r/` can never enter it. That is intentional; see §9.

---

## 6. The `<noscript>` fallback

Head metadata serves crawlers that read meta tags, and Google renders
JavaScript. Neither helps a visitor with JavaScript off, or a crawler that does
not render — they got a blank page.

So each prerendered file also carries the recipe as plain semantic HTML inside
`<noscript>`, injected **before** `<div id="root">`: an `h1`, the description,
the ingredients, the numbered method, and the recipe's meal-set members as **real
anchors** to their `/r/<slug>/` URLs.

The meal-set links come from the same `src/data/mealSets.json` the app reads
(§7). Never write a second list in the script.

The anchors matter as much as the recipe text: without them the prerendered
pages are orphans with no path between them. With them, the same fallback that
serves a person with JavaScript off gives a non-rendering crawler a graph to
walk.

Cost: about 0.32 MB across the prerendered set, roughly a quarter of that HTML.

### The `innerText` caveat — accepted, do not "fix" it

With scripting enabled the HTML parser leaves the `<noscript>` contents as a
**single raw text node with no element children**. It generates no boxes
(`offsetHeight` 0, no client rects), contributes nothing to the accessibility
tree, and is not inside `[data-print-modal]` so print hides it too.

**But `document.body.innerText` does include that text**, because Chrome's
`innerText` walks the node. This is known, understood and accepted:

- What is exposed is the same recipe content already on the page. Nothing
  private.
- Every alternative is worse. A JS-hidden `<div>` flashes before hydration and
  *does* sit in the accessibility tree — trading a theoretical exposure for a
  real regression.

`<noscript>` is the correct mechanism. If you are reading this because you just
found the `innerText` behaviour and want to fix it: don't.

---

## 7. Meals (meal sets, "Make it a meal")

Hand-picked "goes with" groups, in `src/data/mealSets.json`: an array of
`{ id, name, recipes: [recipe id, ...], perPerson?, note? }`. The id is the meal's address. This replaced the ingredient-overlap
"More like this" list (removed with `relatedRecipes.js`).

- **Symmetric by construction.** Every recipe in a set links to every other
  member. A recipe may be in several sets; its page then shows one block per set.
  A recipe in no set shows nothing.
- **`src/utils/mealSets.js`** reads the file: `mealBlocksFor(id)` (the other
  members, set order), `linkTargetsFor(id)` and `linkIngredientText` (below).
- **Validated at build** by `scripts/validate-recipes.mjs` (tests in
  `validateRecipes.test.js`): a set id must be unique and kebab-case, a set needs
  at least 2 recipes, no repeated recipe id in a set, and every member must exist
  in `recipes.json`, not be `is_blank` and not be a Chef's Draft (a meal is
  cooked recipes only). `note` is optional, up to 400 characters. `perPerson` is
  optional, `{ recipe id: n }`: how many pieces one person gets, for a recipe
  whose yield is counted in pieces (two rolls). The id must be a member, `n` a
  whole number from 1 to 6. Any other field is an error. Failures are errors, never skipped.
- **`MealSets`** (components/MealSets) renders it on the **full page only**, in
  RecipePage's footer slot: h2 "Make it a meal" (a link to the meal's page), the line "<set name> · N recipes
  made to go together", then the other members as `RecipeCard` (`showCategory`),
  real `<a href>` links. The modal does not show it.
- **Ingredient-line links** (RecipeView, page and modal): an ingredient whose text
  contains the exact name of another recipe in one of the current recipe's sets
  (case-insensitive, whole word) shows that name as a link. Display only: the
  ingredient data, shopping list, macro parsing and PDF card are untouched.
- **Prerender** writes the same blocks into each page's `<noscript>` as real
  anchors under "Make it a meal".

To add a set, add an entry to `mealSets.json` and run `npm run validate:recipes`.

### A meal's page

`MealPage` works everything out from the recipes. Four pure modules do it, each
with its own tests and none importing JSON, so `prerender.mjs` can run them:

| module | does |
|---|---|
| `utils/mealServings.js` | how much of each recipe serves N people |
| `utils/mealPlan.js` | what to start first |
| `utils/mealPlate.js` | nutrition for one plate |
| `utils/mealCollage.js` | the photo collage's layout, for the page and the preview image |

**Servings.** One control. Only an authored count (`recipeYield`) is used, never
the estimate from a recipe's category.

- A counted recipe scales to exactly N. One counted in pieces (rolls, egg
  halves) is one piece each, or as many as the meal's `perPerson` says; the
  servings line, the shopping list, the recipe opened from the meal and the
  plate all use that number (`eachOf`). It never goes under a quarter of the recipe, the
  least the recipe page offers. When the amount needed is within 10% of the
  recipe, a recipe counted in pieces or with an "about" yield is left as
  written, and pieces then read "30 rolls, about 2 each". The plate still counts
  the `perPerson` number (2 rolls), whatever the servings.
- A `batch` recipe is made in whole pans, rounded up.
- A recipe with no count is made once, as written, and the page says so.
- It starts at the first recipe counted in servings and stops at four times that
  (sooner if a pan recipe would pass four pans). The number is kept for the
  session (`brl_meal_servings`), so Back from a recipe does not lose it.
  `ServingsControl` is the control, here and on a ticked card below.

**Shopping list.** The button puts every ingredient of every recipe on the
existing list through the same `addListItems`, one recipe at a time. Each line
keeps the `meal` id it came from (none from a recipe's own page), and adding
again replaces only lines with the same recipe and the same source. So two meals
that share a recipe each keep their own amounts. Amounts are not added up.

On the list a dinner is one group, headed by its name, with its recipes under
it; a recipe added from its own page is a group by itself. Every heading has a
Remove. Remove, Remove checked and Clear all offer Undo in the toast until the
list closes. Adding again keeps the check mark on a line whose text is the same.
A line that is only water is never added. The rules are `utils/shoppingLines.js`.

**This week** (2026-12, `MealsPage`). A weeknight dinner's card has a tick box
and, once ticked, the servings control; a bar counts the ticks and its button
puts every ticked dinner on the list (`handleAddMeals`, the same path as one
meal). A pile for the week, no days. Every meal can be ticked except
`NOT_WEEKLY` in `utils/weekPicks.js`.

- Kept on the device as `brl_week_picks`, `{ mealId: people }`. Read through
  `readWeek`, which skips meals that are gone and numbers that are not a count.
  `weekPicks.js` also owns the session number, so a ticked dinner and its own
  page always show the same servings.
- Unticking never touches the shopping list. The card compares the meal's lines
  on the list with what it would add now and says: on the list, other amounts,
  or not ticked but still on the list (that one is also read out).
- The bar is sticky, not fixed: it rests under the last card at the end of the
  page, sits on the phone tab bar, and hides with it under `data-hides-tabbar`.
- None of it prints, and the prerendered page does not have it (it needs
  JavaScript). The fridge times are FoodSafety.gov's cold storage chart.

**The plan** is counted back from "ready to eat" out of `prepTime`, `cookTime`,
`waitTime` and `waitLabel`:

1. A wait of 8 hours or more, or a recipe of 12 hours in all, goes before the
   day (48 hours: at least 2 days before).
2. The rest is placed so each recipe is ready when you eat. Hands-on time is
   lined up one recipe at a time, latest first, so a recipe may be got ready
   early and never late. Start times round to 5 minutes, away from the meal.
3. A wait sits before the cooking when the label says "first" or the steps show
   it (nothing is heated up to the wait, something is after it); otherwise the
   recipe is one block.
4. A drain or soak the steps state, longer than the recipe's whole time, is added.
5. "Do ahead if you like" quotes the recipe's own sentence, for recipes tagged
   `#make-ahead` that say how far ahead.
6. Oven temperatures are read from the steps. Two recipes that need different
   ones at the same time are named; two that share one get "check that the pans
   fit". The plan never says that anything fits, and does not check burners.
7. A recipe its steps roast or bake but that gives no cooking time
   is said to have none, not guessed.

When the times mislead, add a `note` to the meal rather than special-casing a
recipe in the code.

**Nutrition per plate** adds up one serving of each recipe (or `perPerson` pieces) from the numbers its
own page shows. The data loads when a meal page opens (`useMealPlate`, through
`loadNutrition()`), never on the home page or the Meals page. A recipe with no
number is named with the reason.

---

## 8. The label a shared surface shows

A shared surface shows the recipe's **heading** (§3a): `categoryOf(recipe).label`
in the app, and `publicHeading(sectionKey)` in `src/data/headings.js` for the
prerender, which plain Node runs. `publicHeading` gives `null` for a key that is
not a section, and callers then render no subtitle at all rather than a
placeholder that says nothing. That covers:

- the meal-set card subtitle in `MealSets`
- `recipeCategory` in the prerendered `Recipe` JSON-LD, omitted when null
- the heading beside each name in the prerendered Planned list

**Never render `recipe.category` to a reader.** Use the heading. Its only
legitimate runtime uses are comparing without displaying and deriving a tag. (This rule was written
when For Review records carried the staging value "For Review" in `category`;
that collection was removed on 2026-10-02, and the rule stays.)

---

## 9. The service worker, and a trap it sets

`vite-plugin-pwa` in `registerType: 'autoUpdate'` mode, with
`navigateFallback: '/bakers-recipe-list/index.html'`.

In production that is correct: a repeat visitor with the worker active gets the
cached shell for `/r/<slug>/`, and the app routes from `location.pathname`
anyway. Crawlers and JS-off visitors never have a worker, so they get the real
prerendered file.

**The trap:** once the worker is active, a browser asking for a prerendered page
receives the shell, so any check of prerendered output silently measures the
cache instead. Before verifying anything about `dist/r/`, unregister every
registration, delete every cache, and confirm — the shell's own title
(`Baker's Recipe List` rather than the recipe's) is the cheapest tell. This is
written up as a standing rule in `AGENTS.md`.

`src/utils/swUpdate.js` reloads the page once when a new worker takes control —
never on first visit, never over an open overlay **or an open recipe** (card or
full page: the recipe is in the path, so `swUpdate.js` checks it separately and
waits until you close it), at most once per session.

### Every Build with Baker project shares one origin

`buildwithbaker.github.io` hosts **all** of them — this app at
`/bakers-recipe-list/`, Wren at `/wren/`, and others. GitHub Pages gives a user
or org site exactly one origin, and paths do not create origins.

What that does and does not separate:

| | scoped by path? |
|---|---|
| Service worker **control** — which pages a worker intercepts | **Yes.** A worker registered at `/wren/sw.js` cannot control `/bakers-recipe-list/` pages. |
| `navigator.serviceWorker.getRegistrations()` | **No.** Returns every registration on the origin. |
| **Cache Storage** (`caches.keys()`) | **No.** Origin-wide. |
| **`localStorage`** / `sessionStorage` / IndexedDB | **No.** Origin-wide, no path scoping at all. |

Concretely, and verified: clearing caches from a recipe-list page,
`caches.keys()` returned **`wren-shell-v2`** alongside this app's workbox
precache. Wren's cache, reachable from this app's page context.

**Nothing is broken today.** The precaches are separate keys, worker control is
path-scoped, and this app's `localStorage` keys are distinctive. But two
consequences follow and are worth knowing before they bite:

1. **A storage-key collision between two projects is possible**, and would be
   silent. `localStorage` has no path namespace — a generic key like `theme` or
   `settings` written by two apps is one key. This app is already safe: every
   key it writes is `brl_`-prefixed (`brl_cook_log`, `brl_made_v1`,
   `brl_pinned_v1`, `brl_week_picks`, `brl_lessons_done_v1`, `brl_recently_viewed`, `brl_show_why` and
   `brl_step_amounts` (the Display settings, `'0'` when turned off),
   `brl_shopping_list`, `brl_state_version`; session: `brl_ingredient_ticks`, `brl_recipe_scale`, `brl_meal_servings`, `brl_sw_reloaded`;
   cache: `brl-photos`). `brl_dark_mode`, `brl_hide_blanks` and
   `brl_collapsed_sections` are no longer read. Keep it that way; never
   introduce an unprefixed key.
2. **Clearing storage for one project clears it for the others.** The standard
   verification dance above — `getRegistrations()` then unregister everything,
   `caches.keys()` then delete everything — unregisters *Wren's* worker and
   deletes *Wren's* cache too. Harmless during development against `localhost`,
   which is a different origin; not harmless run against the live site.

What actually separates them is a **different origin**: a custom domain per
project, or moving a project to its own Cloudflare Pages host. Path prefixes
never will. *(No hosting change is proposed here — this is recorded so the
constraint is known.)*

---

## 10. Directory map

```
index.html                  app entry (shell)
vite.config.js              Vite + React + PWA, base '/bakers-recipe-list/'
scripts/
  validate-recipes.mjs      prebuild schema + manifest + photo guard
  build-photos.mjs          prebuild/predev: src/photos/ -> card + header WebP sizes
  prerender.mjs             per-recipe HTML, the About page, og:image JPEGs, noscript, sitemap, robots, 404

src/
  main.jsx                  bootstrap: state migration, SW update hook, render
  App.jsx                   the shell: search, category, shopping list, and which view renders

  components/
    RecipeView/             ★ THE recipe body — used by BOTH frames
    RecipeIngredients/ RecipeMethod/ RecipeNotes/ CookLogSection/
                            its sections, used only by RecipeView and styled by its stylesheet
    RecipeModal/            modal chrome only: backdrop, dialog, close, open-full-page
    RecipePage/             full-page frame: back link, card, meal sets
    MealSets/               "Make it a meal": the hand-picked set members, real <a href> links
    MealsPage/ MealPage/    /meals/ and /meals/<id>/ (§7), with ServingsControl/ shared
    MealShelf/ MealCollage/ the home list's Meals row; a meal's photo collage
    RecipeList/             the browser: category chips, filters, groups
    RecipeCard/ SearchResults/ Highlight/ Icon/
    FiltersSheet/ Shelves/
    Masthead/ TabBar/ PinnedList/ AboutPage/ AiBadge/
    LearningPage/ LessonPage/ TechniqueSheet/
                            Learn to Cook: the class page, one lesson, the popup (§13a)
    SiteMenu/               the Menu button's sheet: pages that are not tabs, Share, Install
    SearchBar/ ShoppingList/ MacroCard/ ErrorBoundary/

  hooks/
    useAppNavigation.js     ★ routing (path ⇄ recipe), overlay history, modal-vs-page, tabs, the site menu
    useInstallPrompt.js     keeps the browser's install prompt for the menu's "Install the app"
    useLandingHistory.js    the list entry put behind a direct load
    useLessonsDone.js       lessons marked as done (localStorage)
    useWakeLock.js          cook mode (React wrapper over utils/screenLock.js)
    useMealServings.js      a meal's servings number, kept for the session
    useMealPlate.js         nutrition per plate; loads the nutrition data on demand (§11)
    useMacroEstimate.js     ★ macros for one recipe; loads the nutrition data on demand (§11)
    useShoppingList / useCookLog / useCookHistory / usePinnedRecipes /
    useRecentlyViewed / useFocusTrap / useIngredientTicks
    useRecipeScale.js       the servings a recipe is set to, kept for the session
    useNarrow.js            whether the recipe header is stacked, as on a phone

  data/
    recipes.json            ★ the content
    recipe.schema.json      ★ the contract — read before editing a recipe
    recipes.ids.json        frozen id manifest + rename allowlist
    techniques.json         ★ the lessons (contract: techniques.schema.json), §13a
    classes.json            which lessons a class holds, in order (classes.schema.json)
    techniqueIndex.js       lookups over both, and "used in"
    recordCount.js          EXPECTED_RECORDS — the ONE hand-authored count
    recipeIndex.js          displayRecipes, lookups, resolveRecipe
    sections.js             SECTIONS: where a record is filed
    headings.js             the headings a reader sees, and the sections under each (§3a)
    catalog.js              categories over sections, list rows and counts (§3a)
    stateMigration.js       one-time localStorage name→id migration
    nutrition/              pinned nutrition data: foods.json, lines.json, and the
                            two modules that load them on demand (§11)

  utils/
    recipeRoute.js          path ⇄ recipe key
    recipeSlug.js           id ⇄ path segment (:: ⇄ --)
    recipePhoto.js          the ONE place a recipe's photo URL is resolved
    photoFiles.js           rules for the src/photos/ drop folder (+ photoCredits.json guard)
    photoCredit.js          AI-photo credits (data/photoCredits.json); also imported by prerender.mjs
    photoCaption.js         the caption under an AI photo (Cookbook adds the cooked sentence)
    currentEntry.js         the current URL and history entry, read and written
    navHistory.js           tab + layer history rules (shopping list, site menu), injectable history (tested)
    totalTime.js            "Quickest first": the time it counts and the order
    cookDates.js            the cook log by the day: one cook a day, last made, newest first
    servingSteps.js         the amounts the servings control steps through
    surpriseRecipe.js       the menu's "Surprise me": the pool and the pick
    colour.js               tint mixing + WCAG contrast for the category palette
    search.js               one search across the Cookbook + drafts (Name / Ingredient / All)
    mealSets.js             meal-set lookups + ingredient-line links (data: mealSets.json)
    mealServings / mealPlan / mealPlate / mealCollage.js
                            the meal page's sums, one job each (§7)
    screenLock.js           wake-lock lifecycle, injectable nav/doc so it is testable
    autoTags.js             derived tags from category + ingredients, and #new from added
    parseIngredient / fractions / scaleIngredient /
    nutrition.js            the macro math and the build-time data check (no JSON imports)
    estimateServings / swUpdate

  photos/                   drop folder for recipe photos (generated/ is gitignored)
  styles/tokens.css         design tokens (colour roles, type, space) — light only
  styles/globals.css        base element styles, print rules
  styles/contrast.test.js   WCAG AA check of every token text/background pair
```

---

## 11. The nutrition pipeline

Macros come from **pinned data in the repo**, not from a lookup. There is no
USDA API call at runtime, no API key and no `sessionStorage` cache. That has
been true since #174 (2026-11-14); until this section was rewritten on
2026-12-24 it still described the old live-lookup pipeline (`fetchNutrition`,
`estimateMacros`, `nutritionOverrides.json`, `VITE_USDA_API_KEY`), none of
which exist any more.

### The data

Both files live in `src/data/nutrition/` and are maintained by The Chef:

- `foods.json`: each food pinned to one USDA FoodData Central record
  (`fdcId`), with per-100 g kcal, protein, fat, carbs and fiber.
- `lines.json`: for every recipe that shows macros, every ingredient line
  (keyed by its exact text) mapped to `{ food, grams, retain?, fatRetain? }`
  or `{ exclude: reason }`. A recipe can instead carry `{ skip: reason }`.

`src/utils/nutrition.js` holds the math (`computeMacros`) and the build-time
check (`validateNutrition`). It has no JSON imports, so plain Node can run it.

### The build fails on an unmapped line

`scripts/validate-recipes.mjs` (the `prebuild` hook) reads both files with
`fs` and runs `validateNutrition`. A written recipe outside Seasonings and
Doughs with an ingredient line that has no mapping, a mapping to an unknown
food, or a mapping for a line the recipe no longer has, fails `npm run build`
and CI. Editing an ingredient line in `recipes.json` therefore means updating
its key in `lines.json` in the same change.

`scripts/prerender.mjs` does not read the nutrition data, and no prerendered
page carries a nutrition number (not in the JSON-LD, not in `<noscript>`): an
estimate is deliberately not published as fact.

### The data loads when a recipe opens, not with the list

```
RecipeView -> useMacroEstimate(recipe, servingEstimate)
                |  first recipe that can have an estimate:
                |    loadNutrition() -> import('./nutritionData.js')   (once, shared)
                |  status: none | loading | unavailable | skipped | incomplete | ok
                v
           computeMacros(recipe, servings, foods, lines)   (synchronous, in the main chunk)
                v
           MacroCard renders { status, perServing, excluded, missing, reason }
```

Before 2026-12-24 `useMacroEstimate` imported the two JSON files statically,
so the build put all of it (about 290 KB of JSON, 186 KB minified, 34 KB
gzipped) in the main chunk and every visitor downloaded it with the home page.
Now:

- `src/data/nutrition/nutritionData.js` is the **only** module that imports
  the JSON, and nothing imports it statically. It holds data only, so its
  chunk (`assets/nutritionData-<hash>.js`) keeps its name across deploys that
  do not change the data, and a returning visitor does not download it again.
- `src/data/nutrition/loadNutrition.js` loads it with a dynamic `import()`:
  `loadNutrition()` returns one shared promise, `loadedNutrition()` returns
  the data synchronously once it is in. A failed load is not remembered, so
  the next recipe opened tries again.
- `useMacroEstimate` starts the load when a recipe that can have an estimate
  opens, in the card or on the full page. Blanks and Seasonings / Doughs never
  start it. The first recipe opened waits for the chunk; every recipe after it
  has its numbers on the first render.
- `lazyNutrition.test.js` walks the static import graph from `main.jsx` and
  fails if it reaches `nutritionData.js` or either JSON file. **Do not import
  the data anywhere else**; ask `loadNutrition()` for it.

What the reader sees:

| status | "Estimated nutrition" section |
|---|---|
| `none` (blank, Seasonings / Doughs, no serving estimate) | not rendered |
| `loading` | the closed disclosure, nothing under it yet |
| `ok` | the five numbers per serving, and "Not counted (N)" for excluded lines |
| `skipped` | "Nutrition not estimated" and the reason |
| `incomplete` | "Nutrition unavailable: N ingredient lines are not mapped" (the build prevents this) |
| `unavailable` | "Nutrition unavailable: the nutrition data did not load..."; the rest of the recipe works |

A recipe with no serving estimate reports `none` while the data loads, not
`loading`: the only thing the data can still say about it is "skipped", and a
section that appears is better than one that vanishes.

`MacroCard` (its own lazy chunk, as before) sits in a closed
**"Estimated nutrition"** `<details>` after the method.

### Offline

The nutrition chunk is a `.js` file under `assets/`, so the service worker's
existing `globPatterns` put it in the precache with no config change: an
installed copy shows macros with no network. That precache fetch is made by
the worker in the background after the first visit, not by the page. A first
visit that goes offline before the worker has finished shows the
`unavailable` line instead of numbers.

To fix a wrong number, correct the mapping in `lines.json` or the record in
`foods.json`; never special-case code.

---

## 12. Cook mode

`useWakeLock()` → `{ supported, active, toggle }`, rendered in `RecipeView` so
both frames get it. Where the API is missing the control is **absent**, not
disabled. `toggle()` resolves to `'on'`, `'refused'` or `'off'`, and the view
says which in a toast (`cookModeMessage` in `screenLock.js`): "Cook mode on:
the screen will stay awake", or "This browser will not keep the screen awake"
when the browser refuses.

The hard part is not taking the lock. The browser **silently drops it** whenever
the document stops being visible, and never restores it — so a naive
implementation works until the first time the phone locks, which is the exact
moment cook mode exists for. The user's *intent* is therefore tracked separately
from the live sentinel, and the lock is re-acquired on `visibilitychange` for as
long as that intent stands.

The lifecycle lives in `src/utils/screenLock.js`, which takes its `navigator`
and `document` as arguments precisely so the sleep/wake path can be tested
without a phone — see `screenLock.test.js`.

> **Unverified on physical hardware.** Wake Lock needs a secure context, so it
> cannot be exercised on a LAN dev server over plain HTTP, and GitHub Pages has
> no preview environment — the criterion could not be met before deploying. The
> logic is unit-tested including revoke-then-return; a real phone confirmation
> against the live site is still outstanding.

---

## 12a. Servings and the cook log

**Servings.** The control goes in whole numbers from a quarter of the recipe to
four times it (`utils/servingSteps.js`): a recipe for 6 goes 2, 3, 4 ... 24.
Recipes counted in pieces by the dozen ("30 rolls") keep the plain multiples
that come out whole. A `batch` recipe goes by whole pans (`utils/batch.js`).
The amount is kept in `sessionStorage` per recipe (`hooks/useRecipeScale.js`),
so a refresh and "Open full page" keep it; it is never in the address. It is
saved with the amount the recipe was opened at, and a meal opening a recipe
clears it, so the meal's own amount wins.

**Cook log.** A day counts once (`utils/cookDates.js`): "Made it" logs today by
itself the first time, and "Log a cook" after it on the same day adds nothing.
"Log a cook" also marks the recipe made, so it is in the Made list.

---

## 13. Photos and the optional schema fields

**Photos come from a drop folder, not from the record.** Put
`src/photos/<id>.jpg` in the repo and build. No `recipes.json` edit.

- `scripts/build-photos.mjs` (prebuild and predev, uses `sharp`) writes a
  240×240 card thumbnail and an 800px-wide header photo, as WebP, into
  `src/photos/generated/` (gitignored). It fails the build on a file that
  matches no recipe id, is over 2 MB, is not a photo, or duplicates another.
  Originals never ship; the 2 MB limit bounds repo history, not the site.
  A photo for a blank record stays dormant: no sizes, no photo shown, until the
  recipe is filled in (`splitDormant` in `photoFiles.js`; `adding-a-photo.md`).
  The rules are `src/utils/photoFiles.js` (unit-tested). File names are matched
  against the real ids, never turned into new ones.
- `src/utils/recipePhoto.js` finds the outputs with `import.meta.glob` and is
  the one place any component asks for a photo. Vite fingerprints them.
- `scripts/prerender.mjs` makes `dist/og/<id>.jpg`, 1200×630 JPEG (preview
  crawlers are unreliable with WebP), for `og:image` and the JSON-LD `image`.
  No photo: `recipe-placeholder.png`.
- Offline: thumbnails are precached; header photos are cached on first view
  (Workbox runtime cache `brl-photos`).

The workflow is [`adding-a-photo.md`](./adding-a-photo.md).

Optional fields on a recipe include `image`, `description`, `prepTime`,
`cookTime`, `recipeYield` and `batch` (a recipe sized to one pan, such as
"one 9x13": the list scales in whole batches, `utils/batch.js`, and the steps
and the card stay at one batch). All are validated only when present; every existing
record stays valid without them. `recipe.schema.json` is the contract.
`image` (a path under `public/`) is the older photo mechanism and still works
as a fallback, but a photo in `src/photos/` wins. No record uses it today.

`prepTime` and `cookTime` must be authored **together**: Google pairs them and
a lone value reads as missing data.

The card and the recipe header show two time badges, both decided from these
fields and nothing else. **Plan ahead** shows when `waitTime` is set (its text
is `waitLabel`). **Mostly hands-off** shows when the cooking is long and
unattended: `cookTime` (the unattended cooking time) is an hour or more and
longer than `prepTime` (the hands-on time). The rule and its one threshold
(`LONG_WAIT_MINUTES`) are `unattendedMinutes` in `utils/isoDuration.js`.

---

## 13a. Learn to Cook: techniques are lessons

A **technique** (how to cut, fold, shape) and a **lesson** are the same item of
`src/data/techniques.json` (contract: `techniques.schema.json`). There is one
copy of the content, shown at two lengths:

| where | shows |
|---|---|
| the popup (`TechniqueSheet`), from the (i) on a recipe step whose `technique` names the id | title, first diagram, `how`, `why`, links to the full lesson and to Learn to Cook |
| the lesson page (`LessonPage`) | everything else: needs, intro, diagrams, `steps` with their why, `extra`, mistakes, safety, practice recipe, sources, previous and next |
| the recipe card PDF | every diagram of the techniques its steps name, the first captioned with the title |

- **Classes** are `src/data/classes.json`: a title, a line, and lesson ids in
  teaching order. `utils/lessonOrder.js` works out a lesson's number and
  neighbours for the app and for prerender. There is one class today, so there
  is no subject level, level filter, A-Z index or Kitchen reference yet.
- **The validator** (`scripts/validate-recipes.mjs`) walks both schemas and also
  requires: a practice recipe that exists, is written and is not a Chef's Draft;
  every class lesson to exist; every technique to be in exactly one class.
- **"Also used in"** on a lesson is derived from the recipe steps
  (`utils/techniqueUsage.js`), never stored, and leaves out the practice recipe.
- **Diagrams are `<img>`**, never inline SVG: every drawing uses the same ids
  (`t`, `d`) for its title and description, so two on one page would be read out
  with the wrong words. The `alt` in the data is what a screen reader says.
- **Done marks** are `hooks/useLessonsDone.js`, a Set of ids in
  `brl_lessons_done_v1`. App holds it for both pages, so a mark still lasts for
  the visit when the browser blocks storage.
- **Never searched, never in a recipe's JSON-LD.**
- **Offline:** the lesson text is in the main bundle and the SVGs are precached.
  The PNG copies are not (`globIgnores` in `vite.config.js`): only the recipe
  card uses them, and the card's own code is not precached either.
- The popup pushes one history entry (`hooks/useTechniquePopup.js`) so Back
  closes only the popup.

Adding one: [`adding-a-diagram.md`](./adding-a-diagram.md).

---

## 14. How to add or change things

**Add a recipe** → follow `src/data/recipe.schema.json` field by field, add to
`recipes.json`, append an id-manifest entry, bump `EXPECTED_RECORDS`, run
`npm run validate:recipes`. Full rules in [`AGENTS.md`](../../AGENTS.md).

**Add a section** → `{ key, label, id }` in `sections.js`, put it under a heading in
`headings.js` `SECTION_HEADING`, and
mirror the key into the schema's `section.enum` — the validator fails if they
drift.

**Add a component** → `src/components/<Name>/` with `<Name>.jsx` +
`<Name>.module.css`.

**Change the recipe body** → `RecipeView`. Not the modal, not the page.

**Add or change a lesson** → [`adding-a-diagram.md`](./adding-a-diagram.md).

**Add or change a meal set** → `src/data/mealSets.json` only; the validator
checks it and `prerender.mjs` reads the same file.

**Add persistent UI state** → a hook under `src/hooks/`, `localStorage`-backed,
keyed by **id**.

**File placement (root is locked)** → new CSS `src/styles/`, component
`src/components/`, util `src/utils/`, build script `scripts/`, planning doc
`docs/internal/`.

---

## 15. Conventions, gotchas, do-not-touch

- **`dist/` is generated.** Never hand-edit.
- **`base` must stay `/bakers-recipe-list/`.** Assets and routing both derive
  from it.
- **`recipe.name` is not identity.** Key by `id`.
- **Nothing may derive an id from a name at runtime.** The slug function exists
  only in the one-time assignment script, outside `src/`. `recipes.integrity.test.js`
  enforces this two ways: shape patterns over raw source (catching a slugifier
  whatever it is called), and a blanket `\bslug` word ban over
  *comment-stripped* source with a two-file allowlist (`recipeSlug.js`,
  `recipeRoute.js`). Comments may discuss slugs; code may not mint one.
- **Never render `recipe.category`.** See §8.
- **`data-print-modal` must stay** on both the modal card and the page article —
  `globals.css` keys its print rules off that attribute.
- **There is no USDA key any more.** Nutrition is pinned data (§11); nothing
  reads `VITE_USDA_API_KEY`.
- **Never import the nutrition data statically.** `nutritionData.js` is
  reached only through `loadNutrition()` (§11); a static import puts it back
  in what the home page downloads, and `lazyNutrition.test.js` fails.
- **Verifying prerendered output requires killing the service worker first.**
  See §9 and `AGENTS.md`.
- **Cookbook only.** There are no To Try or For Review sections (removed
  2026-10-02; archived outside the repo and in git history at `d58c4db`). Do not
  re-add one: a recipe that is not ready is an `is_blank: true` placeholder.

---

## 16. Build, test, deploy

```bash
npm install
npm run dev              # Vite dev server (serves SOURCE — no prerendered files)
npm run build            # validate → photos → vite build → prerender
npm run photos           # just make the photo sizes (also runs before dev)
npm run preview          # serve dist/ — the only way to see prerendered output locally
npm run lint             # must pass before commit
npm test                 # vitest, node env, pure utils + data integrity
npm run prove            # use the BUILT site in Chrome (run build first)
```

`prebuild` runs `validate-recipes.mjs` then `build-photos.mjs`, so a schema
violation, a missing id manifest entry, a broken photo path, an oversized photo
or a photo named after no recipe fails the build and CI, and can never reach
the live site.

**The browser check** (`.github/workflows/prove.yml`) is the required `prove`
check. It serves `dist/`, runs `scripts/prove/journeys.mjs` in Chrome at phone and
desktop size, and fails on any failed check, page error or console error, or when
fewer checks ran than `FEWEST_CHECKS`. A second job,
`proof-post`, holds the write access and runs none of the pull request's code: it
puts the pictures on the `evidence` branch (one commit, the last 30 days) and writes
one comment on the pull request. Chrome only: Safari and Firefox are not covered.

**CI** (`.github/workflows/ci.yml`) runs lint, test and build
as the required `verify` check. It runs on every PR whatever its base, so a
stacked PR is checked too, and on pushes to `main`.

**Deploy** (`.github/workflows/deploy.yml`) builds and publishes `dist/` to
GitHub Pages on merge to `main`. It needs no secret: nothing reads a USDA key
any more (§11).

`main` is protected: branch, PR, green checks, squash merge. Never push to it.

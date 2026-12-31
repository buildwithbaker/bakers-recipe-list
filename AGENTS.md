# AGENTS.md — How an AI edits Baker's Recipe List

Read this before changing anything. It tells you how this site works and the
exact, enforced way to add or edit recipes. Pairs with
[`CLAUDE.md`](./CLAUDE.md) (build/deploy quick rules) and
[`docs/internal/architecture.md`](./docs/internal/architecture.md) (deep reference).

## What this repo is

A static React (Vite) single-page app that renders a personal cookbook: the
Cookbook collection only. (To Try and For Review were removed on 2026-10-02; see
the end of this file.)
All recipe content lives in **one file**: `src/data/recipes.json` (a JSON array).
There is no database and no CMS — editing recipes means editing that JSON file,
and the live site updates only when the change is merged to `main` (GitHub Pages
deploys from `main`).

## The one rule that matters: conform to the schema, do not copy a sample

The shape of a recipe is defined once, in **`src/data/recipe.schema.json`**.
That file is the single source of truth. **Read it before adding or editing a
recipe. Do not infer the shape by looking at an existing recipe** — samples drift,
the schema does not.

The schema is enforced at build time by `scripts/validate-recipes.mjs`, which runs
as the npm `prebuild` hook. A recipe that violates the schema **fails
`npm run build` and fails CI**, so it can never reach the live site.

## Adding or editing a recipe — exact steps

1. **Open `src/data/recipe.schema.json`** and follow it field by field.
2. Edit `src/data/recipes.json`. Every record needs all 9 required fields:
   `id`, `name`, `section`, `category`, `source`, `tags`, `ingredients`,
   `instructions`, `is_blank`. A written record (`is_blank: false`) also needs
   `description`; blanks are exempt.
   - `name` is the **globally unique** key — the app uses it for state, lookups,
     and `?recipe=` deep links. Never duplicate a name.
   - `section` must be one of the keys in `src/data/sections.js`
     (the schema's `section.enum` mirrors it; the validator fails if the two
     ever drift apart). `category` must be one of the schema's `category` enum.
   - `tags` are lowercase kebab hashtags: `#pork`, `#seasoning`, `#middle-eastern`.
   - Use unicode fractions to match the file (`½`, `¼`, `¾`), not `1/2`.
   - `source`: use `"Original"` for the author's own recipes.
3. Set `is_blank` correctly:
   - `false` = a real recipe. It **must** have at least one `type: "item"`
     ingredient and at least one instruction.
   - `true` = a placeholder shown as a "coming soon" row. Ingredients/instructions
     may be empty. Use this rather than shipping an empty recipe as if it were real.
4. **Validate before committing:** `npm run validate:recipes`
   (or just `npm run build`, which runs it first). Fix every error it reports.
5. Commit on a branch and open a PR (see below) - `main` is protected, so a PR is the
   only way in. Do not edit `dist/`.

## Going live: `added`, and the wait fields

- When a recipe goes live in the Cookbook (new, promoted from Chef's Drafts, or a
  completed placeholder), set `added` to the go-live date, `"YYYY-MM-DD"` in
  **Central time** (America/Chicago), a real date and not in the future. The
  validator requires it on every written Cookbook record whose id is not in
  `src/data/cookbookBaseline.json`, and rejects it on blanks, on drafts and on
  baseline records.
- **Never add an id to `cookbookBaseline.json`.** It is the frozen list of the 66
  recipes live before `added` existed; the validator pins its size.
- `waitTime` (ISO 8601, greater than zero, the minimum of any range) and
  `waitLabel` (at most 40 chars, e.g. `"marinate 8-12 hr first"`) go together, and
  only for a required wait of 30 minutes or more. Allowed on drafts, not on blanks.

## Removing a recipe

An id is permanent, so a record never just disappears. To remove one, in the
same commit:

1. Delete the record from `src/data/recipes.json`.
2. Add its id to `removed` in `src/data/recipes.ids.json` with a successor:
   `"<id>": { "to": "<successor id>", "note": "<why>" }`. Use `"to": null` only
   when nothing replaces it. Add `"versions": N` if the record displayed as N
   versions. Leave its `ids` entry exactly as it is.
3. Decrement `EXPECTED_RECORDS` in `src/data/recordCount.js`.

Old links, `?recipe=` keys and saved state (made, pinned, cook log, shopping
list, Recently Viewed) then land on the successor. `to` must be a live record,
never another removed one; the validator enforces all of this.

## Two instruction conventions (both valid)

`instructions` is an array of step objects. The schema and validator accept two
shapes:

- **Classic:** `{ "step": "<short title>", "detail": "<full instruction>" }`.
  Use this for every recipe. `detail` carries the real text. Every record uses it
  today; the two Tandoori marinades moved to it in #119.
- **Grouped** (accepted, used by no record any more): `{ "type": "...",
  "step": "<full content>", "detail": "" }`, where `type: "section"` / `"header"`
  is a sub-heading like `"Glaze"` and `type: "item"` is a step. Here the content
  lives in `step` and `detail` is empty. A `"Version N ..."` sub-heading is not
  allowed: nothing splits versions into separate rows any more, so they would
  render mashed into one card (`recipes.integrity.test.js` fails on one).

Rule the validator enforces: `step` is always non-empty; `detail` is required but
may be empty; `type`, when present, is `item`, `section`, or `header`.

## Tags

A written recipe may carry only the tags on the controlled list in
`src/data/tagFacets.js`, or a tag the auto-tags can derive (cuisine and dish type
from `category`, protein from ingredient lines, `#spicy`) where the auto-tags do
not already supply it on that recipe. The validator fails anything else, so a new
tag is a deliberate edit to `tagFacets.js`, made with the rules in
`docs/internal/tag-criteria.md`. Never type `#new` (derived from `added`) or
`#weeknight` (retired 2026-10-26). Blank placeholders are exempt until written.

## Probing a guard: read the mutation back before you trust the result

Proving a guard works means temporarily breaking something and watching the
build or the suite go red. **Any probe that mutates a file must read that file
back and assert the mutation is actually present, before it asserts anything
about the outcome.**

A probe whose write silently failed reports PASS for every case, and that is
worse than having no probe at all: it manufactures confidence in a check nobody
has actually exercised.

This is not hypothetical. A probe harness here wrote its mutations through a
`/tmp/...` path. On Windows Node resolves that to `C:\tmp\...`, which does not
exist, so every write threw and `recipes.json` was never touched — while the
harness reported **PASS for all thirteen cases**, each one merely re-validating
the unmodified file. It was caught only because one case ("an unknown field is
accepted") is impossible under `additionalProperties: false`. The next silent
no-op will not come with an impossible result sitting next to it.

So:

1. Mutate the file.
2. Read it back and assert the mutation is there. Fail loudly if it is not.
3. Only then run the check and record the result.
4. Revert, and confirm the revert with `git status` / `git diff`.

Use absolute paths that the runtime itself can open — the shell and Node do not
resolve paths the same way on Windows. Never leave probe data or probe files in
the tree.

## Anything outside this repo: ask first, do not report after

Changing a file outside the working tree — a global config, an editor setting,
anything under the user's home directory — gets **raised before you do it**, not
mentioned afterwards.

"Additive and harmless" is a judgement the owner of the machine makes, not one
made on their behalf. A change you consider trivial may collide with something
you cannot see, and the cost of asking is one sentence.

Inside the repo, the normal branch-and-PR flow already gives him a review point.
Outside it, there isn't one, so you are it.

## Verifying prerendered output: kill the service worker first

`scripts/prerender.mjs` writes a real HTML file per recipe. The app also ships a
service worker whose `navigateFallback` serves the cached shell for any
navigation — **including `/r/<slug>/`**. That is correct in production (a
crawler never has a worker, and the app routes from `location.pathname`), but it
means that once the worker is active, a browser asking for a prerendered page
gets the generic shell instead.

So **every check of prerendered output is wrong by default**. If you load a
recipe page and read its title, tags, JSON-LD or `<noscript>` block without
dealing with the worker, you may be reading the cache and will not be told.

Before checking anything about prerendered output:

1. Unregister every service-worker registration and delete every cache.
2. Confirm it is gone — `navigator.serviceWorker.controller` should be null, and
   the page title should be the RECIPE's, not `Baker's Recipe List`.
3. Only then read the page. Re-check between navigations: the shell re-registers
   the worker, and `installUpdateReload` can reload the page out from under you.

The shell's own title is the cheapest tell that you are looking at the cache.

This is the same family of trap as a probe whose write silently failed: the
check runs, reports something, and the something is not what you think.

**This rule earned itself within ten minutes of being written.** Checking the
related-recipe card subtitles on the deployed site, the reviewer got the cached
shell and read it as the fix having failed. The tell was exactly the one above —
the tab said `Baker's Recipe List` instead of `Beef Stew — Baker's Recipe List`.
After unregistering and clearing, the subtitles were correctly absent on all
five cards. The fix had been right the whole time; the check was wrong.

That is the argument for the rule. The failure mode is not "the check errors" —
it is "the check quietly answers a different question", and the answer looks
plausible enough to act on.

## The browser check: `prove`

A pull request cannot merge until a real browser has used the built site
(`.github/workflows/prove.yml`, the `prove` check). It writes one comment on the
pull request with the result and phone pictures.

- **Changing what the site does? Add or edit a journey** in
  `scripts/prove/journeys.mjs`, in the same pull request. Then break the feature
  on purpose, once, and see the journey fail: a journey that cannot fail proves
  nothing. Put a new journey first in the file and take a picture (`t.picture`) of
  the screen that changed: that picture is what Adam approves from.
- **Say which pages to picture** with one line in the pull request body:
  `SHOW: /meals/ /r/quinoa/` (three at most).
- Run it here with `npm run build && npm run prove`. It needs Chrome; where there
  is none, let GitHub run it.
- Never weaken a journey to get a change through. Fix the change, or say why the
  old behaviour is no longer wanted.

## Workflow & guardrails (from CLAUDE.md)

- `main` is **protected** - direct pushes are rejected, so `git push origin main` never
  works. Branch off an up-to-date `main` BEFORE staging, `git add -- <explicit paths>`
  (never `git add -A`), commit, `git push -u origin <branch>`, `gh pr create --base main
  --fill`, wait for CI with `gh pr checks <branch> --watch`, then
  `gh pr merge <branch> --squash --delete-branch`. Merging deploys to GitHub Pages.
  Never merge with a required check failing or pending. Full flow: @CLAUDE.md.
- `npm run lint` must pass before committing.
- **Never hand-edit `dist/`** — it is generated by the build.
- Root is locked: new CSS → `src/styles/`, new component → `src/components/`,
  new util → `src/utils/`, build script → `scripts/`, planning doc → `docs/internal/`.

## Cookbook only — no To Try or For Review

The site has one collection, the Cookbook. The To Try links and the For Review
staging shelf were removed on 2026-10-02: 622 records, every one declared in
`recipes.ids.json` `removed` (two dirty-rice placeholders point at `dirty-rice`,
the rest at `null`). They are archived outside the repo and stay in git history
at `d58c4db`.

There is no `TO TRY ...` or `FOR REVIEW ...` section any more: `sections.js` and
the schema enum no longer list them, so the validator rejects a record filed
under one. To stage a recipe that is not ready, use `is_blank: true` (a "coming
soon" placeholder) rather than inventing a new section.

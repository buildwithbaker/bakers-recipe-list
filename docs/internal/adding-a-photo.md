# Adding a photo to a recipe

The workflow for every dish you remake and shoot. Five minutes, four steps, and
no edit to `recipes.json`.

The same file does three jobs: the photo on the recipe's card in the list, the
photo beside its title, **and** the `og:image` in every link preview of that
recipe (iMessage, Slack, Facebook, Discord). The card crops it square and the
preview crops it wide, so keep the dish in the middle of the frame.

---

## 1. Shoot it

- **Fill the frame with the dish.** The preview card crops to roughly 1200×630
  and renders small; a plate photographed from across the table becomes an
  unreadable smudge at thumbnail size.
- **Landscape, not portrait.** 1200×630 is a wide frame. A portrait photo gets
  centre-cropped and you lose the top and bottom of the plate.
- Daylight beats the kitchen ceiling light. Near a window, no flash.

## 2. Resize it, only if it is over 2 MB

The limit is **2 MB per photo** (raised from 500 KB on 2026-09-26). Many phone
JPEGs fit as they are; some, especially from newer phones, do not. The site is
never affected: only the sized copies the build makes are published. The limit
protects the repo, because git keeps every version of a committed file forever.

**The build enforces this.** A photo over 2 MB fails `npm run build` with the
size and this fix in the error text. Target when resizing: **about 1600px
wide, JPEG quality 80.**

Any of these work:

- **Windows Photos:** open → `…` → Resize → Custom → 1600px wide → Save a copy.
- **macOS Preview:** Tools → Adjust Size → 1600 px wide → Export as JPEG,
  quality slider around 80%.
- **Squoosh** (<https://squoosh.app>, runs locally in the browser, nothing is
  uploaded): drop the file, set MozJPEG quality 80, resize width 1600, download.

## 3. Drop it in `src/photos/`

```
src/photos/<id>.jpg
```

`<id>` is the recipe's `id` in `src/data/recipes.json`, which is also the last
part of its address: `/r/spicy-pork-patties/` means `spicy-pork-patties.jpg`.
Use the id, **not** the name: the id is frozen, the name can change. For one
version of a multi-version recipe, use the version's address:
`/r/chili--v2/` means `chili--v2.jpg`.

`.jpg`, `.jpeg`, `.png` and `.webp` are accepted. iPhone photos are HEIC by
default: export as JPEG first (Photos → Share → Save to Files as JPEG, or the
resize tools in step 2, which all save JPEG).

**No edit to `recipes.json`.** That is the whole change.

## 4. Build

```bash
npm run build
```

Before `vite build`, `scripts/build-photos.mjs` makes the sizes the app shows,
into `src/photos/generated/` (gitignored, rebuilt every time):

| file | size | used for |
|---|---|---|
| `<id>-thumb.webp` | 240×240, cropped to fill | the photo slot on every card |
| `<id>-large.webp` | 800px wide | the photo beside the title on the recipe |

After `vite build`, `scripts/prerender.mjs` makes `dist/og/<id>.jpg`, 1200×630,
for link previews (JPEG, because preview crawlers are unreliable with WebP).

**The build fails, and says why, when** a file in `src/photos/` matches no
recipe (usually a typo or the name instead of the id), is over 2 MB, is not a
photo, or is a second photo for the same recipe. Commit the photo in
`src/photos/`; never commit anything under `generated/`.

---

## What changes once a photo exists

| | No photo | With a photo |
|---|---|---|
| Card in the list | tinted slot with the dish's initial | the photo |
| Recipe (card or page) | no photo | the photo beside the title |
| `og:image` in link previews | brand placeholder | the photo, 1200×630 |
| `Recipe` JSON-LD `image` | brand placeholder | the photo, 1200×630 |

Offline, in the installed app: card thumbnails are precached with the app;
a recipe's large photo is cached the first time you open that recipe.

### The older `image` field

Before 2026-09 a photo lived in `public/photos/` and was named in the record's
optional `image` field. That still works as a fallback (no record uses it
today), but a photo in `src/photos/` wins, and it is the only path that gets
the sized versions. Prefer `src/photos/`.

## While you are in the record anyway

Four more optional fields are worth filling in for a recipe you actually share.
All are optional and validated only when present — see
`src/data/recipe.schema.json` for the exact rules.

- **`description`** — one sentence, up to 200 characters. This becomes the
  preview's subtitle. Without it the build derives one from your first
  instruction, which is serviceable but rarely reads like a description.
- **`prepTime`** / **`cookTime`** — ISO 8601 durations, `"PT20M"`, `"PT1H30M"`.
  **Author both or neither** — the build rejects one without the other, because
  Google pairs them and a lone value reads as missing data. `totalTime` is
  computed for you.
- **`recipeYield`** — the yield as written, `"4 servings"`, `"about 24 cookies"`.
  This is separate from the runtime serving estimate that drives the scaler:
  only an authored yield is ever published as fact.

## AI-generated photos

An AI-generated image is never live without its label. Every AI photo in
`src/photos/` needs an entry in **`src/data/photoCredits.json`**, keyed by
recipe id, in the same PR as the photo:

```json
"lasagna": { "ai": true, "alt": "AI-generated image of a square slice of meat lasagna on a white plate, ..." }
```

The file is separate from `recipes.json` on purpose, so the recipe schema is
untouched. Keep it out of `src/photos/`: the build rejects non-photo files there.
`src/utils/photoCredit.js` is the one reader: `recipePhoto()` returns `ai` and
`alt` alongside the image URLs, and `scripts/prerender.mjs` uses the same helper
for the link preview's `og:image:alt`.

What the entry does:

| | Real photo (no entry) | AI photo (`"ai": true`) |
|---|---|---|
| Card thumbnail | the photo, `alt=""` | the photo, `alt=""`, **no badge** (the recipe carries the label) |
| Recipe header | the photo, `alt=""` | the entry's `alt` on the img; a faint navy **AI** badge in the corner (`--ai-badge-opacity`, 0.25 in `tokens.css`; announced as "AI-generated image"); and the caption below |
| `og:image` | the photo; `og:image:alt` is the recipe name | the photo, unmarked (a burned-in mark is still an open decision); `og:image:alt` is the entry's `alt` |

The caption is the label (the faint badge is decorative, and exempt from
`contrast.test.js`). On a Cookbook recipe it reads "AI-generated image. Every
dish here has been cooked by a real person. Steps get updated." A Chef's Draft
says it has not been cooked yet instead, until it is marked made on that device. A meal's photo collage carries the same
cooked line. The words are `src/utils/photoCaption.js`.

`src/utils/photoCredits.test.js` fails the suite when an entry names an id
that is not a recipe or has no photo in `src/photos/`, or when an `"ai": true`
entry lacks an `alt` that starts with `AI-generated`. When you replace an AI
image with a real photo of the dish, delete its entry in the same change.

## A photo for a recipe not written yet

A photo can go into `src/photos/` before its recipe is written (a record with
`is_blank: true`). It is checked like any other photo, and its
`photoCredits.json` entry is required the same way, but it stays **dormant**:

- `scripts/build-photos.mjs` makes no sizes for it, so no card, header, badge
  or caption shows it, and installed copies of the app do not download it.
  The build log counts it as dormant.
- `recipePhoto()` returns nothing for a blank record, so a stale
  `generated/` folder cannot show it either.
- No link-preview image is made, because blanks get no prerendered page.

Dormant matters for the label: the AI caption says the dish has been
cooked, which an unwritten recipe never was. When the recipe is filled in
(`is_blank: false`), the next build makes its sizes and the photo appears, with
no second step. Check that the photo still matches the recipe as written
before merging that change, and replace it if it does not. The rule lives in
`splitDormant` in `src/utils/photoFiles.js`.

## Removing a photo

Delete the file from `src/photos/` (and its `photoCredits.json` entry, if it
has one; the tests fail otherwise) and rebuild. Its sizes are removed from
`generated/` automatically, and the card, the recipe and the preview fall back
to the placeholder.

# Adding a lesson (a technique) and its diagrams

A technique and a Learn to Cook lesson are the same thing: one item of
`src/data/techniques.json`. It is taught in four places:

- its own page, `/learning-to-cook/<id>/`, with the whole lesson;
- the **Learn to Cook** page (`/learning-to-cook/`), which lists the lessons of
  each class in the order `src/data/classes.json` gives;
- a recipe step that names it gets an (i) button after its title, which opens
  the short version (`how`, `why`, the first diagram) as a popup card with a
  link to the full lesson;
- the recipe-card PDF prints the diagrams of the techniques a recipe's steps
  name, under a "Technique" heading, the first captioned with its title.

The diagrams are not dish photos (those are [`adding-a-photo.md`](./adding-a-photo.md)).
Lessons are not searchable or in any recipe's JSON-LD.

---

## 1. Make the SVG

- One idea per diagram, one or two diagrams per lesson.
- Give it `role="img" aria-labelledby="t d"`, a `<title id="t">` and a
  `<desc id="d">`, for anyone who opens the file on its own.
- Plain SVG with a `viewBox` and no fixed width/height, so it scales to a phone.
- **No scripts and no event handlers.** The build fails on a `<script` element
  or any `on…=` attribute (`onload`, `onclick`, …), in any letter case.
- **At most 150 KB.** Embedded raster data is the usual cause; draw it in
  vectors instead.
- Keep any provenance `<metadata>` block the generator wrote.

## 2. Drop it in `public/diagrams/`

```
public/diagrams/<what>.svg
```

Lowercase letters, digits and hyphens only, e.g. `honey-carrots-roll-cut.svg`.

## 3. Make its PNG companion

The downloadable recipe card draws each diagram as a PNG; it never parses SVG.
Every `public/diagrams/<name>.svg` therefore needs `public/diagrams/<name>.png`
beside it, same base name, about 1200 px wide, on the card's cream. Generate
them all and commit the result:

```bash
node scripts/rasterize-diagrams.mjs
```

Run it by hand, whenever a diagram is added or changed. It is deliberately not
an npm script and not part of `prebuild`: a build must never rewrite committed
files. It uses `sharp`, already a devDependency.

## 4. Add the lesson

Add an item to `src/data/techniques.json`. Its contract is
`src/data/techniques.schema.json`, where every field is described; the build
enforces it. Copy no sample: read the schema. In short:

| field | rule |
|---|---|
| `id` | lowercase words joined by single hyphens, unique; it is the address and what steps reference, so it never changes once live |
| `title`, `kicker`, `summary`, `intro` | text; `summary` is the one line on the class page |
| `level` | `Start here`, `Building skills` or `Going further` |
| `minutes` | whole number |
| `needs`, `safety` | lists of text |
| `diagrams` | one or two `{ src, alt }`; `src` is `diagrams/<lowercase-name>.svg`, relative to `public/`; `alt` says what the diagram **teaches** (the steps), not "a diagram of carrots" |
| `how`, `why` | the popup's short steps and reason |
| `steps` | `{ step, detail, why? }`; `step` is a short title with no full stop |
| `extra` | optional `{ title, text: [paragraph] }` after the steps |
| `mistakes` | `{ problem, cause, fix }` with no closing full stops; the page adds them |
| `practice` | `{ recipe, why }`; the id of a written Cookbook recipe, not a placeholder and not a Chef's Draft |
| `sources` | `{ name, url? }`; `https` only |

Then put its id where it belongs in a class's `lessons` in
`src/data/classes.json`. Every lesson is in exactly one class.

## 5. Reference it from a recipe step

On the step that uses the technique, in `src/data/recipes.json`:

```json
{ "step": "Cut", "detail": "…", "technique": "carrot-roll-cut" }
```

`technique` is optional and must be the id of a technique in `techniques.json`.
`EXPECTED_RECORDS` and `recipes.ids.json` do not change: this is an edit to an
existing record. (The recipe-level `diagrams` field was retired when techniques
moved to their own file; the validator rejects it.)

## 6. Check

```bash
npm run validate:recipes
npm run build
```

The validator fails, and says why, on: anything the two schemas do not allow; a
step `technique` that is not a technique id; a duplicate id; a practice recipe
that is missing, a placeholder or a draft; a lesson in no class or in two; and,
for a diagram, a file that is not in `public/`, one over 150 KB, a script or
event handler in the SVG, a missing PNG companion, or a PNG over 400 KB.

## What it does not do

Techniques are never indexed by search and never published in the Recipe
JSON-LD. If a card PNG cannot be fetched, the card downloads without that
diagram and the browser console warns. Diagrams are served as `<img>`, so an
SVG's own scripts could never run there; the no-script rule keeps the file safe
to open on its own.

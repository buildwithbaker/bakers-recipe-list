// Emits one real HTML file per non-blank recipe, after `vite build`.
//
// WHY THIS EXISTS: link-preview crawlers (Facebook, iMessage, Slack, Discord, X)
// do not execute JavaScript. They fetch the URL, parse the bytes the server
// returned, and stop. A single-page app serving one index.html therefore gives
// every shared recipe the SAME preview no matter what React writes into the
// head at runtime. The only fix on static hosting is to have the right HTML
// already on disk before anyone clicks. That is this script.
//
// It writes dist/r/<slug>/index.html per recipe, and dist/about/index.html and
// dist/learning-to-cook/index.html for the About and Learn to Cook pages,
// dist/learning-to-cook/<id>/index.html per lesson, and dist/meals/ (the Meals
// page and one per meal). GitHub Pages serves <dir>/index.html for <dir>/, so
// those become clean URLs with no server.
//
// SLUG vs ID: a removed record that displayed as versions had derived ids like
// `parent::v1`, and its old /r/ URLs still get redirect pages (below). A colon
// is a legal URL character but an ILLEGAL
// Windows filename character, so `mkdir dist/r/parent::v1` fails on Windows
// while succeeding in CI - a local-only build break. The path segment therefore
// swaps `::` for `--`. No authored id contains `--` (the id pattern is
// ^[a-z0-9-]+$ and no record has a double dash), so the transform is
// unambiguous and reversible. src/utils/recipeSlug.js owns both directions and
// the app must resolve incoming paths through it.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import process from 'node:process';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  DRAFT_LABEL, DRAFTS_INTRO, PLANNED_HEADING, PLANNED_INTRO, SECTIONS, isDraft,
} from '../src/data/sections.js';
import { headingRank, publicHeading } from '../src/data/headings.js';
import { idToSlug } from '../src/utils/recipeSlug.js';
import { ogImageAlt, photoCredit } from '../src/utils/photoCredit.js';
import { recipesUsingTechnique } from '../src/utils/techniqueUsage.js';
import {
  ABOUT_DOCUMENT_TITLE, DRAFTS_DOCUMENT_TITLE, LEARNING_DOCUMENT_TITLE, MEALS_DOCUMENT_TITLE, SITE_NAME,
  mealDocumentTitle, recipeDocumentTitle,
} from '../src/utils/siteTitle.js';
import { lessonPlaceIn } from '../src/utils/lessonOrder.js';
import {
  LEARNING_DESCRIPTION, LEARNING_HEADING, LEARNING_INTRO, LESSON_MISTAKES, LESSON_NEEDS, LESSON_NEXT,
  LESSON_PRACTICE, LESSON_PREVIOUS, LESSON_SAFETY, LESSON_SOURCES, LESSON_STEPS, LESSON_USED_IN,
  lessonNumberText, minutesText,
} from '../src/components/LearningPage/learningCopy.js';
import {
  ABOUT_DESCRIPTION, ABOUT_FAQ, ABOUT_FAQ_HEADING, ABOUT_HEADING, ABOUT_INSTALL, ABOUT_INTRO, ABOUT_MAKER,
} from '../src/components/AboutPage/aboutCopy.js';
import {
  MEALS_HEADING, MEALS_INTRO, MEAL_RECIPES_HEADING, mealCountLine, mealDescription,
} from '../src/components/MealsPage/mealsCopy.js';
import {
  PLAN_AHEAD, PLAN_DAY, PLAN_EARLY, PLAN_FOOTNOTE, PLAN_HEADING, PLAN_OVEN, PLAN_READY, mealPlan,
} from '../src/utils/mealPlan.js';
import { COLLAGE_COLS, COLLAGE_MAX, COLLAGE_ROWS, collageCells } from '../src/utils/mealCollage.js';

// BRL_PRERENDER_ROOT points the script at a fixture tree (dist/ + src/data/)
// for tests. Unset in every real build.
const root = process.env.BRL_PRERENDER_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

// Absolute URLs are mandatory: nothing obliges a crawler to resolve a relative
// og:image against the document base, and a relative one is the single most
// common preview failure.
const SITE = 'https://buildwithbaker.github.io';
const BASE = '/bakers-recipe-list/';
const ORIGIN = SITE + BASE;
const PLACEHOLDER = `${ORIGIN}recipe-placeholder.png`;

if (!existsSync(join(dist, 'index.html'))) {
  console.error('✗ prerender: dist/index.html not found - run `vite build` first');
  process.exit(1);
}

const shell = readFileSync(join(dist, 'index.html'), 'utf8');
const recipes = JSON.parse(readFileSync(join(root, 'src/data/recipes.json'), 'utf8'));
const idManifest = JSON.parse(readFileSync(join(root, 'src/data/recipes.ids.json'), 'utf8'));
const techniques = JSON.parse(readFileSync(join(root, 'src/data/techniques.json'), 'utf8'));
const classes = JSON.parse(readFileSync(join(root, 'src/data/classes.json'), 'utf8'));

const mealSets = JSON.parse(readFileSync(join(root, 'src/data/mealSets.json'), 'utf8'));
// The rows the app renders: one per record (displayRecipes in recipeIndex.js).
const displayRecipes = recipes;

// Blanks are placeholder rows with no ingredients and no method. Publishing
// them would be the thin-content pattern search engines penalise and a dead
// link to anyone they were shared with. They still open in the app from the
// list; they just get no file and no preview of their own.
const published = displayRecipes.filter((r) => r.is_blank === false);

// Drafts keep their own pages, but stay out of the sitemap and are listed only
// on /drafts/.
const publishedDrafts = published.filter(isDraft);
// The placeholders, in the app's order (catalog.js): the Planned part of
// /drafts/ (Adam, 2026-10-31). Names only, never links: a blank has no file of
// its own.
const SECTION_INDEX = new Map(SECTIONS.map((sec, i) => [sec.key, i]));
const plannedRecipes = displayRecipes
  .filter((r) => r.is_blank === true && !isDraft(r))
  .map((r, i) => ({ r, i }))
  .sort((a, b) => headingRank(a.r.section) - headingRank(b.r.section)
    || (SECTION_INDEX.get(a.r.section) ?? 1e9) - (SECTION_INDEX.get(b.r.section) ?? 1e9) || a.i - b.i)
  .map(({ r }) => r);

// --- helpers ---------------------------------------------------------------

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function truncate(s, n) {
  const t = String(s).replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s\S*$/, '') + '…';
}

// `description` is an optional authored field. Until one is written, derive
// something honest from the recipe itself rather than repeating the site blurb
// on 215 pages.
function describe(r) {
  if (r.description) return truncate(r.description, 155);
  const step = r.instructions?.find((s) => s.detail && s.detail.trim());
  if (step) return truncate(step.detail, 155);
  const items = (r.ingredients || []).filter((i) => i.type === 'item').map((i) => i.text);
  if (items.length) return truncate(`Ingredients: ${items.slice(0, 8).join(', ')}`, 155);
  return `${r.name} from ${SITE_NAME}.`;
}

// A Chef's Draft has not been cooked yet, and a search result or link preview
// must say so before anything else. Cookbook recipes get describe() unchanged.
const DRAFT_DESCRIPTION_PREFIX = "Chef's Draft (not cooked yet): ";
const headDescription = (r) => (isDraft(r) ? truncate(`${DRAFT_DESCRIPTION_PREFIX}${describe(r)}`, 155) : describe(r));

// Link-preview images. A photo dropped in src/photos/ (see
// scripts/build-photos.mjs) becomes a 1200x630 JPEG at dist/og/<segment>.jpg:
// JPEG because preview crawlers are unreliable with WebP, 1200x630 because
// that is the card every major one draws. The legacy `image` field is next,
// and the shared placeholder until either exists.
const PHOTO_SRC = join(root, 'src', 'photos');
const photoSources = new Map(
  (existsSync(PHOTO_SRC) ? readdirSync(PHOTO_SRC) : [])
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .map((f) => [f.replace(/\.[^.]+$/, ''), join(PHOTO_SRC, f)]),
);
const ogMade = new Set();
if (photoSources.size) mkdirSync(join(dist, 'og'), { recursive: true });
for (const r of published) {
  const segment = idToSlug(r.id);
  const src = photoSources.get(segment);
  if (!src) continue;
  await sharp(src).rotate().resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 80 }).toFile(join(dist, 'og', `${segment}.jpg`));
  ogMade.add(segment);
}

const imageFor = (r) => {
  const segment = idToSlug(r.id);
  if (ogMade.has(segment)) return `${ORIGIN}og/${segment}.jpg`;
  if (r.image) return `${ORIGIN}${String(r.image).replace(/^\/+/, '')}`;
  return PLACEHOLDER;
};
// An AI photo's preview is labelled in its alt text (src/data/photoCredits.json).
const imageAltFor = (r) => ogImageAlt(r, imageFor(r) !== PLACEHOLDER);

function jsonLd(r, url) {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: r.name,
    image: [imageFor(r)],
    description: describe(r),
    url,
    author: { '@type': 'Person', name: 'Adam Baker' },
  };
  // The heading the app shows the recipe under (src/data/headings.js); omitted
  // rather than emitted empty.
  const category = publicHeading(r.section);
  if (category) ld.recipeCategory = category;
  // Google's guidance is that keywords must not restate recipeCategory.
  const keywords = (r.tags || [])
    .map((t) => t.replace(/^#/, ''))
    .filter((t) => t.replace(/-/g, ' ') !== String(category ?? '').toLowerCase())
    .map((t) => t.replace(/-/g, ' '))
    .join(', ');
  if (keywords) ld.keywords = keywords;
  const ingredients = (r.ingredients || []).filter((i) => i.type === 'item').map((i) => i.text);
  if (ingredients.length) ld.recipeIngredient = ingredients;
  const steps = (r.instructions || []).filter((s) => s.type !== 'section' && s.type !== 'header');
  if (steps.length) {
    ld.recipeInstructions = steps.map((s, i) => {
      // Two authoring conventions coexist (recipe.schema.json): classic is
      // {step: short title, detail: full text}; grouped is {step: the whole
      // step, detail: ""}. Emitting name === text in the grouped case is
      // duplicate markup, so name is set only when there is a real title.
      const detail = (s.detail || '').trim();
      const node = { '@type': 'HowToStep', text: detail || s.step, url: `${url}#step-${i + 1}` };
      if (detail) node.name = s.step;
      return node;
    });
  }
  // Emitted only when authored. Google pairs cookTime with prepTime, and
  // requires recipeYield alongside nutrition.calories - so a value that is
  // merely ESTIMATED at runtime is deliberately not published here as fact.
  if (r.prepTime) ld.prepTime = r.prepTime;
  if (r.cookTime) ld.cookTime = r.cookTime;
  if (r.prepTime && r.cookTime) ld.totalTime = addDurations(r.prepTime, r.cookTime);
  if (r.recipeYield) ld.recipeYield = String(r.recipeYield);
  // </script> inside a JSON string would close the tag early.
  return JSON.stringify(ld).replace(/<\//g, '<\\/');
}

// Adds two ISO-8601 minute/hour durations (PT20M, PT1H30M) into one.
function addDurations(a, b) {
  const mins = (d) => {
    const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(String(d).trim().toUpperCase());
    return m ? (Number(m[1] || 0) * 60 + Number(m[2] || 0)) : 0;
  };
  const t = mins(a) + mins(b);
  if (!t) return undefined;
  const h = Math.floor(t / 60), m = t % 60;
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}`;
}

// --- the no-JavaScript fallback ------------------------------------------
//
// The prerendered files carry head metadata and an EMPTY <div id="root">. That
// is enough for a link-preview crawler, which reads meta tags and stops, and
// for Google, which renders JavaScript. It is nothing at all for a visitor with
// JavaScript off or a crawler that does not render — they get a blank page
// where a recipe should be.
//
// So the recipe is also written into the body as plain semantic HTML inside
// <noscript>. Browsers hide that entirely when scripting is on, so it costs a
// normal visitor nothing but bytes.
//
// The meal-set links matter as much as the recipe: without them these pages
// have little path between them. With them, the same fallback that serves a
// person with JavaScript off gives a non-rendering crawler a graph to walk.

const mealPath = (id) => `${BASE}meals/${id}/`;
const fallbackPath = (id) => `${BASE}r/${idToSlug(id)}/`;

// Renders one authored array as a list, starting a fresh list at every
// section/header marker so a sub-heading stays a sub-heading instead of
// becoming an item. `render` returns the already-escaped inner HTML of an <li>.
function fallbackList(items, tag, render) {
  const out = [];
  let open = false;
  const closeList = () => { if (open) { out.push(`</${tag}>`); open = false; } };
  for (const item of items) {
    if (item.type === 'section' || item.type === 'header') {
      closeList();
      out.push(`<h3>${esc(item.text ?? item.step ?? '')}</h3>`);
      continue;
    }
    if (!open) { out.push(`<${tag}>`); open = true; }
    out.push(`<li>${render(item)}</li>`);
  }
  closeList();
  return out;
}

// The other members of each meal set (src/data/mealSets.json) this recipe is in,
// one block per set, in set order. A recipe in no set gets none.
function mealBlocksFor(r) {
  const byId = new Map(displayRecipes.map((x) => [x.id, x]));
  return mealSets
    .filter((set) => set.recipes.includes(r.id))
    .map((set) => ({
      set,
      others: set.recipes.filter((id) => id !== r.id).map((id) => byId.get(id)).filter((x) => x && x.is_blank === false),
    }))
    .filter((b) => b.others.length);
}

function noscriptFor(r, related) {
  const parts = [`<h1>${esc(r.name)}</h1>`];
  // Directly under the name, the same words the app shows (DRAFT_LABEL).
  if (isDraft(r)) parts.push(`<p>${esc(DRAFT_LABEL)}</p>`);
  parts.push(`<p>${esc(describe(r))}</p>`);

  const ingredients = r.ingredients || [];
  if (ingredients.length) {
    parts.push('<h2>Ingredients</h2>');
    parts.push(...fallbackList(ingredients, 'ul', (i) => esc(i.text)));
  }

  const steps = r.instructions || [];
  if (steps.length) {
    parts.push('<h2>Method</h2>');
    parts.push(...fallbackList(steps, 'ol', (st) => {
      // Two authoring conventions (recipe.schema.json): classic carries a short
      // title in `step` and the real text in `detail`; grouped puts everything
      // in `step` and leaves `detail` empty. Emitting the title twice, or a
      // bare title with no method, would both be wrong.
      const detail = (st.detail || '').trim();
      return detail ? `<strong>${esc(st.step)}</strong> ${esc(detail)}` : esc(st.step);
    }));
  }

  for (const { set, others } of related) {
    parts.push(`<h2><a href="${esc(mealPath(set.id))}">Make it a meal</a></h2>`, `<p>${esc(set.name)} · ${set.recipes.length} recipes made to go together</p>`, '<ul>');
    for (const item of others) {
      parts.push(`<li><a href="${esc(fallbackPath(item.id))}">${esc(item.name)}</a></li>`);
    }
    parts.push('</ul>');
  }

  const indented = parts.map((line) => `      ${line}`).join('\n');
  return `<noscript>\n${indented}\n    </noscript>`;
}

function headFor(r, url) {
  // Shared with RecipeView, which sets the same title at runtime.
  const title = recipeDocumentTitle(r.name);
  const desc = headDescription(r);
  const img = imageFor(r);
  return [
    `<title>${esc(title)}</title>`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:title" content="${esc(r.name)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(imageAltFor(r))}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(r.name)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(img)}">`,
    `<script type="application/ld+json">${jsonLd(r, url)}</script>`,
  ].join('\n    ');
}

// The shell already carries a <title> and a site-level description. Strip both
// so the page's own pair is the only one on the page - a duplicate og:title is
// resolved by the crawler in an order nobody controls.
function injectIntoShell(head, noscript) {
  let html = shell
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+name="description"[^>]*>\s*/i, '');
  if (!/<\/head>/i.test(html)) {
    console.error('✗ prerender: dist/index.html has no </head> to inject into');
    process.exit(1);
  }
  html = html.replace(/<\/head>/i, `  ${head}\n  </head>`);

  // Injected BEFORE the mount point, so a reader that runs no JavaScript meets
  // the page first, and React still gets an untouched, empty #root.
  if (!/<div id="root">/i.test(html)) {
    console.error('✗ prerender: dist/index.html has no <div id="root"> to inject before');
    process.exit(1);
  }
  return html.replace(/<div id="root">/i, `${noscript}\n    <div id="root">`);
}

function pageFor(r, url, related) {
  return injectIntoShell(headFor(r, url), noscriptFor(r, related));
}

// --- the About page --------------------------------------------------------
//
// /about/ is a route in the app, so a direct load or a refresh needs a real
// file the same way /r/<slug>/ does. The words come from aboutCopy.js, the
// module AboutPage renders, so the file and the app say the same thing.

function aboutHead(url) {
  return [
    `<title>${esc(ABOUT_DOCUMENT_TITLE)}</title>`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="description" content="${esc(ABOUT_DESCRIPTION)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:title" content="${esc(ABOUT_DOCUMENT_TITLE)}">`,
    `<meta property="og:description" content="${esc(ABOUT_DESCRIPTION)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(PLACEHOLDER)}">`,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${esc(ABOUT_DOCUMENT_TITLE)}">`,
    `<meta name="twitter:description" content="${esc(ABOUT_DESCRIPTION)}">`,
  ].join('\n    ');
}

function aboutNoscript() {
  const parts = [`<h1>${esc(ABOUT_HEADING)}</h1>`];
  for (const p of ABOUT_INTRO) parts.push(`<p>${esc(p)}</p>`);
  parts.push(`<h2>${esc(ABOUT_FAQ_HEADING)}</h2>`);
  for (const { id, q, a } of ABOUT_FAQ) {
    parts.push(id ? `<h3 id="${esc(id)}">${esc(q)}</h3>` : `<h3>${esc(q)}</h3>`, `<p>${esc(a)}</p>`);
  }
  parts.push(
    `<p>${esc(ABOUT_INSTALL)}</p>`,
    `<p><a href="${esc(ABOUT_MAKER.href)}" target="_blank" rel="noopener noreferrer">${esc(ABOUT_MAKER.text)}</a></p>`,
  );
  const indented = parts.map((line) => `      ${line}`).join('\n');
  return `<noscript>\n${indented}\n    </noscript>`;
}

const ABOUT_URL = `${ORIGIN}about/`;
mkdirSync(join(dist, 'about'), { recursive: true });
writeFileSync(join(dist, 'about', 'index.html'), injectIntoShell(aboutHead(ABOUT_URL), aboutNoscript()), 'utf8');

// --- Learn to Cook ---------------------------------------------------------
//
// /learning-to-cook/ is a route in the app like /about/: each class with its
// lessons in order. Each <li> keeps its lesson's id, so an old
// /learning-to-cook/#<technique id> link lands on it with JavaScript off too
// (with it on, the app goes to the lesson). Every lesson has its own page under
// it, with the whole lesson in <noscript> in the order LessonPage renders it.
// The words come from techniques.json, classes.json and learningCopy.js, the
// files the app reads. Not part of any recipe's JSON-LD.

const LEARNING_URL = `${ORIGIN}learning-to-cook/`;
const lessonUrl = (id) => `${LEARNING_URL}${id}/`;

function learningHead({ title, description, url, type }) {
  return [
    `<title>${esc(title)}</title>`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="description" content="${esc(description)}">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(PLACEHOLDER)}">`,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
  ].join('\n    ');
}

const noscriptBlock = (parts) => `<noscript>\n${parts.map((line) => `      ${line}`).join('\n')}\n    </noscript>`;
const linkTo = (url, text) => `<a href="${esc(url)}">${esc(text)}</a>`;
const bullets = (lines) => ['<ul>', ...lines.map((html) => `  <li>${html}</li>`), '</ul>'];

const lessonsById = new Map(techniques.map((t) => [t.id, t]));

function learningNoscript() {
  const parts = [`<h1>${esc(LEARNING_HEADING)}</h1>`, `<p>${esc(LEARNING_INTRO)}</p>`];
  for (const group of classes) {
    parts.push(`<h2>${esc(group.title)}</h2>`, `<p>${esc(group.summary)}</p>`, '<ol>');
    for (const id of group.lessons) {
      const t = lessonsById.get(id);
      parts.push(`  <li id="${esc(id)}">${linkTo(lessonUrl(id), t.title)}. ${esc(t.summary)} (${esc(minutesText(t.minutes))})</li>`);
    }
    parts.push('</ol>');
  }
  return noscriptBlock(parts);
}

function lessonNoscript(t) {
  const place = lessonPlaceIn(classes, t.id);
  const recipeLink = (r) => linkTo(`${ORIGIN}r/${idToSlug(r.id)}/`, r.name);
  const practice = published.find((r) => r.id === t.practice.recipe);
  const others = recipesUsingTechnique(t.id, published).filter((r) => r !== practice);
  const neighbour = (label, id) => (id ? [`<p>${esc(label)}: ${linkTo(lessonUrl(id), lessonsById.get(id).title)}</p>`] : []);
  return noscriptBlock([
    `<p>${linkTo(LEARNING_URL, LEARNING_HEADING)}</p>`,
    `<p>${esc(lessonNumberText(place))} · ${esc(t.kicker)}</p>`,
    `<h1>${esc(t.title)}</h1>`,
    `<p>${esc(t.summary)}</p>`,
    `<p>${esc(minutesText(t.minutes))} · ${esc(t.level)}</p>`,
    `<h2>${esc(LESSON_NEEDS)}</h2>`,
    ...bullets(t.needs.map(esc)),
    `<p>${esc(t.intro)}</p>`,
    ...t.diagrams.map((d) => `<img src="${esc(`${ORIGIN}${d.src}`)}" alt="${esc(d.alt)}">`),
    `<h2>${esc(LESSON_STEPS)}</h2>`,
    '<ol>',
    ...t.steps.map((s) => `  <li><strong>${esc(s.step)}</strong> ${esc(s.detail)}${s.why ? ` <em>${esc(s.why)}</em>` : ''}</li>`),
    '</ol>',
    ...(t.extra ? [`<h2>${esc(t.extra.title)}</h2>`, ...t.extra.text.map((p) => `<p>${esc(p)}</p>`)] : []),
    `<h2>${esc(LESSON_MISTAKES)}</h2>`,
    ...bullets(t.mistakes.map((m) => `<strong>${esc(m.problem)}</strong> ${esc(m.cause)}. <strong>Fix:</strong> ${esc(m.fix)}.`)),
    `<h2>${esc(LESSON_SAFETY)}</h2>`,
    ...bullets(t.safety.map(esc)),
    `<h2>${esc(LESSON_PRACTICE)}</h2>`,
    `<p>${recipeLink(practice)}. ${esc(t.practice.why)}</p>`,
    ...(others.length ? [`<h2>${esc(LESSON_USED_IN)}</h2>`, ...bullets(others.map(recipeLink))] : []),
    `<h2>${esc(LESSON_SOURCES)}</h2>`,
    ...bullets(t.sources.map((s) => (s.url ? linkTo(s.url, s.name) : esc(s.name)))),
    ...neighbour(LESSON_PREVIOUS, place.prevId),
    ...neighbour(LESSON_NEXT, place.nextId),
  ]);
}

mkdirSync(join(dist, 'learning-to-cook'), { recursive: true });
writeFileSync(
  join(dist, 'learning-to-cook', 'index.html'),
  injectIntoShell(learningHead({
    title: LEARNING_DOCUMENT_TITLE, description: LEARNING_DESCRIPTION, url: LEARNING_URL, type: 'website',
  }), learningNoscript()),
  'utf8',
);

const lessonUrls = [];
for (const id of classes.flatMap((c) => c.lessons)) {
  const t = lessonsById.get(id);
  const url = lessonUrl(id);
  mkdirSync(join(dist, 'learning-to-cook', id), { recursive: true });
  writeFileSync(
    join(dist, 'learning-to-cook', id, 'index.html'),
    injectIntoShell(learningHead({
      title: recipeDocumentTitle(t.title), description: t.summary, url, type: 'article',
    }), lessonNoscript(t)),
    'utf8',
  );
  lessonUrls.push(url);
}

// --- the Meals page, and a page per meal ----------------------------------
//
// /meals/ and /meals/<id>/ are routes in the app like /about/. The preview
// image is the same collage the page shows (utils/mealCollage.js), and the
// plan in the <noscript> is worked out by the function the page runs.

const MEALS_URL = `${ORIGIN}meals/`;
const mealUrl = (id) => `${MEALS_URL}${id}/`;
const recipeRowById = new Map(displayRecipes.map((r) => [r.id, r]));
const mealRows = (set) => set.recipes.map((id) => recipeRowById.get(id)).filter((r) => r && r.is_blank === false);

// 1200x630, like every other preview. Null when no recipe in it has a photo.
async function mealImage(set) {
  const withPhoto = mealRows(set).filter((r) => photoSources.has(idToSlug(r.id))).slice(0, COLLAGE_MAX);
  if (!withPhoto.length) return null;
  const [cw, ch] = [1200 / COLLAGE_COLS, 630 / COLLAGE_ROWS];
  const tiles = await Promise.all(collageCells(withPhoto.length).map(async (c, i) => ({
    input: await sharp(photoSources.get(idToSlug(withPhoto[i].id))).rotate()
      .resize(c.w * cw, c.h * ch, { fit: 'cover' }).toBuffer(),
    left: c.x * cw,
    top: c.y * ch,
  })));
  mkdirSync(join(dist, 'og', 'meals'), { recursive: true });
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#fffbf5' } })
    .composite(tiles).jpeg({ quality: 80 }).toFile(join(dist, 'og', 'meals', `${set.id}.jpg`));
  const ai = withPhoto.some((r) => photoCredit(r.id).ai);
  return {
    url: `${ORIGIN}og/meals/${set.id}.jpg`,
    alt: ai ? `AI-generated images of the recipes in ${set.name}` : `The recipes in ${set.name}`,
  };
}

function mealHead({ title, name, desc, url, image }) {
  return [
    `<title>${esc(title)}</title>`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:title" content="${esc(name)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(image?.url ?? PLACEHOLDER)}">`,
    ...(image ? [
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
      `<meta property="og:image:alt" content="${esc(image.alt)}">`,
    ] : []),
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${esc(name)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(image?.url ?? PLACEHOLDER)}">`,
  ].join('\n    ');
}

const listOf = (lines, tag = 'ul') => [`<${tag}>`, ...lines.map((l) => `  <li>${l}</li>`), `</${tag}>`];

function mealNoscript(set) {
  const rows = mealRows(set);
  const plan = mealPlan(rows);
  const parts = [
    `<h1>${esc(set.name)}</h1>`,
    `<p>${esc(mealCountLine(rows.length))}</p>`,
    `<h2>${esc(MEAL_RECIPES_HEADING)}</h2>`,
    ...listOf(rows.map((r) => `<a href="${esc(fallbackPath(r.id))}">${esc(r.name)}</a>${r.recipeYield ? ` (${esc(r.recipeYield)})` : ''}`)),
    `<h2>${esc(PLAN_HEADING)}</h2>`,
  ];
  if (set.note) parts.push(`<p>${esc(set.note)}</p>`);
  const timed = (l) => `<strong>${esc(l.when)}:</strong> ${esc(l.text)}`;
  if (plan.early.length) parts.push(`<h3>${esc(PLAN_EARLY)}</h3>`, ...listOf(plan.early.map(timed)));
  if (plan.ahead.length) {
    parts.push(`<h3>${esc(PLAN_AHEAD)}</h3>`, ...listOf(plan.ahead.map((l) => `<strong>${esc(l.name)}:</strong> ${esc(l.quote)}`)));
  }
  parts.push(`<h3>${esc(PLAN_DAY)}</h3>`, ...listOf([...plan.day.map(timed), esc(PLAN_READY)], 'ol'));
  if (plan.oven.length) parts.push(`<h3>${esc(PLAN_OVEN)}</h3>`, ...listOf(plan.oven.map(esc)));
  parts.push(`<p>${esc(PLAN_FOOTNOTE)}</p>`, `<p><a href="${esc(`${BASE}meals/`)}">All meals</a></p>`);
  return noscriptBlock(parts);
}

const mealUrls = [];
let mealsImage = null;
for (const set of mealSets) {
  const image = await mealImage(set);
  mealsImage ??= image;
  const url = mealUrl(set.id);
  mkdirSync(join(dist, 'meals', set.id), { recursive: true });
  writeFileSync(join(dist, 'meals', set.id, 'index.html'), injectIntoShell(
    mealHead({
      title: mealDocumentTitle(set.name),
      name: set.name,
      desc: truncate(mealDescription(mealRows(set).map((r) => r.name)), 155),
      url,
      image,
    }),
    mealNoscript(set),
  ), 'utf8');
  mealUrls.push(url);
}
mkdirSync(join(dist, 'meals'), { recursive: true });
writeFileSync(join(dist, 'meals', 'index.html'), injectIntoShell(
  mealHead({ title: MEALS_DOCUMENT_TITLE, name: MEALS_HEADING, desc: MEALS_INTRO, url: MEALS_URL, image: mealsImage }),
  noscriptBlock([
    `<h1>${esc(MEALS_HEADING)}</h1>`,
    `<p>${esc(MEALS_INTRO)}</p>`,
    ...listOf(mealSets.map((set) => `<a href="${esc(mealPath(set.id))}">${esc(set.name)}</a>: ${esc(mealDescription(mealRows(set).map((r) => r.name)))}`)),
  ]),
), 'utf8');

// --- the Chef's Drafts page ------------------------------------------------
//
// /drafts/ is a route in the app like /about/, so it gets a real file for a
// direct load or a refresh. It is Adam's own reference, not part of the
// Cookbook: noindex, and never in the sitemap.

const DRAFTS_URL = `${ORIGIN}drafts/`;

function draftsHead(url) {
  return [
    `<title>${esc(DRAFTS_DOCUMENT_TITLE)}</title>`,
    '<meta name="robots" content="noindex">',
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="description" content="${esc(DRAFTS_INTRO)}">`,
  ].join('\n    ');
}

function draftsNoscript() {
  const parts = ["<h1>Chef&#39;s Drafts</h1>", `<p>${esc(DRAFTS_INTRO)}</p>`, '<ul>'];
  for (const r of publishedDrafts) {
    parts.push(`  <li><a href="${esc(`${ORIGIN}r/${idToSlug(r.id)}/`)}">${esc(r.name)}</a> - ${esc(DRAFT_LABEL)}</li>`);
  }
  parts.push('</ul>');
  if (plannedRecipes.length) {
    parts.push(`<h2>${esc(PLANNED_HEADING)}</h2>`, `<p>${esc(PLANNED_INTRO)}</p>`, '<ul>');
    for (const r of plannedRecipes) {
      const label = publicHeading(r.section);
      parts.push(`  <li>${esc(r.name)}${label ? ` (${esc(label)})` : ''}</li>`);
    }
    parts.push('</ul>');
  }
  const indented = parts.map((line) => `      ${line}`).join('\n');
  return `<noscript>\n${indented}\n    </noscript>`;
}

mkdirSync(join(dist, 'drafts'), { recursive: true });
writeFileSync(join(dist, 'drafts', 'index.html'), injectIntoShell(draftsHead(DRAFTS_URL), draftsNoscript()), 'utf8');

// --- write -----------------------------------------------------------------

// Sitemap URLs: Cookbook pages only.
const urls = [];
for (const r of published) {
  const slug = idToSlug(r.id);
  const url = `${ORIGIN}r/${slug}/`;
  const dir = join(dist, 'r', slug);
  mkdirSync(dir, { recursive: true });
  // The same meal sets the app renders (mealSets.json), as real links.
  const related = mealBlocksFor(r);
  writeFileSync(join(dir, 'index.html'), pageFor(r, url, related), 'utf8');
  if (!isDraft(r)) urls.push(url);
}

// --- redirects for removed records ---------------------------------------
//
// A removed id (recipes.ids.json `removed`) keeps its old URL working: its
// /r/<slug>/ becomes a redirect to the successor's page, or to the site root
// when `to` is null. A record that displayed as N versions also had
// /r/<id>--v1..N/ pages, so those redirect too when `versions` says how many.
// Redirect pages are noindex and never go in the sitemap.

function redirectPage(target) {
  const t = esc(target);
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    `  <title>${esc(SITE_NAME)}</title>`,
    '  <meta name="robots" content="noindex">',
    `  <link rel="canonical" href="${t}">`,
    `  <meta http-equiv="refresh" content="0; url=${t}">`,
    // `target` is ORIGIN + an [a-z0-9-] slug, so it can never contain `</`.
    `  <script>location.replace(${JSON.stringify(target)})</script>`,
    '</head>',
    '<body>',
    `  <p>This recipe has moved. <a href="${t}">Continue</a>.</p>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

const displayIds = new Set(displayRecipes.map((r) => r.id));
let redirects = 0;
for (const [removedId, entry] of Object.entries(idManifest.removed ?? {})) {
  const to = entry?.to ?? null;
  const landing = to && displayIds.has(to) ? to : null;
  if (to && !landing) {
    console.error(`✗ prerender: removed "${removedId}" names successor "${to}", which has no display row`);
    process.exit(1);
  }
  const target = landing ? `${ORIGIN}r/${idToSlug(landing)}/` : ORIGIN;
  const ids = [removedId];
  const versions = Number.isInteger(entry?.versions) ? entry.versions : 0;
  for (let n = 1; n <= versions; n++) ids.push(`${removedId}::v${n}`);
  for (const id of ids) {
    const dir = join(dist, 'r', idToSlug(id));
    if (existsSync(join(dir, 'index.html'))) {
      console.error(`✗ prerender: redirect for removed "${id}" would overwrite a live page`);
      process.exit(1);
    }
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), redirectPage(target), 'utf8');
    redirects++;
  }
}

// Deep links that miss a prerendered file (a blank recipe, a stale id) land on
// the app instead of a dead end. GitHub Pages serves 404.html for any path that
// is not a real file, and it returns HTTP 404 - which is correct for an unknown
// recipe and is why this is a human fallback, not a preview strategy.
writeFileSync(join(dist, '404.html'), shell, 'utf8');

const sitemap =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  [ORIGIN, ABOUT_URL, LEARNING_URL, ...lessonUrls, MEALS_URL, ...mealUrls, ...urls].map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n') +
  '\n</urlset>\n';
writeFileSync(join(dist, 'sitemap.xml'), sitemap, 'utf8');
writeFileSync(
  join(dist, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}sitemap.xml\n`,
  'utf8',
);

console.log(
  `✓ prerender - ${published.length} recipe pages from ${displayRecipes.length} display rows ` +
  `(${recipes.length} records, ${displayRecipes.length - published.length} blank/skipped), ` +
  `${ogMade.size} photo preview${ogMade.size === 1 ? '' : 's'}, ` +
  `${redirects} redirect${redirects === 1 ? '' : 's'}, about page, learning page, ${lessonUrls.length} lesson${lessonUrls.length === 1 ? '' : 's'}, ` +
  `${mealUrls.length} meal page${mealUrls.length === 1 ? '' : 's'}, drafts page, sitemap + robots.txt + 404.html written`,
);

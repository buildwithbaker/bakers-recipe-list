// The document title for a recipe, in ONE place. scripts/prerender.mjs writes it
// into every /r/<slug>/ file and RecipeView sets it at runtime, so the browser
// tab, history and bookmarks name the recipe whichever way it was reached - a
// crawler reading the file, a first visit, or a returning visitor whose service
// worker served the generic shell.
export const SITE_NAME = "Baker's Recipe List";

export function recipeDocumentTitle(name) {
  return `${name} — ${SITE_NAME}`;
}

// The About page's title, built the same way as a recipe's. prerender.mjs
// writes it into dist/about/index.html (title and og:title) and AboutPage sets
// it at runtime.
export const ABOUT_DOCUMENT_TITLE = recipeDocumentTitle('About');

export const DRAFTS_DOCUMENT_TITLE = recipeDocumentTitle("Chef's Drafts");

// The Meals page, and one meal's page.
export const MEALS_DOCUMENT_TITLE = recipeDocumentTitle('Meals');
export const mealDocumentTitle = recipeDocumentTitle;

// The Learn to Cook class page's title, same recipe as About's. A lesson's is
// recipeDocumentTitle(lesson.title).
export const LEARNING_DOCUMENT_TITLE = recipeDocumentTitle('Learn to Cook');

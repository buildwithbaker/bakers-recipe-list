import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  recipeDocumentTitle,
  ABOUT_DOCUMENT_TITLE,
  DRAFTS_DOCUMENT_TITLE,
  MEALS_DOCUMENT_TITLE,
  LEARNING_DOCUMENT_TITLE,
  mealDocumentTitle,
} from './siteTitle.js';

// The site's own titles and description use a plain hyphen, never a long
// dash (U+2014) or an en dash (U+2013).
const LONG_DASH = /[\u2013\u2014]/;
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('no long dash in the site wording', () => {
  it('page titles', () => {
    const titles = [
      recipeDocumentTitle('Lasagna'),
      mealDocumentTitle('Meatloaf supper'),
      ABOUT_DOCUMENT_TITLE,
      DRAFTS_DOCUMENT_TITLE,
      MEALS_DOCUMENT_TITLE,
      LEARNING_DOCUMENT_TITLE,
    ];
    for (const title of titles) expect(title, title).not.toMatch(LONG_DASH);
  });

  it('the description in index.html', () => {
    const desc = /<meta name="description" content="([^"]*)"/.exec(read('../../index.html'))?.[1];
    expect(desc).toBeTruthy();
    expect(desc).not.toMatch(LONG_DASH);
  });

  it('the app manifest description in vite.config.js', () => {
    const desc = /description:\s*"([^"]*)"/.exec(read('../../vite.config.js'))?.[1];
    expect(desc).toBeTruthy();
    expect(desc).not.toMatch(LONG_DASH);
  });
});

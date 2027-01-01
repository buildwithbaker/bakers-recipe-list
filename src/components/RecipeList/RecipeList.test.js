// Written without JSX: the suite only collects *.test.js.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import RecipeList from './RecipeList.jsx';

const render = () => renderToString(createElement(RecipeList, {
  onViewRecipe: () => {}, searchQuery: '', onSearch: () => {},
  category: '', onCategoryChange: () => {},
}));

// The chip row's buttons, in order, as their visible text.
function chipRow(html) {
  const row = html.match(/aria-label="Categories and filters">([\s\S]*?)<\/div>/)[1];
  return [...row.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)]
    .map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\d+$/, '').trim());
}

describe('category chip row', () => {
  it('leads with Filters, then Quickest first, and ends with Surprise me', () => {
    const chips = chipRow(render());
    expect(chips[0]).toBe('Filters');
    expect(chips[1]).toBe('Quickest first');
    expect(chips[2]).toBe('All');
    expect(chips.at(-1)).toBe('Surprise me');
  });

  it('keeps the Filters button a dialog opener with a pressed state', () => {
    const html = render();
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*aria-pressed="false"[^>]*>.*?Filters/);
  });

  // The Cookbook / For Review / To Try switcher was removed on 2026-10-02.
  it('renders no collection switcher', () => {
    const html = render();
    expect(html).not.toMatch(/aria-label="Collections"/);
    expect(html).not.toMatch(/For Review|To Try/);
  });
});

describe('category headers', () => {
  // The header is the category name and its recipe count, nothing else. The
  // "N more planned" text was removed on 2026-12-24; the Chef's Drafts page
  // still lists the planned recipes by name (DraftsPage.dom.test.jsx).
  it('shows the name and the count only', () => {
    const html = render();
    const heads = [...html.matchAll(/<div class="[^"]*groupHead[^"]*">([\s\S]*?)<\/div>/g)].map((m) => m[1]);
    expect(heads.length).toBeGreaterThan(0);
    for (const head of heads) {
      expect(head).toMatch(/^<h2 id="g-[^"]+">[\s\S]*<\/h2>$/);
      // Tags to bars: |Name|12| and nothing after the count.
      expect(head.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')).toMatch(/^\|[^|]+\|\d+\|$/);
    }
  });

  it('says nothing about planned recipes anywhere on the list', () => {
    expect(render()).not.toMatch(/planned/i);
  });
});

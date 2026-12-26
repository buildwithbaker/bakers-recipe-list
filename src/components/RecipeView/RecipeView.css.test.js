// The ingredient box, read as source: there is no layout in this suite, so it
// checks the rules rather than how a browser applies them (the same approach
// as styles/touch.test.js).
//
// On a wide screen the box used to be pinned with a max-height and its own
// scrollbar. It now grows with its list and the page scrolls as one.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const CSS = readFileSync('src/components/RecipeView/RecipeView.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Every declaration block whose selector list names `.ingredients` itself
// (not .ingredientsFoo, and not a descendant such as `.ingredients li`).
function ingredientBlocks(css) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map((s) => s.trim());
    if (selectors.some((s) => /(^|\s)\.ingredients$/.test(s))) out.push(m[2]);
  }
  return out;
}

describe('recipe ingredient box', () => {
  const blocks = ingredientBlocks(CSS);

  it('finds the rule it is checking', () => {
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.join('\n')).toMatch(/border-radius/);
  });

  it('has no scrollbar of its own and no height limit, at any width', () => {
    for (const block of blocks) {
      expect(block).not.toMatch(/overflow(-y)?\s*:/);
      expect(block).not.toMatch(/max-height\s*:/);
      expect(block).not.toMatch(/(^|[;\s])height\s*:/);
    }
  });

  it('is not pinned while the page scrolls', () => {
    for (const block of blocks) expect(block).not.toMatch(/position\s*:\s*(sticky|fixed)/);
  });

  it('still sits beside the method on a wide screen', () => {
    const wide = CSS.match(/@container \(min-width: 760px\)\s*\{([\s\S]*?)\n\}/);
    expect(wide).not.toBeNull();
    expect(wide[1]).toMatch(/\.columns\s*\{[^}]*grid-template-columns/);
  });
});

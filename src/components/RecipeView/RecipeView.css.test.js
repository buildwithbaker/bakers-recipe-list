// The ingredient box, read as source: there is no layout in this suite, so it
// checks the rules rather than how a browser applies them (the same approach
// as styles/touch.test.js).
//
// On a wide screen the box used to be pinned with a max-height and its own
// scrollbar. It now grows with its list and the page scrolls as one.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const CSS = readFileSync('src/components/RecipeView/RecipeView.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Every declaration block whose selector list names `.<name>` itself (for
// ingredients: not .ingredientsFoo, and not a descendant such as
// `.ingredients li`).
function blocksFor(name, css = CSS) {
  const own = new RegExp(String.raw`(^|\s)\.${name}$`);
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map((s) => s.trim());
    if (selectors.some((s) => own.test(s))) out.push(m[2]);
  }
  return out;
}

describe('recipe ingredient box', () => {
  const blocks = blocksFor('ingredients');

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

// A web address in a note is one long word. It must break at the edge rather
// than push the page wider than a phone. `break-word` is not enough: it leaves
// the grid column as wide as the longest word.
describe('long words in the recipe body', () => {
  for (const name of ['step', 'noteList']) {
    it(`wrap in .${name}`, () => {
      const blocks = blocksFor(name);
      expect(blocks.length).toBeGreaterThan(0);
      expect(blocks.join('\n')).toMatch(/overflow-wrap\s*:\s*anywhere/);
    });

    it(`are not cut, hidden or hyphenated in .${name}`, () => {
      for (const block of blocksFor(name)) {
        expect(block).not.toMatch(/word-break\s*:|hyphens\s*:|text-overflow\s*:|overflow(-x)?\s*:|white-space\s*:\s*nowrap/);
      }
    });
  }
});

describe('print', () => {
  it('leaves no room under the recipe, which could spill onto a blank sheet', () => {
    const print = CSS.slice(CSS.indexOf('@media print'));
    expect(print).toMatch(/\.body\s*\{[^}]*padding-bottom:\s*0;/);
  });
});

// Rules read as source, like touch.test.js: jsdom applies no layout, so these
// hold the rules in place. What they do was checked in Chrome, Firefox and
// WebKit when they were written (2026-12-27).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const read = (f) => strip(readFileSync(f, 'utf8'));
const cssFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  if (e.isDirectory()) return cssFiles(p);
  return p.endsWith('.css') ? [p] : [];
});

describe('scrolling', () => {
  // On the page it animates every "start at the top" and every Back, which left
  // pages part-way down in WebKit and lost your place on a quick Back.
  it('no stylesheet turns on smooth scrolling', () => {
    const files = cssFiles('src');
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter((f) => /scroll-behavior:\s*smooth/.test(read(f)))).toEqual([]);
  });
});

describe('the search box X', () => {
  const css = read('src/components/SearchBar/SearchBar.module.css');

  // The global pressed rule replaces the centring transform unless this one is
  // stronger, and then the button drops out from under the pointer.
  it('stays where it is while it is pressed', () => {
    expect(css).toMatch(/\.clear\s*\{[^}]*transform:\s*translateY\(-50%\);/);
    expect(css).toMatch(/\.search \.clear:active\s*\{\s*transform:\s*translateY\(-50%\);\s*\}/);
  });
});

describe('the masthead fits its width', () => {
  it('tabs are words only from 720px until the name fits beside full tabs', () => {
    const css = read('src/components/TabBar/TabBar.module.css');
    expect(css).toMatch(/@media \(min-width: 720px\) and \(max-width: 839\.98px\)\s*\{[\s\S]*?\.header \.icon svg\s*\{\s*display:\s*none;/);
  });

  // Beside the icon it covered the "S" of "Shopping". The phone bar is not .header.
  it('the shopping count sits on the corner of a header tab', () => {
    const css = read('src/components/TabBar/TabBar.module.css');
    const rules = css.slice(0, css.indexOf('@media (min-width: 720px) and'));
    expect(rules).toMatch(/\.header \.tab\s*\{\s*position:\s*relative;/);
    expect(rules).toMatch(/\.header \.icon\s*\{\s*position:\s*static;/);
    expect(rules).toMatch(/\.header \.badge\s*\{\s*top:\s*-6px;\s*right:\s*-4px;\s*left:\s*auto;/);
  });

  it('the name is smaller on the narrowest phones', () => {
    const css = read('src/components/Masthead/Masthead.module.css');
    expect(css).toMatch(/@media \(max-width: 359\.98px\)\s*\{\s*\.wordmark\s*\{\s*font-size:\s*var\(--t-lg\);/);
  });
});

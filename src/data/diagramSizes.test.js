// A drawing's size in techniques.json is the drawing's own size. A wrong one
// would stretch the space held for it and move the page when it arrives.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const techniques = JSON.parse(readFileSync('src/data/techniques.json', 'utf8'));
const diagrams = techniques.flatMap((t) => t.diagrams);

describe('lesson drawings', () => {
  it('there are some', () => { expect(diagrams.length).toBeGreaterThan(0); });

  it.each(diagrams.map((d) => [d.src, d]))('%s is 400 wide and as tall as it says', (src, d) => {
    const svg = readFileSync(`public/${src}`, 'utf8');
    expect(svg.match(/viewBox="([^"]*)"/)[1]).toBe(`0 0 400 ${d.height}`);
  });
});

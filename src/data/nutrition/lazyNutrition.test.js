// The nutrition data must not ride along with the list. Two guards:
//
// 1. The static import graph. Everything reachable from main.jsx through
//    static imports ends up in what the home page downloads. This walks that
//    graph from source and fails if it reaches nutritionData.js or either JSON
//    file. A dynamic import() is NOT followed: that is the one allowed way in.
// 2. The loader: one load, shared; a failure is not remembered.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, it, expect, vi } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '..', '..');
const rel = (file) => relative(src, file).split('\\').join('/');

const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

// Static specifiers only: `import x from '...'`, `import '...'`, `export ... from '...'`.
// `import('...')` has a parenthesis before the quote and never matches.
function staticSpecifiers(code) {
  const out = [];
  const clean = stripComments(code);
  const re = /(?:^|[\n;])\s*(?:import|export)\s+(?:[^'"()]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(clean))) out.push(m[1]);
  return out;
}

function resolveSpecifier(from, spec) {
  if (!spec.startsWith('.')) return null; // a package: no nutrition data in node_modules
  const base = resolve(dirname(from), spec);
  for (const candidate of [base, `${base}.js`, `${base}.jsx`, join(base, 'index.js')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`cannot resolve "${spec}" from ${rel(from)}`);
}

// Every file reachable from `entry` through static imports.
function staticGraph(entry) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.(js|jsx|mjs)$/.test(file)) continue;
    for (const spec of staticSpecifiers(readFileSync(file, 'utf8'))) {
      const next = resolveSpecifier(file, spec);
      if (next) queue.push(next);
    }
  }
  return new Set([...seen].map(rel));
}

const DATA_FILES = ['data/nutrition/nutritionData.js', 'data/nutrition/foods.json', 'data/nutrition/lines.json'];

describe('the nutrition data stays off the list path', () => {
  const fromMain = staticGraph(join(src, 'main.jsx'));

  it('the walker follows static imports, JSON included (so a clean result means something)', () => {
    // Known positives: the walker must find these or its silence proves nothing.
    expect(fromMain.has('App.jsx')).toBe(true);
    expect(fromMain.has('data/recipes.json')).toBe(true);
    expect(fromMain.has('components/RecipeView/RecipeView.jsx')).toBe(true);
    expect(fromMain.has('hooks/useMacroEstimate.js')).toBe(true);
    expect(fromMain.has('data/nutrition/loadNutrition.js')).toBe(true);
    const fromData = staticGraph(join(src, 'data', 'nutrition', 'nutritionData.js'));
    expect(fromData.has('data/nutrition/foods.json')).toBe(true);
    expect(fromData.has('data/nutrition/lines.json')).toBe(true);
  });

  it('does not treat a dynamic import() as a static one', () => {
    expect(staticSpecifiers("const a = import('./x.js');\nimport b from './y.js';\nexport { c } from './z.js';\nimport './side.css';"))
      .toEqual(['./y.js', './z.js', './side.css']);
  });

  it.each(DATA_FILES)('nothing main.jsx imports statically reaches %s', (file) => {
    expect(fromMain.has(file)).toBe(false);
  });

  it('no import.meta.glob on the list path can pull the data in', () => {
    for (const file of fromMain) {
      if (!/\.(js|jsx)$/.test(file)) continue;
      const code = stripComments(readFileSync(join(src, file), 'utf8'));
      for (const m of code.matchAll(/import\.meta\.glob\(([^)]*)\)/g)) {
        expect(`${file}: ${m[1]}`).not.toMatch(/nutrition/);
      }
    }
  });

  it('the only way in is the dynamic import in loadNutrition.js', () => {
    const loader = stripComments(readFileSync(join(here, 'loadNutrition.js'), 'utf8'));
    expect(loader).toMatch(/import\('\.\/nutritionData\.js'\)/);
    // Nothing else in src/ (tests aside) names the data module or the JSON files in an import.
    const importers = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const file = join(dir, name);
        if (statSync(file).isDirectory()) { walk(file); continue; }
        if (!/\.(js|jsx)$/.test(name) || /\.test\.jsx?$/.test(name)) continue;
        const code = stripComments(readFileSync(file, 'utf8'));
        if (/(?:from\s*|import\s*\(?\s*)['"][^'"]*(?:nutritionData\.js|nutrition\/foods\.json|nutrition\/lines\.json|\.\/foods\.json|\.\/lines\.json)['"]/.test(code)) {
          importers.push(rel(file));
        }
      }
    };
    walk(src);
    expect(importers.sort()).toEqual(['data/nutrition/loadNutrition.js', 'data/nutrition/nutritionData.js']);
  });

  it('the data module carries data only, so its chunk does not change when app code does', () => {
    const fromData = staticGraph(join(src, 'data', 'nutrition', 'nutritionData.js'));
    expect([...fromData].sort()).toEqual([...DATA_FILES].sort());
  });
});

describe('loadNutrition', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock('./nutritionData.js');
  });

  it('has nothing until asked, then loads the data once and shares it', async () => {
    const { loadNutrition, loadedNutrition } = await import('./loadNutrition.js');
    expect(loadedNutrition()).toBe(null);
    const first = loadNutrition();
    expect(loadNutrition()).toBe(first);
    const data = await first;
    expect(Object.keys(data.foods).length).toBeGreaterThan(0);
    expect(data.lines.lasagna.lines).toBeTruthy();
    expect(loadedNutrition()).toBe(data);
    expect(loadNutrition()).toBe(first);
  });

  it('does not remember a failed load: the next call tries again', async () => {
    let attempts = 0;
    vi.doMock('./nutritionData.js', () => {
      attempts += 1;
      throw new Error('chunk did not load');
    });
    const { loadNutrition, loadedNutrition } = await import('./loadNutrition.js');
    const first = loadNutrition();
    await expect(first).rejects.toThrow();
    expect(loadedNutrition()).toBe(null);
    const second = loadNutrition();
    expect(second).not.toBe(first);
    await expect(second).rejects.toThrow();
    expect(attempts).toBe(2);
  });
});

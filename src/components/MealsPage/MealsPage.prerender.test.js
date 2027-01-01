// /meals/ and /meals/<id>/ as GitHub Pages serves them: the REAL
// scripts/prerender.mjs over a fixture tree (BRL_PRERENDER_ROOT), like the
// Learn to Cook test. One recipe has a photo, so the collage is made for real.
import { afterAll, describe, it, expect, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { MEALS_INTRO } from './mealsCopy.js';

// This file starts the real prerender script as a child process, slow on a busy CI machine.
vi.setConfig({ testTimeout: 30_000 });

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const ORIGIN = 'https://buildwithbaker.github.io/bakers-recipe-list/';
const SHELL =
  '<!doctype html><html><head><title>Shell</title><meta name="description" content="shell">' +
  '</head><body><div id="root"></div></body></html>';
const recipe = (id, name, detail, extra = {}) => ({
  id, name, section: 'SIDES', category: 'Sides', source: 'Original', tags: [], is_blank: false,
  ingredients: [{ type: 'item', text: '1 egg' }], instructions: [{ step: 'Cook', detail }],
  prepTime: 'PT10M', cookTime: 'PT30M', recipeYield: '4 servings', ...extra,
});

const root = mkdtempSync(join(tmpdir(), 'brl-meals-'));
afterAll(() => {
  try { rmSync(root, { recursive: true, force: true }); } catch { /* best effort */ }
});
const data = (name, value) => writeFileSync(join(root, 'src', 'data', name), JSON.stringify(value));
mkdirSync(join(root, 'dist'), { recursive: true });
mkdirSync(join(root, 'src', 'data'), { recursive: true });
mkdirSync(join(root, 'src', 'photos'), { recursive: true });
writeFileSync(join(root, 'dist', 'index.html'), SHELL);
data('recipes.json', [
  recipe('first-dish', 'First & Best', 'Bake at 350°F.'),
  recipe('second-dish', 'Second Dish', 'Bake at 425°F.'),
  recipe('third-dish', 'Third Dish', 'Stir.'),
]);
data('techniques.json', []);
data('classes.json', []);
data('recipes.ids.json', { ids: {}, renamed: {}, removed: {} });
data('mealSets.json', [
  { id: 'photo-meal', name: 'Photo <meal>', recipes: ['first-dish', 'second-dish'], note: 'Bake the first one first.' },
  { id: 'plain-meal', name: 'Plain meal', recipes: ['second-dish', 'third-dish'] },
]);
await sharp({ create: { width: 400, height: 300, channels: 3, background: '#884422' } })
  .jpeg().toFile(join(root, 'src', 'photos', 'first-dish.jpg'));

const res = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'prerender.mjs')], {
  encoding: 'utf8',
  env: { ...process.env, BRL_PRERENDER_ROOT: root },
});
const read = (...p) => readFileSync(join(root, 'dist', ...p), 'utf8');

describe('prerendered meals', () => {
  it('runs cleanly', () => {
    expect(`${res.stdout}${res.stderr}`).toMatch(/2 meal pages/);
    expect(res.status).toBe(0);
  });

  it('gives each meal its own title, description, address and 1200x630 collage', async () => {
    const html = read('meals', 'photo-meal', 'index.html');
    expect(html).toContain('<title>Photo &lt;meal&gt; - Baker&#39;s Recipe List</title>');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain('<meta property="og:description" content="2 recipes made to go together: First &amp; Best and Second Dish.">');
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}meals/photo-meal/">`);
    expect(html).toContain(`<meta property="og:image" content="${ORIGIN}og/meals/photo-meal.jpg">`);
    const { width, height, format } = await sharp(join(root, 'dist', 'og', 'meals', 'photo-meal.jpg')).metadata();
    expect({ width, height, format }).toEqual({ width: 1200, height: 630, format: 'jpeg' });
  });

  it('falls back to the shared picture when no recipe in it has a photo', () => {
    expect(read('meals', 'plain-meal', 'index.html')).toContain(`<meta property="og:image" content="${ORIGIN}recipe-placeholder.png">`);
    expect(existsSync(join(root, 'dist', 'og', 'meals', 'plain-meal.jpg'))).toBe(false);
  });

  it('carries the recipes as links, the note, the plan and the oven clash in <noscript>', () => {
    const html = read('meals', 'photo-meal', 'index.html');
    const noscript = html.slice(html.indexOf('<noscript>'), html.indexOf('</noscript>'));
    expect(noscript).toContain('<h1>Photo &lt;meal&gt;</h1>');
    expect(noscript).toContain('<a href="/bakers-recipe-list/r/first-dish/">First &amp; Best</a> (4 servings)');
    expect(noscript).toContain('<p>Bake the first one first.</p>');
    expect(noscript).toContain('<strong>40 min before:</strong>');
    expect(noscript).toContain('One oven cannot do both at once.');
  });

  it('writes the Meals page with every meal linked, and lists them all in the sitemap', () => {
    const html = read('meals', 'index.html');
    expect(html).toContain('<h1>Meals</h1>');
    expect(html).toContain(`<p>${MEALS_INTRO}</p>`);
    expect(html).toContain('<a href="/bakers-recipe-list/meals/photo-meal/">Photo &lt;meal&gt;</a>');
    const sitemap = read('sitemap.xml');
    for (const p of ['meals/', 'meals/photo-meal/', 'meals/plain-meal/']) expect(sitemap).toContain(`<loc>${ORIGIN}${p}</loc>`);
  });

  it('links "Make it a meal" on a recipe to the meal, once per meal it is in', () => {
    const html = read('r', 'second-dish', 'index.html');
    expect(html).toContain('<h2><a href="/bakers-recipe-list/meals/photo-meal/">Make it a meal</a></h2>');
    expect(html).toContain('<h2><a href="/bakers-recipe-list/meals/plain-meal/">Make it a meal</a></h2>');
  });
});

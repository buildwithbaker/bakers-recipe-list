import { afterAll, describe, it, expect, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { recipeDocumentTitle } from '../../utils/siteTitle.js';
import { LEARNING_DESCRIPTION, LEARNING_INTRO } from './learningCopy.js';

// This file starts the real prerender script as a child process, slow on a busy CI machine.
vi.setConfig({ testTimeout: 30_000 });

// Learn to Cook as GitHub Pages serves it: the REAL scripts/prerender.mjs, run
// against a fixture tree via BRL_PRERENDER_ROOT (like the About test), must
// write the class page and one page per lesson, each with its own head and the
// whole content in <noscript>, and list them all in the sitemap.

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const ORIGIN = 'https://buildwithbaker.github.io/bakers-recipe-list/';
const SHELL =
  '<!doctype html><html><head><title>Shell</title><meta name="description" content="shell">' +
  '</head><body><div id="root"></div></body></html>';

const lesson = (over) => ({
  kicker: 'Knife work · Test',
  level: 'Start here',
  minutes: 4,
  summary: 'One line about it.',
  needs: ['A <sharp> knife'],
  intro: 'Before you start.',
  how: ['The popup version.'],
  why: 'The popup why.',
  steps: [{ step: 'First <step>', detail: 'Do this.', why: 'Because it works.' }, { step: 'Second', detail: 'Do that.' }],
  mistakes: [{ problem: 'It slips', cause: 'It is wet', fix: 'Dry it' }],
  safety: ['Mind your fingers.'],
  practice: { recipe: 'practice-recipe', why: 'It has one cut.' },
  sources: [{ name: 'A book' }, { name: 'A page', url: 'https://example.com/cut' }],
  ...over,
});
const TECHNIQUES = [
  lesson({ id: 'second-one', title: 'Second lesson', diagrams: [{ src: 'diagrams/b.svg', alt: 'Diagram B' }] }),
  lesson({
    id: 'first-one',
    title: 'First lesson',
    diagrams: [{ src: 'diagrams/a.svg', alt: 'Diagram A' }, { src: 'diagrams/a2.svg', alt: 'Diagram A2' }],
    extra: { title: 'More on it', text: ['One paragraph.', 'Another.'] },
  }),
];
const CLASSES = [{ id: 'knife', title: 'Knife class', summary: 'Two lessons.', lessons: ['first-one', 'second-one'] }];
const recipe = (id, name, technique) => ({
  id,
  name,
  section: 'BREAKFAST',
  category: 'Breakfast',
  source: 'Original',
  tags: ['#breakfast'],
  ingredients: [{ type: 'item', text: '1 egg' }],
  instructions: [{ step: 'Cook it', detail: 'Until done.', technique }],
  is_blank: false,
});

const root = mkdtempSync(join(tmpdir(), 'brl-learning-'));
afterAll(() => {
  try { rmSync(root, { recursive: true, force: true }); } catch { /* best effort */ }
});
mkdirSync(join(root, 'dist'), { recursive: true });
mkdirSync(join(root, 'src', 'data'), { recursive: true });
writeFileSync(join(root, 'dist', 'index.html'), SHELL);
writeFileSync(join(root, 'src', 'data', 'recipes.json'), JSON.stringify([
  recipe('practice-recipe', 'Practice Recipe', 'first-one'),
  recipe('other-recipe', 'Other Recipe', 'first-one'),
]));
writeFileSync(join(root, 'src', 'data', 'techniques.json'), JSON.stringify(TECHNIQUES));
writeFileSync(join(root, 'src', 'data', 'classes.json'), JSON.stringify(CLASSES));
writeFileSync(join(root, 'src', 'data', 'mealSets.json'), '[]');
writeFileSync(join(root, 'src', 'data', 'recipes.ids.json'), JSON.stringify({
  ids: { 'practice-recipe': 'Practice Recipe', 'other-recipe': 'Other Recipe' }, renamed: {}, removed: {},
}));

const res = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'prerender.mjs')], {
  encoding: 'utf8',
  env: { ...process.env, BRL_PRERENDER_ROOT: root },
});
const read = (...p) => readFileSync(join(root, 'dist', ...p), 'utf8');

const noscriptOf = (html) => html.slice(html.indexOf('<noscript>'), html.indexOf('</noscript>'));

describe('prerendered Learn to Cook page', () => {
  it('runs cleanly, with the recipe page count unchanged', () => {
    expect(`${res.stdout}${res.stderr}`).toMatch(/✓ prerender - 2 recipe pages/);
    expect(`${res.stdout}`).toMatch(/learning page, 2 lessons,/);
    expect(res.status).toBe(0);
  });

  it('writes dist/learning-to-cook/index.html with its own title and description, and only those', () => {
    const html = read('learning-to-cook', 'index.html');
    expect(html).toContain("<title>Learn to Cook - Baker&#39;s Recipe List</title>");
    expect(html).toContain('<meta property="og:title" content="Learn to Cook - Baker&#39;s Recipe List">');
    expect(html).not.toContain('<title>Shell</title>');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain(`<meta name="description" content="${LEARNING_DESCRIPTION}">`);
    expect(html.match(/<meta name="description"/g)).toHaveLength(1);
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}learning-to-cook/">`);
    expect(html).toContain('<div id="root"></div>');
  });

  it('lists the lessons in class order in <noscript>, each keeping its old anchor and linking to its page', () => {
    const noscript = noscriptOf(read('learning-to-cook', 'index.html'));
    expect(noscript).toContain('<h1>Learn to Cook</h1>');
    expect(noscript).toContain(`<p>${LEARNING_INTRO}</p>`);
    expect(noscript).toContain('<h2>Knife class</h2>');
    expect([...noscript.matchAll(/<li id="([^"]+)"><a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => m.slice(1))).toEqual([
      ['first-one', `${ORIGIN}learning-to-cook/first-one/`, 'First lesson'],
      ['second-one', `${ORIGIN}learning-to-cook/second-one/`, 'Second lesson'],
    ]);
  });
});

describe('prerendered lesson pages', () => {
  it('have their own head', () => {
    const html = read('learning-to-cook', 'first-one', 'index.html');
    expect(html).toContain(`<title>${recipeDocumentTitle('First lesson').replace("'", '&#39;')}</title>`);
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain('<meta name="description" content="One line about it.">');
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}learning-to-cook/first-one/">`);
    expect(html).toContain('<div id="root"></div>');
    expect(html).not.toContain('application/ld+json');
  });

  it('carry the full lesson in reading order, escaped', () => {
    const noscript = noscriptOf(read('learning-to-cook', 'first-one', 'index.html'));
    const inOrder = [
      '<h1>First lesson</h1>', '<p>One line about it.</p>', '<h2>What you need</h2>', '<li>A &lt;sharp&gt; knife</li>',
      '<p>Before you start.</p>', `<img src="${ORIGIN}diagrams/a.svg" alt="Diagram A">`,
      `<img src="${ORIGIN}diagrams/a2.svg" alt="Diagram A2">`, '<h2>Steps</h2>', '<ol>',
      '<li><strong>First &lt;step&gt;</strong> Do this. <em>Because it works.</em></li>',
      '<li><strong>Second</strong> Do that.</li>', '</ol>', '<h2>More on it</h2>', '<p>Another.</p>',
      '<h2>Common mistakes</h2>', '<li><strong>It slips</strong> It is wet. <strong>Fix:</strong> Dry it.</li>',
      '<h2>Stay safe</h2>', '<li>Mind your fingers.</li>',
      '<h2>Practice recipe</h2>', `<a href="${ORIGIN}r/practice-recipe/">Practice Recipe</a>. It has one cut.`,
      '<h2>Also used in</h2>', `<a href="${ORIGIN}r/other-recipe/">Other Recipe</a>`,
      '<h2>Sources</h2>', '<li>A book</li>', '<a href="https://example.com/cut">A page</a>',
      `Next lesson: <a href="${ORIGIN}learning-to-cook/second-one/">Second lesson</a>`,
    ];
    let from = 0;
    for (const piece of inOrder) {
      const at = noscript.indexOf(piece, from);
      expect(at, piece).toBeGreaterThan(-1);
      from = at + piece.length;
    }
    expect(noscript).not.toContain('Previous lesson');
  });

  it('leave out what a lesson does not have', () => {
    const noscript = noscriptOf(read('learning-to-cook', 'second-one', 'index.html'));
    expect(noscript).not.toContain('Also used in');
    expect(noscript).not.toContain('More on it');
    expect(noscript).not.toContain('Next lesson');
    expect(noscript).toContain(`Previous lesson: <a href="${ORIGIN}learning-to-cook/first-one/">First lesson</a>`);
  });

  it('are in the sitemap with the class page, and lesson data stays out of recipe pages', () => {
    const sitemap = read('sitemap.xml');
    for (const path of ['', 'first-one/', 'second-one/']) {
      expect(sitemap).toContain(`<loc>${ORIGIN}learning-to-cook/${path}</loc>`);
    }
    const page = read('r', 'practice-recipe', 'index.html');
    expect(page).not.toContain('first-one');
    expect(page).not.toContain('First lesson');
  });
});

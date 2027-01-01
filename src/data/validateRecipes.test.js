import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { afterAll, describe, it, expect, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { EXPECTED_RECORDS } from './recordCount.js';
import idManifest from './recipes.ids.json';
import { canonicalJson } from '../../scripts/validate-recipes.mjs';

// Each test starts the real script as a child process, slow on a busy CI machine.
vi.setConfig({ testTimeout: 30_000 });

// Tests for scripts/validate-recipes.mjs itself.
//
// The validator is the primary enforcement for the frozen-id invariants: it
// runs as the `prebuild` hook, so it gates every build, whereas the copies in
// recipes.integrity.test.js only gate the merge. That made it the one guard in
// this repo with no guard of its own — a snapshot of hand-run proofs rather
// than something CI can re-run.
//
// These spawn the REAL script against fixture trees. Nothing here mutates
// src/data; each case builds a throwaway repo layout in the OS temp dir. Every
// assertion checks the MESSAGE as well as the exit code — a validator that
// exits 1 for the wrong reason is a false pass.
//
// Placement note: vitest's `include` is 'src/**/*.test.js', so a test for a
// script under scripts/ has to live here to be collected.

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const tempRoots = [];

afterAll(() => {
  for (const dir of tempRoots) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
});

function record(id, name, over = {}) {
  return {
    id,
    name,
    section: 'BREAKFAST',
    category: 'Breakfast',
    description: 'A fixture dish.',
    source: 'Original',
    tags: ['#breakfast'],
    ingredients: [{ type: 'item', text: '1 egg' }],
    instructions: [{ step: 'Cook it', detail: 'Until done.' }],
    is_blank: false,
    ...over,
  };
}

const BASE_RECORDS = [record('alpha-recipe', 'Alpha Recipe'), record('beta-recipe', 'Beta Recipe')];
const BASE_MANIFEST = {
  _doc: ['fixture'],
  renamed: {},
  ids: { 'alpha-recipe': 'Alpha Recipe', 'beta-recipe': 'Beta Recipe' },
};

const clone = (v) => JSON.parse(JSON.stringify(v));
const gateHash = (v) => createHash('sha256').update(canonicalJson(v), 'utf8').digest('hex');

// The validator insists on exactly 66 baseline ids. Fixtures carry alpha and
// beta plus filler ids that are declared removed, so the count is right without
// 66 real records. The fillers show up in the summary line (see summaryLine).
const BASELINE_SIZE = 66;
const FILLERS = Array.from({ length: BASELINE_SIZE - 2 }, (_, i) => `filler-${String(i).padStart(2, '0')}`);
const BASE_BASELINE = ['alpha-recipe', 'beta-recipe', ...FILLERS];

// Today in Central, the way the validator computes it, shifted by whole days.
const centralDate = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(d);
};

// The validator's summary line, built from a record count. The count itself is
// hand-authored once in src/data/recordCount.js - this only formats it, so a
// catalog change is a one-line bump there and nothing to remember here.
// A removed id keeps its manifest entry, so the manifest holds n + removed.
const summaryLine = (n, removed = 0, filler = FILLERS.length) =>
  new RegExp(
    `${n} records, ${n} unique names, ${n} unique ids, ${n + removed + filler} manifest entries, ${removed + filler} removed`,
  );

// Mirrors the repo layout the validator resolves against: it reads
// <root>/src/data/* relative to its own file, and imports sections.js. The
// script, schema and sections are copied VERBATIM so the fixtures exercise the
// same code and the same enums production does.
// A manifest where every baseline id but alpha/beta is listed and removed.
function fillManifest(ids) {
  const manifest = clone(BASE_MANIFEST);
  manifest.removed = {};
  for (const id of ids) {
    if (id in manifest.ids) continue;
    manifest.ids[id] = id;
    manifest.removed[id] = { to: null, note: 'fixture filler' };
  }
  return manifest;
}

// Any baseline id that is neither live nor in the manifest is added to `ids` and
// `removed` (fillFiller: false turns that off, for the cases that test it).
function fixture({
  records = BASE_RECORDS,
  manifest = BASE_MANIFEST,
  publicFiles = {},
  techniques = [],
  // One class holding every technique, unless a case brings its own.
  classes = techniques.length ? [{ id: 'all', title: 'All', summary: 'All of them.', lessons: [...new Set(techniques.map((t) => t.id))] }] : [],
  baseline = BASE_BASELINE,
  fillFiller = true,
  mealSets = [],
  // The recipe gate files. By default every fixture record is frozen as legacy,
  // so only the gate's own cases see the gate.
  legacy,
  gateRecords = {},
} = {}) {
  manifest = clone(manifest);
  if (fillFiller) {
    manifest.removed = manifest.removed ?? {};
    for (const id of baseline) {
      if (id in manifest.ids || id in manifest.removed || records.some((r) => r.id === id)) continue;
      manifest.ids[id] = id;
      manifest.removed[id] = { to: null, note: 'fixture filler' };
    }
  }
  const root = mkdtempSync(join(tmpdir(), 'brl-validator-'));
  tempRoots.push(root);
  mkdirSync(join(root, 'scripts'), { recursive: true });
  mkdirSync(join(root, 'src', 'data'), { recursive: true });
  copyFileSync(join(repoRoot, 'scripts', 'validate-recipes.mjs'), join(root, 'scripts', 'validate-recipes.mjs'));
  for (const f of ['sections.js', 'recipe.schema.json', 'techniques.schema.json', 'classes.schema.json']) {
    copyFileSync(join(repoRoot, 'src', 'data', f), join(root, 'src', 'data', f));
  }
  // The tag check imports the controlled list and the auto-tag vocabulary.
  copyFileSync(join(repoRoot, 'src', 'data', 'tagFacets.js'), join(root, 'src', 'data', 'tagFacets.js'));
  mkdirSync(join(root, 'src', 'utils'), { recursive: true });
  copyFileSync(join(repoRoot, 'src', 'utils', 'autoTags.js'), join(root, 'src', 'utils', 'autoTags.js'));
  // The nutrition check: the pure module, plus data that skips every fixture
  // recipe that would need a mapping (the nutrition rules have their own tests).
  copyFileSync(join(repoRoot, 'src', 'utils', 'nutrition.js'), join(root, 'src', 'utils', 'nutrition.js'));
  // What a recipe's yield counts, for a meal's perPerson.
  copyFileSync(join(repoRoot, 'src', 'utils', 'authoredYield.js'), join(root, 'src', 'utils', 'authoredYield.js'));
  // The one-amount-per-line ingredient rule.
  copyFileSync(join(repoRoot, 'src', 'utils', 'ingredientLineRule.js'), join(root, 'src', 'utils', 'ingredientLineRule.js'));
  mkdirSync(join(root, 'src', 'data', 'nutrition'), { recursive: true });
  const nutritionLines = {};
  for (const r of records) {
    if (!r.is_blank && !['SEASONINGS', 'DOUGHS'].includes(r.section)) nutritionLines[r.id] = { skip: 'fixture' };
  }
  writeFileSync(join(root, 'src', 'data', 'nutrition', 'foods.json'), JSON.stringify({ foods: {} }));
  writeFileSync(join(root, 'src', 'data', 'nutrition', 'lines.json'), JSON.stringify({ recipes: nutritionLines }));
  writeFileSync(join(root, 'src', 'data', 'recipes.json'), JSON.stringify(records, null, 2));
  writeFileSync(join(root, 'src', 'data', 'techniques.json'), JSON.stringify(techniques, null, 2));
  writeFileSync(join(root, 'src', 'data', 'classes.json'), JSON.stringify(classes, null, 2));
  writeFileSync(join(root, 'src', 'data', 'recipes.ids.json'), JSON.stringify(manifest, null, 2));
  writeFileSync(join(root, 'src', 'data', 'mealSets.json'), JSON.stringify(mealSets, null, 2));
  writeFileSync(join(root, 'src', 'data', 'cookbookBaseline.json'), JSON.stringify({ ids: baseline }, null, 2));
  mkdirSync(join(root, 'src', 'data', 'gate'), { recursive: true });
  const frozen = legacy ?? Object.fromEntries(records.map((r) => [r.id, gateHash(r)]));
  writeFileSync(join(root, 'src', 'data', 'gate', 'legacy.json'), JSON.stringify({ recipes: frozen }));
  writeFileSync(join(root, 'src', 'data', 'gate', 'records.json'), JSON.stringify({ version: 1, records: gateRecords }));
  // Files the fixture serves from public/, keyed by path (e.g. 'diagrams/x.svg').
  for (const [path, body] of Object.entries(publicFiles)) {
    mkdirSync(dirname(join(root, 'public', path)), { recursive: true });
    writeFileSync(join(root, 'public', path), body);
  }
  return root;
}

function runValidator(root) {
  const res = spawnSync(process.execPath, [join(root, 'scripts', 'validate-recipes.mjs')], {
    encoding: 'utf8',
  });
  return { code: res.status, output: `${res.stdout ?? ''}${res.stderr ?? ''}` };
}

describe('validate-recipes.mjs', () => {
  it('passes a clean fixture tree', () => {
    const { code, output } = runValidator(fixture());
    expect(code).toBe(0);
    expect(output).toMatch(/recipes\.json OK/);
    expect(output).toMatch(summaryLine(BASE_RECORDS.length));
  });

  // Proves the harness is not self-fulfilling: the same spawn, pointed at the
  // REAL src/data, must pass. If the fixtures diverged from production this
  // would be the case that noticed.
  it('passes the real src/data, so the fixtures exercise the production path', () => {
    const { code, output } = runValidator(repoRoot);
    expect(code).toBe(0);
    expect(output).toMatch(summaryLine(EXPECTED_RECORDS, Object.keys(idManifest.removed ?? {}).length, 0));
  });

  // --- recipe gate lock ----------------------------------------------------

  it('hashes canonical JSON the way the Chef does', () => {
    expect(gateHash({ b: 1, a: ['½ cup', true] })).toBe('989a04db361c7bdbf1ad91129739f8edc6250ffce2c815b0b33aaaa4640a29e2');
  });

  it('fails a recipe changed with no gate record, and passes it with one', () => {
    const legacy = Object.fromEntries(BASE_RECORDS.map((r) => [r.id, gateHash(r)]));
    const records = clone(BASE_RECORDS);
    records[0].instructions[0].detail = 'Until done!';
    const failed = runValidator(fixture({ records, legacy }));
    expect(failed.code).not.toBe(0);
    expect(failed.output).toMatch(/RECIPE-GATE: alpha-recipe was added or changed without a passing recipe gate record/);
    expect(failed.output).not.toMatch(/RECIPE-GATE: beta-recipe/);

    const gateRecords = { 'alpha-recipe': { sha256: gateHash(records[0]) } };
    expect(runValidator(fixture({ records, legacy, gateRecords })).code).toBe(0);
  });

  it('fails a new recipe that has no gate record', () => {
    const legacy = { 'alpha-recipe': gateHash(BASE_RECORDS[0]) };
    const { code, output } = runValidator(fixture({ legacy }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/RECIPE-GATE: beta-recipe/);
  });

  it('accepts a batch pan description, up to 40 characters, and the gate hashes it', () => {
    const records = clone(BASE_RECORDS);
    records[0].batch = 'one 9x13';
    expect(runValidator(fixture({ records })).code).toBe(0);

    // Adding it to a frozen recipe is a change like any other.
    const legacy = Object.fromEntries(BASE_RECORDS.map((r) => [r.id, gateHash(r)]));
    expect(runValidator(fixture({ records, legacy })).output).toMatch(/RECIPE-GATE: alpha-recipe/);

    records[0].batch = 'x'.repeat(41);
    const long = runValidator(fixture({ records }));
    expect(long.code).not.toBe(0);
    expect(long.output).toMatch(/batch is 41 chars, over the 40 limit/);
  });

  it('only warns about a gate record for a recipe that is not there', () => {
    const { code, output } = runValidator(fixture({ gateRecords: { 'gone-recipe': { sha256: 'x' } } }));
    expect(code).toBe(0);
    expect(output).toMatch(/records\.json has "gone-recipe"/);
  });

  it('fails an item line with a second amount, naming the recipe id and the line', () => {
    const records = clone(BASE_RECORDS);
    records[0].ingredients = [{ type: 'item', text: '¾ cup (1½ sticks) butter' }];
    const { code, output } = runValidator(fixture({ records }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/\[alpha-recipe\] ingredient #0 "¾ cup \(1½ sticks\) butter" has a second amount/);
  });

  it('does not apply the ingredient-line rule to section headers', () => {
    const records = clone(BASE_RECORDS);
    records[0].ingredients = [{ type: 'section', text: 'For 2 pans (9 inch)' }, { type: 'item', text: '1 egg' }];
    const { code } = runValidator(fixture({ records }));
    expect(code).toBe(0);
  });

  it('fails when an id is changed', () => {
    const records = clone(BASE_RECORDS);
    records[0].id = 'alpha-recipe-changed';
    const { code, output } = runValidator(fixture({ records }));
    expect(code).not.toBe(0);
    // Caught from both directions: the old id vanished, the new one is unlisted.
    expect(output).toMatch(/manifest id "alpha-recipe" .* is gone from recipes\.json/);
    expect(output).toMatch(/id "alpha-recipe-changed"\) has no entry in recipes\.ids\.json/);
    expect(output).toMatch(/renamed` allowlist/);
  });

  it('fails when a record is renamed with no allowlist entry', () => {
    const records = clone(BASE_RECORDS);
    records[0].name = 'Alpha Recipe Reworked';
    const { code, output } = runValidator(fixture({ records }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/was renamed from "Alpha Recipe"/);
    expect(output).toMatch(/do NOT edit recipes\.ids\.json `ids`/);
  });

  it('passes a rename that IS declared in the allowlist, without touching ids', () => {
    const records = clone(BASE_RECORDS);
    records[0].name = 'Alpha Recipe Reworked';
    const manifest = clone(BASE_MANIFEST);
    manifest.renamed['alpha-recipe'] = 'renamed in a fixture';
    const root = fixture({ records, manifest });
    const { code, output } = runValidator(root);
    expect(code).toBe(0);
    expect(output).toMatch(/recipes\.json OK/);
    // The exemption must not have required rewriting the frozen name.
    expect(manifest.ids['alpha-recipe']).toBe('Alpha Recipe');
  });

  it('fails a stale exemption whose name still matches the manifest', () => {
    const manifest = clone(BASE_MANIFEST);
    manifest.renamed['alpha-recipe'] = 'left behind after a revert';
    const { code, output } = runValidator(fixture({ manifest }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/renamed allowlist lists "alpha-recipe", but its name still matches/);
  });

  it('fails an allowlist entry naming an id that does not exist', () => {
    const manifest = clone(BASE_MANIFEST);
    manifest.renamed['not-a-real-id'] = 'junk';
    const { code, output } = runValidator(fixture({ manifest }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/renamed allowlist lists "not-a-real-id", which is not a recipe id/);
  });

  it('fails when a record is missing from the manifest entirely', () => {
    const records = [...clone(BASE_RECORDS), record('gamma-recipe', 'Gamma Recipe')];
    const { code, output } = runValidator(fixture({ records }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/id "gamma-recipe"\) has no entry in recipes\.ids\.json/);
    expect(output).toMatch(/append-only/);
  });

  it("accepts a record filed under CHEFS DRAFTS", () => {
    const records = clone(BASE_RECORDS);
    records[0].section = 'CHEFS DRAFTS';
    records[0].category = 'Middle Eastern';
    const { code, output } = runValidator(fixture({ records }));
    expect(code).toBe(0);
    expect(output).toMatch(/recipes\.json OK/);
  });

  // --- optional why (per step) and notes (per recipe) ----------------------

  it('passes a step with a why and a recipe with notes', () => {
    const records = clone(BASE_RECORDS);
    records[0].instructions[0].why = 'So it cooks evenly.';
    records[0].notes = ['Keeps three days in the fridge.'];
    const { code, output } = runValidator(fixture({ records }));
    expect(code).toBe(0);
    expect(output).toMatch(/recipes\.json OK/);
  });

  it.each(['', '   ', 42])('fails a why of %j', (why) => {
    const records = clone(BASE_RECORDS);
    records[0].instructions[0].why = why;
    const { code, output } = runValidator(fixture({ records }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/instruction #0 why must be a non-empty string when present/);
  });

  it.each([[[]], ['a string'], [null]])('fails notes of %j', (notes) => {
    const records = clone(BASE_RECORDS);
    records[0].notes = notes;
    const { code, output } = runValidator(fixture({ records }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/notes must be a non-empty array when present/);
  });

  it.each(['', '  ', 7])('fails a note of %j', (note) => {
    const records = clone(BASE_RECORDS);
    records[0].notes = ['A fine note.', note];
    const { code, output } = runValidator(fixture({ records }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/note #1 must be a non-empty string/);
  });

  // --- techniques (src/data/techniques.json) and a step's "technique" ----------

  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>ok</title><circle r="4"/></svg>';
  // Each SVG needs its PNG companion beside it (made by scripts/rasterize-diagrams.mjs).
  const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
  const FILES = { 'diagrams/cut.svg': SVG, 'diagrams/cut.png': PNG };
  const technique = (over = {}) => ({
    id: 'cut-it',
    title: 'Cutting it',
    kicker: 'Knife work',
    level: 'Start here',
    minutes: 4,
    summary: 'One cut.',
    needs: ['A knife'],
    intro: 'It is a cut.',
    diagrams: [{ src: 'diagrams/cut.svg', alt: 'How to cut it.' }],
    how: ['Hold it.', 'Cut it.'],
    why: 'It cooks evenly.',
    steps: [{ step: 'Hold it', detail: 'Hold it still.', why: 'It moves.' }, { step: 'Cut it', detail: 'Cut down.' }],
    mistakes: [{ problem: 'It slips', cause: 'It is wet', fix: 'Dry it' }],
    safety: ['Mind your fingers.'],
    practice: { recipe: BASE_RECORDS[0].id, why: 'It has one cut.' },
    sources: [{ name: 'A book' }, { name: 'A page', url: 'https://example.com/cut' }],
    ...over,
  });
  // Runs the validator with the given techniques, and (optionally) a record
  // whose first step references a technique id.
  const techRun = (techniques, { publicFiles = FILES, stepTechnique, classes, edit } = {}) => {
    const records = clone(BASE_RECORDS);
    edit?.(records);
    if (stepTechnique !== undefined) records[0].instructions[0].technique = stepTechnique;
    return runValidator(fixture({ records, techniques, classes, publicFiles }));
  };

  it('passes a valid technique, and a step that references it', () => {
    const { code, output } = techRun([technique()], { stepTechnique: 'cut-it' });
    expect(code).toBe(0);
    expect(output).toMatch(/recipes\.json OK/);
  });

  it('fails a step whose technique id resolves to no technique', () => {
    const { code, output } = techRun([technique()], { stepTechnique: 'no-such-technique' });
    expect(code).not.toBe(0);
    expect(output).toMatch(/instruction #0 technique "no-such-technique" is not an id in src\/data\/techniques\.json/);
  });

  it('fails a step technique when there are no techniques at all', () => {
    const { code, output } = techRun([], { stepTechnique: 'cut-it' });
    expect(code).not.toBe(0);
    expect(output).toMatch(/technique "cut-it" is not an id/);
  });

  it.each([['Cut It'], ['cut_it'], [''], [7]])('fails a step technique of %j that is not an id', (bad) => {
    const { code, output } = techRun([technique()], { stepTechnique: bad });
    expect(code).not.toBe(0);
    expect(output).toMatch(/instruction #0 technique .* must be a string matching/);
  });

  it('fails duplicate technique ids', () => {
    const { code, output } = techRun([technique(), technique({ title: 'Again' })]);
    expect(code).not.toBe(0);
    expect(output).toMatch(/duplicate technique id "cut-it" \(×2\)/);
  });

  it('fails an unknown key on a technique and on its diagram', () => {
    const a = techRun([technique({ bonus: 1 })]);
    expect(a.code).not.toBe(0);
    expect(a.output).toMatch(/technique #0 \("cut-it"\) has unknown field "bonus"/);
    const b = techRun([technique({ diagrams: [{ src: 'diagrams/cut.svg', alt: 'x', width: 4 }] })]);
    expect(b.code).not.toBe(0);
    expect(b.output).toMatch(/diagrams #0 has unknown field "width"/);
  });

  it.each([
    'id', 'title', 'kicker', 'level', 'minutes', 'summary', 'needs', 'intro', 'diagrams', 'how', 'why', 'steps',
    'mistakes', 'safety', 'practice', 'sources',
  ])('fails a technique missing %s', (key) => {
    const t = technique();
    delete t[key];
    const { code, output } = techRun([t]);
    expect(code).not.toBe(0);
    expect(output).toMatch(new RegExp(`is missing required field "${key}"`));
  });

  it.each([[[]], ['one'], [['ok', '']], [[3]]])('fails how of %j', (how) => {
    const { code, output } = techRun([technique({ how })]);
    expect(code).not.toBe(0);
    expect(output).toMatch(/how (must be a non-empty array|#\d must be a non-empty string)/);
  });

  it('fails a bad id, an empty title and an empty why', () => {
    expect(techRun([technique({ id: 'Cut It' })]).output).toMatch(/id "Cut It" must be a string matching/);
    expect(techRun([technique({ title: ' ' })]).output).toMatch(/title must be a non-empty string/);
    expect(techRun([technique({ why: '' })]).output).toMatch(/why must be a non-empty string/);
  });

  it.each(['photos/cut.svg', '/diagrams/cut.svg', 'diagrams/Cut.svg', 'diagrams/cut.png', 'diagrams/sub/cut.svg'])(
    'fails a bad diagram src %j',
    (src) => {
      const { code, output } = techRun([technique({ diagrams: [{ src, alt: 'x' }] })]);
      expect(code).not.toBe(0);
      expect(output).toMatch(/diagrams #0 src .* must be a string matching/);
    },
  );

  it('fails a diagram whose file is missing', () => {
    const { code, output } = techRun([technique({ diagrams: [{ src: 'diagrams/missing.svg', alt: 'x' }] })]);
    expect(code).not.toBe(0);
    expect(output).toMatch(/does not exist at public\/diagrams\/missing\.svg/);
  });

  it('fails a missing or empty diagram alt', () => {
    expect(techRun([technique({ diagrams: [{ src: 'diagrams/cut.svg' }] })]).output).toMatch(/diagrams #0 is missing required field "alt"/);
    expect(techRun([technique({ diagrams: [{ src: 'diagrams/cut.svg', alt: '  ' }] })]).output).toMatch(/diagrams #0 alt must be a non-empty string/);
  });

  it('fails a diagram with no PNG companion', () => {
    const { code, output } = techRun([technique()], { publicFiles: { 'diagrams/cut.svg': SVG } });
    expect(code).not.toBe(0);
    expect(output).toMatch(/src "diagrams\/cut\.svg" has no PNG companion at public\/diagrams\/cut\.png/);
  });

  it('fails a PNG companion over 400 KB, and passes one at the limit', () => {
    const png = (kb) => Buffer.alloc(kb * 1024, 1);
    const over = techRun([technique()], { publicFiles: { 'diagrams/cut.svg': SVG, 'diagrams/cut.png': png(401) } });
    expect(over.code).not.toBe(0);
    expect(over.output).toMatch(/PNG companion "diagrams\/cut\.png" is 401 KB, over the 400 KB limit/);
    expect(techRun([technique()], { publicFiles: { 'diagrams/cut.svg': SVG, 'diagrams/cut.png': png(400) } }).code).toBe(0);
  });

  it('fails a diagram over 150 KB', () => {
    const big = `<svg xmlns="http://www.w3.org/2000/svg"><!--${'x'.repeat(151 * 1024)}--></svg>`;
    const { code, output } = techRun([technique()], { publicFiles: { 'diagrams/cut.svg': big, 'diagrams/cut.png': PNG } });
    expect(code).not.toBe(0);
    expect(output).toMatch(/is 15\d KB, over the 150 KB limit/);
  });

  it.each([
    ['a script element', '<svg xmlns="http://www.w3.org/2000/svg"><SCRIPT>alert(1)</SCRIPT></svg>', /contains a <script> element/],
    ['an event handler', '<svg xmlns="http://www.w3.org/2000/svg"><circle onLoad="alert(1)" r="4"/></svg>', /event-handler attribute/],
    ['an event handler after a quote', '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"onclick = "x()"/></svg>', /event-handler attribute/],
  ])('fails a diagram carrying %s', (_label, svg, message) => {
    const { code, output } = techRun([technique()], { publicFiles: { 'diagrams/cut.svg': svg, 'diagrams/cut.png': PNG } });
    expect(code).not.toBe(0);
    expect(output).toMatch(message);
  });

  it.each([
    ['a third diagram', { diagrams: Array(3).fill({ src: 'diagrams/cut.svg', alt: 'x' }) }, /diagrams has 3 items, at most 2/],
    ['no diagram at all', { diagrams: [] }, /diagrams must be a non-empty array/],
    ['a level that is not on the list', { level: 'Expert' }, /level "Expert" must be one of: Start here/],
    ['minutes that are not a whole number', { minutes: '4' }, /minutes must be a whole number/],
    ['a step without its detail', { steps: [{ step: 'Cut' }] }, /steps #0 is missing required field "detail"/],
    ['an unknown key on a step', { steps: [{ step: 'Cut', detail: 'd', tip: 'x' }] }, /steps #0 has unknown field "tip"/],
    ['a mistake with an empty fix', { mistakes: [{ problem: 'p', cause: 'c', fix: ' ' }] }, /mistakes #0 fix must be a non-empty string/],
    ['a source that is not https', { sources: [{ name: 'n', url: 'http://example.com' }] }, /sources #0 url .* must be a string matching/],
  ])('fails a lesson with %s', (_label, over, message) => {
    const { code, output } = techRun([technique(over)]);
    expect(code).not.toBe(0);
    expect(output).toMatch(message);
  });

  it('fails a practice recipe that does not exist, is a placeholder, or is a Chef\'s Draft', () => {
    const id = BASE_RECORDS[0].id;
    const missing = techRun([technique({ practice: { recipe: 'no-such-recipe', why: 'w' } })]);
    expect(missing.code).not.toBe(0);
    expect(missing.output).toMatch(/practice recipe "no-such-recipe" is not a recipe id/);
    const blank = techRun([technique()], { edit: (records) => { records[0].is_blank = true; } });
    expect(blank.code).not.toBe(0);
    expect(blank.output).toContain(`practice recipe "${id}" is a placeholder`);
    const draft = techRun([technique()], { edit: (records) => { records[0].section = 'CHEFS DRAFTS'; } });
    expect(draft.code).not.toBe(0);
    expect(draft.output).toContain(`practice recipe "${id}" is a Chef's Draft`);
  });

  it('fails a class with an unknown lesson, and a technique in no class or in two', () => {
    const group = (over = {}) => ({ id: 'knife', title: 'Knife', summary: 'Cuts.', lessons: ['cut-it'], ...over });
    expect(techRun([technique()], { classes: [group()] }).code).toBe(0);
    const unknown = techRun([technique()], { classes: [group({ lessons: ['cut-it', 'nope'] })] });
    expect(unknown.code).not.toBe(0);
    expect(unknown.output).toMatch(/class #0 \("knife"\) lesson "nope" is not an id in src\/data\/techniques\.json/);
    const none = techRun([technique()], { classes: [] });
    expect(none.code).not.toBe(0);
    expect(none.output).toMatch(/technique "cut-it" is in 0 classes/);
    const two = techRun([technique()], { classes: [group(), group({ id: 'other' })] });
    expect(two.code).not.toBe(0);
    expect(two.output).toMatch(/technique "cut-it" is in 2 classes/);
    const same = techRun([technique()], { classes: [group(), group({ lessons: [] })] });
    expect(same.output).toMatch(/duplicate class id "knife"/);
    expect(same.output).toMatch(/lessons must be a non-empty array/);
  });

  it('no longer accepts a recipe-level diagrams field', () => {
    const records = clone(BASE_RECORDS);
    records[0].diagrams = [{ src: 'diagrams/cut.svg', alt: 'x' }];
    const { code, output } = runValidator(fixture({ records, publicFiles: FILES }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/has unknown field "diagrams"/);
  });

  // --- added / waitTime / waitLabel / description, and the frozen baseline ---
  //
  // Per AGENTS.md "Probing a guard": every mutation is read back from the
  // fixture's recipes.json on disk and asserted present BEFORE the outcome is
  // checked, so a write that silently did nothing cannot pass for a green guard.

  const readBack = (root) => JSON.parse(readFileSync(join(root, 'src', 'data', 'recipes.json'), 'utf8'));
  const readBaseline = (root) =>
    JSON.parse(readFileSync(join(root, 'src', 'data', 'cookbookBaseline.json'), 'utf8')).ids;

  // gamma is a written Cookbook record NOT on the baseline.
  const withGamma = (over = {}, section = {}) => {
    const records = [...clone(BASE_RECORDS), record('gamma-recipe', 'Gamma Recipe', { ...section, ...over })];
    const manifest = clone(BASE_MANIFEST);
    manifest.ids['gamma-recipe'] = 'Gamma Recipe';
    return { records, manifest };
  };

  // Mutate record #idx, read the fixture back to prove it, then run.
  function probe(setup, check) {
    const root = fixture(setup);
    check(readBack(root));
    return runValidator(root);
  }

  it('fails a written Cookbook record off the baseline with no added', () => {
    const { code, output } = probe(withGamma(), (rs) => {
      expect(rs[2].id).toBe('gamma-recipe');
      expect('added' in rs[2]).toBe(false);
    });
    expect(code).not.toBe(0);
    expect(output).toMatch(/"Gamma Recipe"\) is a written Cookbook record not in cookbookBaseline\.json, so it needs "added"/);
  });

  it('passes a record off the baseline with a valid added, today included', () => {
    for (const added of ['2026-10-01', centralDate(0)]) {
      const { code, output } = probe(withGamma({ added }), (rs) => expect(rs[2].added).toBe(added));
      expect(code).toBe(0);
      expect(output).toMatch(/recipes\.json OK/);
    }
  });

  it('fails added on a Chef draft', () => {
    const { code, output } = probe(withGamma({ added: '2026-10-01' }, { section: 'CHEFS DRAFTS' }), (rs) => {
      expect(rs[2].section).toBe('CHEFS DRAFTS');
      expect(rs[2].added).toBe('2026-10-01');
    });
    expect(code).not.toBe(0);
    expect(output).toMatch(/has "added" but is a Chef draft/);
  });

  it('fails added on a blank', () => {
    const over = { added: '2026-10-01', is_blank: true, ingredients: [], instructions: [] };
    const { code, output } = probe(withGamma(over), (rs) => {
      expect(rs[2].is_blank).toBe(true);
      expect(rs[2].added).toBe('2026-10-01');
    });
    expect(code).not.toBe(0);
    expect(output).toMatch(/has "added" but is blank/);
  });

  it('fails added on a baseline record', () => {
    const records = clone(BASE_RECORDS);
    records[0].added = '2026-10-01';
    const { code, output } = probe({ records }, (rs) => {
      expect(rs[0].added).toBe('2026-10-01');
      expect(rs[0].id).toBe('alpha-recipe');
    });
    expect(code).not.toBe(0);
    expect(output).toMatch(/"Alpha Recipe"\) is in cookbookBaseline\.json .* must not carry "added"/);
  });

  it.each([
    ['2026-13-01', /must be a real calendar date/],
    ['2026-02-30', /must be a real calendar date/],
    ['2026-00-10', /must be a real calendar date/],
    ['2026-04-31', /must be a real calendar date/],
    ['10/25/2026', /must match \^\[0-9\]\{4\}/],
    ['2026-1-5', /must match \^\[0-9\]\{4\}/],
    ['', /added must be a non-empty string when present/],
  ])('fails a malformed or impossible added of %j', (added, message) => {
    const { code, output } = probe(withGamma({ added }), (rs) => expect(rs[2].added).toBe(added));
    expect(code).not.toBe(0);
    expect(output).toMatch(message);
  });

  it('fails a leap day in a non-leap year and passes one in a leap year', () => {
    const bad = probe(withGamma({ added: '2025-02-29' }), (rs) => expect(rs[2].added).toBe('2025-02-29'));
    expect(bad.code).not.toBe(0);
    expect(bad.output).toMatch(/must be a real calendar date/);
    const ok = probe(withGamma({ added: '2024-02-29' }), (rs) => expect(rs[2].added).toBe('2024-02-29'));
    expect(ok.code).toBe(0);
  });

  it('fails an added after today in Central, and tomorrow in Central is the edge', () => {
    for (const added of [centralDate(1), '2999-12-31']) {
      const { code, output } = probe(withGamma({ added }), (rs) => expect(rs[2].added).toBe(added));
      expect(code).not.toBe(0);
      expect(output).toMatch(/is in the future \(today in Central is \d{4}-\d{2}-\d{2}\)/);
    }
  });

  it('passes a waitTime with a waitLabel on a written record, a draft included', () => {
    const over = { waitTime: 'PT8H', waitLabel: 'marinate 8-12 hr first' };
    const written = probe(withGamma({ ...over, added: '2026-10-01' }), (rs) => {
      expect(rs[2].waitTime).toBe('PT8H');
      expect(rs[2].waitLabel).toBe('marinate 8-12 hr first');
    });
    expect(written.code).toBe(0);
    const draft = probe(withGamma(over, { section: 'CHEFS DRAFTS' }), (rs) => {
      expect(rs[2].section).toBe('CHEFS DRAFTS');
      expect(rs[2].waitTime).toBe('PT8H');
    });
    expect(draft.code).toBe(0);
    expect(draft.output).toMatch(/recipes\.json OK/);
  });

  it('fails a waitTime without a waitLabel, and the reverse', () => {
    const a = probe(withGamma({ added: '2026-10-01', waitTime: 'PT30M' }), (rs) => {
      expect(rs[2].waitTime).toBe('PT30M');
      expect('waitLabel' in rs[2]).toBe(false);
    });
    expect(a.code).not.toBe(0);
    expect(a.output).toMatch(/has only one of waitTime\/waitLabel — author both or neither/);
    const b = probe(withGamma({ added: '2026-10-01', waitLabel: 'chill first' }), (rs) => {
      expect(rs[2].waitLabel).toBe('chill first');
      expect('waitTime' in rs[2]).toBe(false);
    });
    expect(b.code).not.toBe(0);
    expect(b.output).toMatch(/has only one of waitTime\/waitLabel/);
  });

  it.each(['PT', 'PT0M', 'PT0H0M', 'PT0H', 'PT00M'])('fails a zero or empty waitTime of %j', (waitTime) => {
    const over = { added: '2026-10-01', waitTime, waitLabel: 'chill first' };
    const { code, output } = probe(withGamma(over), (rs) => expect(rs[2].waitTime).toBe(waitTime));
    expect(code).not.toBe(0);
    expect(output).toMatch(/waitTime .* must be greater than zero/);
  });

  it.each(['8 hours', 'P1D', '', 'PT8'])('fails a malformed waitTime of %j', (waitTime) => {
    const over = { added: '2026-10-01', waitTime, waitLabel: 'chill first' };
    const { code, output } = probe(withGamma(over), (rs) => expect(rs[2].waitTime).toBe(waitTime));
    expect(code).not.toBe(0);
    expect(output).toMatch(/waitTime/);
  });

  it('fails a waitLabel over 40 chars, and passes one at exactly 40', () => {
    const long = 'x'.repeat(41);
    const bad = probe(withGamma({ added: '2026-10-01', waitTime: 'PT1H', waitLabel: long }), (rs) =>
      expect(rs[2].waitLabel).toHaveLength(41),
    );
    expect(bad.code).not.toBe(0);
    expect(bad.output).toMatch(/waitLabel is 41 chars, over the 40 limit/);
    const edge = 'x'.repeat(40);
    const ok = probe(withGamma({ added: '2026-10-01', waitTime: 'PT1H', waitLabel: edge }), (rs) =>
      expect(rs[2].waitLabel).toHaveLength(40),
    );
    expect(ok.code).toBe(0);
  });

  it('fails an empty waitLabel', () => {
    const over = { added: '2026-10-01', waitTime: 'PT1H', waitLabel: '  ' };
    const { code, output } = probe(withGamma(over), (rs) => expect(rs[2].waitLabel).toBe('  '));
    expect(code).not.toBe(0);
    expect(output).toMatch(/waitLabel must be a non-empty string when present/);
  });

  it('fails wait fields on a blank', () => {
    const over = { is_blank: true, ingredients: [], instructions: [], waitTime: 'PT1H', waitLabel: 'chill first' };
    const { code, output } = probe(withGamma(over), (rs) => {
      expect(rs[2].is_blank).toBe(true);
      expect(rs[2].waitTime).toBe('PT1H');
    });
    expect(code).not.toBe(0);
    expect(output).toMatch(/is blank but has waitTime/);
    expect(output).toMatch(/is blank but has waitLabel/);
  });

  it('fails a written record with no description, and passes a blank with none', () => {
    const records = clone(BASE_RECORDS);
    delete records[0].description;
    const bad = probe({ records }, (rs) => expect('description' in rs[0]).toBe(false));
    expect(bad.code).not.toBe(0);
    expect(bad.output).toMatch(/"Alpha Recipe"\) is not blank but has no description/);

    const blank = clone(BASE_RECORDS);
    Object.assign(blank[0], { is_blank: true, ingredients: [], instructions: [] });
    delete blank[0].description;
    const ok = probe({ records: blank }, (rs) => {
      expect(rs[0].is_blank).toBe(true);
      expect('description' in rs[0]).toBe(false);
    });
    expect(ok.code).toBe(0);
    expect(ok.output).toMatch(/recipes\.json OK/);
  });

  it.each([65, 67])('fails a baseline of %i entries', (n) => {
    const baseline = n < BASELINE_SIZE ? BASE_BASELINE.slice(0, n) : [...BASE_BASELINE, 'filler-extra'];
    const root = fixture({ baseline });
    expect(readBaseline(root)).toHaveLength(n);
    const { code, output } = runValidator(root);
    expect(code).not.toBe(0);
    expect(output).toMatch(new RegExp(`cookbookBaseline\\.json has ${n} entries, expected exactly 66`));
  });

  it('fails a duplicate baseline id', () => {
    const baseline = [...BASE_BASELINE.slice(0, -1), 'alpha-recipe'];
    const root = fixture({ baseline });
    const read = readBaseline(root);
    expect(read).toHaveLength(BASELINE_SIZE);
    expect(read.filter((id) => id === 'alpha-recipe')).toHaveLength(2);
    const { code, output } = runValidator(root);
    expect(code).not.toBe(0);
    expect(output).toMatch(/cookbookBaseline\.json has duplicate id\(s\): alpha-recipe/);
  });

  it('fails a baseline id that is not in recipes.ids.json', () => {
    const baseline = [...BASE_BASELINE.slice(0, -1), 'unlisted-id'];
    const root = fixture({ baseline, fillFiller: false, manifest: fillManifest(BASE_BASELINE.slice(0, -1)) });
    expect(readBaseline(root)).toContain('unlisted-id');
    const { code, output } = runValidator(root);
    expect(code).not.toBe(0);
    expect(output).toMatch(/cookbookBaseline\.json id "unlisted-id" is not in recipes\.ids\.json/);
  });

  it('fails a baseline id that is neither live nor removed', () => {
    const baseline = [...BASE_BASELINE.slice(0, -1), 'ghost-recipe'];
    const manifest = fillManifest(BASE_BASELINE.slice(0, -1));
    manifest.ids['ghost-recipe'] = 'Ghost Recipe';
    const root = fixture({ baseline, manifest, fillFiller: false });
    expect(readBaseline(root)).toContain('ghost-recipe');
    const { code, output } = runValidator(root);
    expect(code).not.toBe(0);
    expect(output).toMatch(/cookbookBaseline\.json id "ghost-recipe" is neither a live record nor declared in `removed`/);
  });

  it('passes a baseline id that is later removed, so a removal never breaks the build', () => {
    const { records, manifest } = removal();
    const root = fixture({ records, manifest });
    expect(readBaseline(root)).toContain('alpha-recipe');
    expect(readBack(root).some((r) => r.id === 'alpha-recipe')).toBe(false);
    const { code, output } = runValidator(root);
    expect(code).toBe(0);
    expect(output).toMatch(/recipes\.json OK/);
  });

  // --- removal path (recipes.ids.json `removed`) ---------------------------

  // alpha removed, beta its successor: the record is gone, its `ids` entry stays.
  const removal = (entry = { to: 'beta-recipe', note: 'merged into beta' }) => {
    const manifest = clone(BASE_MANIFEST);
    manifest.removed = { 'alpha-recipe': entry };
    return { records: [clone(BASE_RECORDS[1])], manifest };
  };

  it('passes a declared removal with a live successor', () => {
    const { code, output } = runValidator(fixture(removal()));
    expect(code).toBe(0);
    expect(output).toMatch(summaryLine(1, 1));
  });

  it('passes a declared removal with a null successor and a versions count', () => {
    const { code, output } = runValidator(fixture(removal({ to: null, note: 'dropped', versions: 3 })));
    expect(code).toBe(0);
    expect(output).toMatch(/recipes\.json OK/);
  });

  it('still fails an undeclared removal', () => {
    const { code, output } = runValidator(fixture({ records: [clone(BASE_RECORDS[1])] }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/manifest id "alpha-recipe" .* is gone from recipes\.json/);
  });

  // The manifest is append-only, so a renamed record that is later removed
  // keeps its `renamed` exemption. Only an id that is neither live nor
  // removed is junk (previous case).
  it('passes a removed id that keeps its renamed exemption', () => {
    const { records, manifest } = removal();
    manifest.renamed['alpha-recipe'] = 'renamed before it was removed';
    const { code, output } = runValidator(fixture({ records, manifest }));
    expect(code).toBe(0);
    expect(output).toMatch(summaryLine(1, 1));
  });

  it('fails a removed id that is still in recipes.json', () => {
    const { manifest } = removal();
    const { code, output } = runValidator(fixture({ manifest }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/removed entry "alpha-recipe" is still in recipes\.json/);
  });

  it('fails a removed id that has no ids entry', () => {
    const { records, manifest } = removal();
    delete manifest.ids['alpha-recipe'];
    const { code, output } = runValidator(fixture({ records, manifest }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/removed entry "alpha-recipe" is not in recipes\.ids\.json `ids`/);
  });

  it('fails a successor that is not a recipe id', () => {
    const { code, output } = runValidator(fixture(removal({ to: 'no-such-recipe', note: 'x' })));
    expect(code).not.toBe(0);
    expect(output).toMatch(/removed entry "alpha-recipe" has successor "no-such-recipe", which is not a recipe id/);
  });

  it('fails a successor that is live but also listed as removed (no chains)', () => {
    const manifest = clone(BASE_MANIFEST);
    manifest.ids['gamma-recipe'] = 'Gamma Recipe';
    manifest.removed = {
      'gamma-recipe': { to: 'beta-recipe', note: 'removed' },
      'beta-recipe': { to: null, note: 'also removed' },
    };
    const { code, output } = runValidator(fixture({ manifest }));
    expect(code).not.toBe(0);
    expect(output).toMatch(/removed entry "gamma-recipe" has successor "beta-recipe", which is itself removed/);
  });

  it('fails a removed entry with no `to`, no note, or an unknown field', () => {
    const { code, output } = runValidator(fixture(removal({ successor: 'beta-recipe' })));
    expect(code).not.toBe(0);
    expect(output).toMatch(/removed entry "alpha-recipe" is missing `to`/);
    expect(output).toMatch(/removed entry "alpha-recipe" needs a non-empty `note`/);
    expect(output).toMatch(/removed entry "alpha-recipe" has unknown field "successor"/);
  });

  it.each([0, -1, 1.5, '2'])('fails versions %j (must be a positive integer)', (versions) => {
    const { code, output } = runValidator(fixture(removal({ to: 'beta-recipe', note: 'x', versions })));
    expect(code).not.toBe(0);
    expect(output).toMatch(/removed entry "alpha-recipe" has versions .*; it must be a positive integer/);
  });

  describe('controlled tag list', () => {
    const withTags = (tags, over = {}) => fixture({ records: [record('alpha-recipe', 'Alpha Recipe', { tags, ...over }), BASE_RECORDS[1]] });

    it('passes a controlled tag and an auto-tag word', () => {
      const { code, output } = runValidator(withTags(['#one-pan', '#make-ahead', '#soup', '#chicken']));
      expect(output).toMatch(/recipes\.json OK/);
      expect(code).toBe(0);
    });

    it.each(['#weeknight', '#greek-yogurt', '#new', '#potatoes', '#side'])('fails %s on a written recipe', (tag) => {
      const root = withTags(['#one-pan', tag]);
      // Read the mutation back before trusting the outcome (AGENTS.md, Probing a guard).
      const written = JSON.parse(readFileSync(join(root, 'src', 'data', 'recipes.json'), 'utf8'));
      expect(written[0].tags).toContain(tag);
      const { code, output } = runValidator(root);
      expect(code).not.toBe(0);
      expect(output).toContain(`has tag ${tag}, which is not on the controlled list`);
    });

    it('leaves a blank placeholder\'s tags alone until it is written', () => {
      const root = withTags(['#starch'], { is_blank: true, ingredients: [], instructions: [], description: undefined });
      const { code, output } = runValidator(root);
      expect(output).not.toMatch(/#starch/);
      expect(code).toBe(0);
    });
  });

  describe('meal sets', () => {
    const good = { id: 'alpha-beta', name: 'Alpha and beta', recipes: ['alpha-recipe', 'beta-recipe'] };
    const run = (mealSets) => runValidator(fixture({ mealSets }));

    it('passes a valid set', () => {
      expect(run([good]).code).toBe(0);
    });

    it('fails a duplicate set id', () => {
      const { code, output } = run([good, { ...good, name: 'Again' }]);
      expect(code).not.toBe(0);
      expect(output).toMatch(/duplicate meal set id "alpha-beta"/);
    });

    it('fails a set id that is not kebab-case', () => {
      for (const id of ['Alpha_Beta', 'alpha beta', '-alpha', 'alpha--beta', '']) {
        const { code, output } = run([{ ...good, id }]);
        expect(code, id).not.toBe(0);
        expect(output, id).toMatch(/id must be kebab-case/);
      }
    });

    it('fails a set with fewer than 2 recipes', () => {
      const { code, output } = run([{ ...good, recipes: ['alpha-recipe'] }]);
      expect(code).not.toBe(0);
      expect(output).toMatch(/must list at least 2 recipes \(has 1\)/);
    });

    it('fails a recipe id repeated within a set', () => {
      const { code, output } = run([{ ...good, recipes: ['alpha-recipe', 'beta-recipe', 'alpha-recipe'] }]);
      expect(code).not.toBe(0);
      expect(output).toMatch(/lists recipe id "alpha-recipe" more than once/);
    });

    it('fails a member that is not in recipes.json', () => {
      const { code, output } = run([{ ...good, recipes: ['alpha-recipe', 'ghost-recipe'] }]);
      expect(code).not.toBe(0);
      expect(output).toMatch(/recipe id "ghost-recipe" is not in recipes.json/);
    });

    it('fails a member that is a blank placeholder', () => {
      const blank = record('beta-recipe', 'Beta Recipe', { is_blank: true, ingredients: [], instructions: [], description: undefined });
      const { code, output } = runValidator(fixture({ records: [BASE_RECORDS[0], blank], mealSets: [good] }));
      expect(code).not.toBe(0);
      expect(output).toMatch(/recipe id "beta-recipe" is a blank placeholder/);
    });

    it("fails a member that is a Chef's Draft", () => {
      const draft = record('beta-recipe', 'Beta Recipe', { section: 'CHEFS DRAFTS' });
      const { code, output } = runValidator(fixture({ records: [BASE_RECORDS[0], draft], mealSets: [good] }));
      expect(code).not.toBe(0);
      expect(output).toMatch(/recipe id "beta-recipe" is a Chef's Draft/);
    });

    it('allows a hand note, and fails an empty one, a long one and a field it does not know', () => {
      expect(run([{ ...good, note: 'Bake the first one first.' }]).code).toBe(0);
      for (const note of ['', '  ', 7, 'x'.repeat(401)]) {
        const { code, output } = run([{ ...good, note }]);
        expect(code, String(note)).not.toBe(0);
        expect(output, String(note)).toMatch(/note, when present/);
      }
      const { code, output } = run([{ ...good, notes: 'typo' }]);
      expect(code).not.toBe(0);
      expect(output).toMatch(/unknown field "notes"/);
    });

    it('allows a per-person amount from 1 to 6 for a recipe counted in pieces, and fails anything else', () => {
      const rolls = record('alpha-recipe', 'Alpha Recipe', { recipeYield: '30 rolls' });
      const plain = record('beta-recipe', 'Beta Recipe', { recipeYield: '4 servings' });
      const each = (perPerson) => runValidator(fixture({ records: [rolls, plain], mealSets: [{ ...good, perPerson }] }));
      for (const n of [1, 2, 6]) expect(each({ 'alpha-recipe': n }).code, String(n)).toBe(0);
      const fails = [
        ...[0, 7, 1.5, -1, '2', null].map((n) => [{ 'alpha-recipe': n }, /must be a whole number from 1 to 6/]),
        [{ 'ghost-recipe': 2 }, /"ghost-recipe", which is not one of its recipes/],
        [{ 'beta-recipe': 2 }, /"beta-recipe", whose recipeYield is not counted in pieces/],
        ...[{}, [], 2, null].map((v) => [v, /perPerson, when present, must be an object/]),
      ];
      for (const [value, why] of fails) {
        const { code, output } = each(value);
        expect(code, JSON.stringify(value)).not.toBe(0);
        expect(output, JSON.stringify(value)).toMatch(why);
      }
    });
  });
});

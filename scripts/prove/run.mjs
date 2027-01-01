// The browser check: `npm run build && npm run prove`.
//
// Opens the BUILT site in Chrome and uses it the way a person does (journeys.mjs),
// at phone and desktop size. Exits 1 when a check fails, so the `prove` job can
// block a merge. Writes prove-out/: result.json, the pictures
// (phone-1.jpg ..., desktop-1.jpg ...) and pictures.txt, what each one shows.
//
// PROVE_SHOW   pages to picture, site paths split by spaces or commas, for the
//              "how it looks" part of the pull request: "/meals/ /r/quinoa/"
// PROVE_CHROME path to Chrome, when it is not where Playwright looks
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { journeys } from './journeys.mjs';
import { numberPictures, showPaths, slugFor, summary } from './report.mjs';

const OUT = 'prove-out';
const SIZES = [
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1280, height: 900 } },
];
const TRIES = 2;
// How many checks a full run makes at least, the "Pages to show" ones aside. A
// journey emptied or cut short drops the count under it. Raise it when journeys
// are added; it lives here because hub-coder may edit journeys, never this file.
const FEWEST_CHECKS = 103;
const SHOWN = 'Pages this change asked to show';

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const server = await preview({ preview: { port: 4179, strictPort: true, host: '127.0.0.1' }, logLevel: 'warn' });
const base = 'http://127.0.0.1:4179/bakers-recipe-list/';
const browser = await chromium.launch(
  process.env.PROVE_CHROME
    ? { executablePath: process.env.PROVE_CHROME, args: ['--no-sandbox'] }
    : { channel: 'chrome' },
);

/** One journey at one size, in a fresh browser profile. */
async function attempt(journey, size) {
  const { name, ...device } = size;
  // The service worker would answer from its cache instead of the build.
  const context = await browser.newContext({ ...device, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const checks = [];
  const pictures = [];
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
  // A crash React catches never reaches pageerror: it is only in the console.
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().split('\n')[0]); });
  const settle = () => page.waitForTimeout(150);
  const picture = async (slug, caption) => {
    await settle();
    const file = `${name}-${slug}.jpg`;
    await page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 80 });
    pictures.push({ file, size: name, caption });
  };
  const t = {
    page,
    size: name,
    settle,
    picture,
    check: (check, pass, detail = '') => checks.push({ check, pass: Boolean(pass), detail }),
    go: (path) => page.goto(base + path, { waitUntil: 'networkidle' }),
    saved: () => page.evaluate('JSON.parse(localStorage.getItem("brl_shopping_list") || "[]").length'),
  };
  try {
    await journey.run(t);
    // A journey that checked nothing has proven nothing.
    if (checks.length === 0) t.check('the journey checks something', false);
  } catch (e) {
    t.check('the journey finishes', false, String(e).split('\n')[0]);
    await picture(`stuck-${slugFor(journey.name)}`, `Where "${journey.name}" stopped`).catch(() => {});
  }
  t.check('no errors on the page', errors.length === 0, errors[0]);
  await context.close();
  return { journey: journey.name, size: name, checks, pictures, pass: checks.every((c) => c.pass) };
}

const show = showPaths(process.env.PROVE_SHOW);
const all = [
  ...(show.length ? [{
    name: SHOWN,
    async run(t) {
      for (const path of show) {
        const res = await t.go(path);
        t.check(`/${path} is a real page`, res.ok(), `${res.status()}`);
        await t.picture(`show-${slugFor(path) || 'home'}`, `/${path}`);
      }
    },
  }] : []),
  ...journeys,
];

const results = [];
for (const size of SIZES) {
  for (const journey of all) {
    let result;
    for (let n = 1; n <= TRIES; n += 1) {
      result = { ...(await attempt(journey, size)), tries: n };
      if (result.pass) break;
    }
    results.push(result);
  }
}

await browser.close();
await server.close();

const made = results.filter((r) => r.journey !== SHOWN).reduce((n, r) => n + r.checks.length, 0);
if (made < FEWEST_CHECKS) {
  results.push({
    journey: 'The check itself', size: 'all sizes', tries: 1, pass: false, pictures: [],
    checks: [{ check: 'no journey was emptied or cut short', pass: false, detail: `${made} checks ran, at least ${FEWEST_CHECKS} expected` }],
  });
}
const pass = results.every((r) => r.pass);
// phone-1.jpg, phone-2.jpg ... : the hub's card asks for them by number.
const pictures = numberPictures(results);
for (const p of pictures) renameSync(`${OUT}/${p.file}`, `${OUT}/${p.as}`);
writeFileSync(`${OUT}/pictures.txt`, pictures.map((p) => `${p.as}\t${p.caption}\n`).join(''));
writeFileSync(`${OUT}/result.json`, `${JSON.stringify({ pass, results }, null, 2)}\n`);
console.log(summary(results));
process.exit(pass ? 0 : 1);

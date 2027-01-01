// What a person does on the site, one journey each. `npm run prove` runs every
// journey in a real browser against the built site, at phone and desktop size.
//
// A change to what the site does adds or edits a journey here, in the same pull
// request. Find things the way a person does (role and visible name), never by
// class name, and check the result, not that a click happened.
//
// t.page    the Playwright page          t.go(path)       open a page of the site
// t.check(name, pass, detail)            t.saved()        lines on the saved shopping list
// t.picture(slug, caption)               a picture for the pull request

export const journeys = [
  {
    name: 'Page titles and the description use a plain hyphen',
    async run(t) {
      const { page } = t;
      const longDash = /[\u2013\u2014]/;

      await t.go('');
      const desc = (await page.locator('meta[name="description"]').first().getAttribute('content')) || '';
      t.check('the site description reads with a plain hyphen', desc.startsWith("Baker's Recipe List - a personal recipe collection") && !longDash.test(desc), desc);

      await t.go('r/lasagna/');
      await page.getByRole('heading', { level: 1, name: 'Lasagna' }).waitFor();
      await page.waitForFunction("document.title.startsWith('Lasagna')");
      t.check('a recipe title reads "Lasagna - Baker\'s Recipe List"', (await page.title()) === "Lasagna - Baker's Recipe List", await page.title());

      await t.go('meals/');
      await page.waitForFunction("document.title.startsWith('Meals')");
      const title = await page.title();
      t.check('the Meals title reads "Meals - Baker\'s Recipe List"', title === "Meals - Baker's Recipe List" && !longDash.test(title), title);
      await t.picture('meals-title', 'The Meals page, titled "Meals - Baker\'s Recipe List"');
    },
  },
  {
    name: 'Keep your place on the shopping list',
    async run(t) {
      const { page } = t;
      const list = page.getByRole('dialog', { name: 'Shopping list' });
      const checked = list.getByRole('button', { pressed: true });
      const remove = (name) => list.getByRole('button', { name: `Remove ${name}`, exact: true });

      // A dinner, one line checked off, then the same dinner again.
      await t.go('meals/lebanese-kafta-dinner/');
      const addMeal = page.getByRole('button', { name: 'Add the whole meal to the shopping list' });
      await addMeal.click();
      await list.waitFor();
      const dinner = await t.saved();
      await list.getByRole('listitem').first().getByRole('button').first().click();
      const line = await checked.innerText();
      await page.getByRole('button', { name: 'Close shopping list' }).click();
      await addMeal.click();
      await list.waitFor();
      t.check('adding a dinner again keeps the check mark', (await checked.allInnerTexts()).join() === line, `${line}, then ${(await checked.allInnerTexts()).join() || 'none'}`);

      // A recipe: one tap adds everything but the water, and ticks nothing off.
      await t.go('r/coconut-rice/');
      const boxes = page.getByRole('region', { name: 'Ingredients' }).getByRole('checkbox');
      const all = await boxes.count();
      await page.getByRole('button', { name: 'Add to shopping list' }).click();
      await list.waitFor();
      const both = await t.saved();
      t.check('one tap adds every ingredient but the water', all > 5 && both - dinner === all - 1, `${all} ingredients, ${both - dinner} added`);
      const ticked = await boxes.evaluateAll((inputs) => inputs.filter((b) => b.checked).length);
      t.check('nothing on the recipe is struck through', (await boxes.count()) === all && ticked === 0, `${ticked} of ${await boxes.count()} ticked`);

      // Remove the whole dinner, then Undo.
      await remove('Lebanese kafta dinner').click();
      t.check('one Remove takes the whole dinner and leaves the recipe', (await t.saved()) === both - dinner && await remove('Coconut Rice').isVisible(), `${both}, then ${await t.saved()}`);
      await t.picture('dinner-removed', 'A dinner taken off the list, with Undo');
      await list.getByRole('button', { name: 'Undo' }).click();
      t.check('Undo puts the dinner back, check mark and all', (await t.saved()) === both && (await checked.allInnerTexts()).join() === line, `${await t.saved()} of ${both}`);
    },
  },
  {
    name: 'Find something quick, cook it, and find it again',
    async run(t) {
      const { page, size } = t;
      const cards = page.getByRole('main').getByRole('listitem').getByRole('heading', { level: 3 });
      const servings = page.getByText(/^\d+ servings/).first();

      // Quickest first, on the list and in search.
      await t.go('');
      const quickest = page.getByRole('button', { name: 'Quickest first' });
      const firstBefore = await cards.first().innerText();
      await quickest.click();
      await page.getByRole('heading', { level: 2, name: /^Quickest first/ }).waitFor();
      t.check('Quickest first changes what the list starts with', (await cards.first().innerText()) !== firstBefore);
      await t.picture('quickest', 'The list, quickest first');
      await page.getByRole('searchbox').fill('ground beef');
      await page.getByText(/results for/).waitFor();
      t.check('search keeps Quickest first', (await quickest.getAttribute('aria-pressed')) === 'true');

      // Servings: one at a time, and still there after the full page and a refresh.
      await t.go('');
      await page.getByRole('link', { name: 'Meatloaf', exact: true }).first().click();
      await page.getByRole('button', { name: 'More servings' }).click();
      const chosen = await servings.innerText();
      t.check('one tap is one more serving', chosen.startsWith('9 servings'), chosen);
      await page.getByRole('button', { name: 'Open full page' }).click();
      await page.getByRole('heading', { level: 1, name: 'Meatloaf' }).waitFor();
      t.check('the full page keeps the servings', (await servings.innerText()) === chosen, await servings.innerText());
      await page.reload({ waitUntil: 'networkidle' });
      t.check('a refresh keeps the servings', (await servings.innerText()) === chosen, await servings.innerText());

      // The first screen of a recipe: its name and cook mode.
      await page.goto('about:blank');
      await t.go('r/pepperoncini-beef/');
      if (size === 'phone') {
        const cook = await page.getByRole('button', { name: 'Start cook mode' }).boundingBox();
        const tabs = await page.getByRole('navigation', { name: 'Main' }).last().boundingBox();
        t.check('Start cook mode is on the first screen, above the tabs', cook.y + cook.height <= tabs.y, `ends at ${Math.round(cook.y + cook.height)}, tabs at ${Math.round(tabs.y)}`);
      }
      await t.picture('recipe-page', 'A recipe from a shared link');

      // From a shared link: All recipes, then Back, stays on the site.
      await page.getByRole('button', { name: 'All recipes' }).click();
      await page.getByRole('searchbox').waitFor();
      await page.goBack();
      const again = page.getByRole('heading', { level: 1, name: 'Pepperoncini Beef' });
      await again.waitFor();
      t.check('All recipes, then Back, returns to the recipe', await again.isVisible());

      // Made it, and the Made list in the menu.
      await page.getByRole('button', { name: 'Made it' }).click();
      await page.getByRole('button', { name: 'Log a cook' }).click();
      t.check('Made it and Log a cook on one day count once', await page.getByText(/^Cooked 1×/).isVisible());
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Made' }).click();
      await page.getByRole('heading', { level: 2, name: /^Made/ }).waitFor();
      t.check('Made lists what was cooked', (await cards.allInnerTexts()).join() === 'Pepperoncini Beef', (await cards.allInnerTexts()).join());
      t.check('with the date', await page.getByText(/^Made \w+ \d+, \d{4}$/).isVisible());
      await t.picture('made', 'Made, from the menu');

      // A Chef's Draft that was cooked is there too, labelled "Draft".
      await t.go('drafts/');
      const draft = await cards.first().innerText();
      await cards.first().getByRole('link').click();
      await page.getByRole('button', { name: 'Made it' }).click();
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Made' }).click();
      await page.getByRole('heading', { level: 2, name: /^Made/ }).waitFor();
      const draftCard = page.getByRole('main').getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name: draft, exact: true }) });
      t.check("Made keeps a Chef's Draft that was cooked, labelled a draft", (await draftCard.count()) === 1 && await draftCard.getByText('Draft', { exact: true }).isVisible(), draft);
      await t.picture('made-draft', "Made, with a Chef's Draft");
    },
  },
  {
    name: 'Pick the dinners for the week',
    async run(t) {
      const { page } = t;
      await t.go('meals/');
      const bar = page.getByRole('region', { name: 'This week' });
      const list = page.getByRole('dialog', { name: 'Shopping list' });
      const add = bar.getByRole('button', { name: 'Add to shopping list' });
      const ticks = page.getByRole('checkbox');
      await ticks.nth(0).click();
      await ticks.nth(1).click();
      t.check('the bar counts the ticked dinners', await bar.getByText('2 dinners').isVisible());
      await page.getByRole('button', { name: /^More servings for/ }).first().click();
      await t.picture('picks', 'Two dinners ticked');

      await add.click();
      await list.waitFor();
      const once = await t.saved();
      t.check('one tap puts both dinners on the shopping list', once > 10, `${once} lines`);
      await t.picture('picks-list', 'Both dinners on the shopping list');
      await page.getByRole('button', { name: 'Close shopping list' }).click();
      await add.click();
      await list.waitFor();
      const twice = await t.saved();
      t.check('adding them again does not double anything', twice === once, `${once}, then ${twice}`);

      await page.reload({ waitUntil: 'networkidle' });
      t.check('the ticks are there after a reload', await ticks.nth(0).isChecked() && await ticks.nth(1).isChecked());
    },
  },
  {
    name: 'Find a recipe and shop for it',
    async run(t) {
      const { page } = t;
      await t.go('');
      const search = page.getByRole('searchbox').first();
      await search.fill('lasagna');
      const hit = page.getByRole('link', { name: /lasagna/i }).first();
      await hit.waitFor();
      await hit.click();
      const card = page.getByRole('dialog', { name: /lasagna/i });
      await card.getByRole('heading', { name: /lasagna/i }).first().waitFor();
      t.check('a searched recipe opens', /\/r\/[a-z0-9-]+\/$/.test(new URL(page.url()).pathname));
      await t.picture('recipe', 'A recipe opened from search');
      await card.getByText('Estimated nutrition').first().click();
      const calories = card.getByText('cal', { exact: true }).first();
      await calories.waitFor();
      t.check('its nutrition opens', await calories.isVisible());

      await card.getByRole('button', { name: 'Add to shopping list' }).click();
      const list = page.getByRole('dialog', { name: 'Shopping list' });
      await list.waitFor();
      const lines = await t.saved();
      t.check('its ingredients reach the shopping list', lines > 3, `${lines} lines`);

      await page.goBack();
      await list.waitFor({ state: 'hidden' });
      t.check('Back closes the list and leaves the recipe', await card.isVisible());
      await page.goBack();
      await card.waitFor({ state: 'hidden' });
      t.check('Back again closes the recipe and keeps the search', (await search.inputValue()) === 'lasagna');
    },
  },
  {
    name: 'Cook a whole meal',
    async run(t) {
      const { page } = t;
      await t.go('meals/');
      await page.getByRole('link', { name: /shawarma wrap night/i }).first().click();
      await page.getByRole('heading', { level: 1, name: /shawarma wrap night/i }).waitFor();
      const serves = page.getByRole('status').filter({ hasText: /^Serves \d+$/ });
      const before = await serves.innerText();
      await page.getByRole('button', { name: 'More servings' }).click();
      t.check('one more serving changes the meal', (await serves.innerText()) !== before, `${before}, then ${await serves.innerText()}`);
      await t.picture('meal', 'One meal');

      const add = page.getByRole('button', { name: 'Add the whole meal to the shopping list' });
      const list = page.getByRole('dialog', { name: 'Shopping list' });
      await add.click();
      await list.waitFor();
      const once = await t.saved();
      t.check('one tap puts the meal on the shopping list', once > 5, `${once} lines`);
      await t.picture('shopping-list', 'The shopping list');
      await page.getByRole('button', { name: 'Close shopping list' }).click();
      await add.click();
      await list.waitFor();
      const twice = await t.saved();
      t.check('adding it again does not double it', twice === once, `${once}, then ${twice}`);
    },
  },
  {
    name: 'Every kind of page opens',
    async run(t) {
      for (const [path, heading] of [
        ['', null],
        ['meals/', /meals/i],
        ['learning-to-cook/', /learn/i],
        ['about/', /about/i],
        ['drafts/', /drafts/i],
        ['r/tater-tot-hotdish/', /tater tot/i],
      ]) {
        await t.go(path);
        const seen = heading
          ? await t.page.getByRole('heading', { name: heading }).first().isVisible()
          : await t.page.getByRole('searchbox').first().isVisible();
        t.check(`/${path} opens`, seen);
        const wide = await t.page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
        t.check(`/${path} does not scroll sideways`, wide <= 0, `${wide}px`);
        // The three tabs: a bar at the bottom on a phone, in the header on a desktop.
        const { width, height } = t.page.viewportSize();
        const away = [];
        for (const tab of ['Recipes', 'Pinned', 'Shopping']) {
          const boxes = await Promise.all((await t.page.getByRole('navigation').getByText(tab, { exact: true }).all()).map((x) => x.boundingBox()));
          const onScreen = boxes.some((b) => b && b.width > 0 && b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height);
          if (!onScreen) away.push(tab);
        }
        t.check(`/${path} shows the Recipes, Pinned and Shopping tabs`, away.length === 0, `not on screen: ${away.join(', ')}`);
      }
    },
  },
];

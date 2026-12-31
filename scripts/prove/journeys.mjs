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
      await card.getByRole('button', { name: /^Add \d+ items?$/ }).click();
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

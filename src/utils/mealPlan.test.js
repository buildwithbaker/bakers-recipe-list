import { describe, it, expect } from 'vitest';
import mealSets from '../data/mealSets.json';
import { recipesById } from '../data/recipeIndex.js';
import { joinNames, makeAhead, mealPlan, ovenTemps, waitPlace } from './mealPlan.js';

const planOf = (id) => mealPlan(mealSets.find((s) => s.id === id).recipes.map((r) => recipesById.get(r)));
const lines = (rows) => rows.map((l) => `${l.when}: ${l.text}`);
const recipe = (name, prepTime, cookTime, extra = {}) => ({
  id: name, name, prepTime, cookTime, instructions: [{ step: 'Mix', detail: 'Stir.' }], ...extra,
});
const step = (detail) => ({ step: 'Do', detail });

describe('mealPlan: counting back', () => {
  it('puts the longest first, and never two hands-on jobs at once', () => {
    const plan = mealPlan([
      recipe('Quick', 'PT10M', 'PT20M'),
      recipe('Long', 'PT15M', 'PT1H'),
      recipe('Same', 'PT10M', 'PT20M'),
    ]);
    // Quick's hands-on is due 20 min before; Same's must then be done by 30.
    expect(lines(plan.day)).toEqual([
      '1 hr 15 min before: Start Long: 15 min hands-on, then 1 hr cooking.',
      '40 min before: Get Same ready: 10 min hands-on.',
      '30 min before: Start Quick: 10 min hands-on, then 20 min cooking.',
      '20 min before: Start cooking Same: 20 min.',
    ]);
  });

  it('runs in time order in every meal, with every recipe in it', () => {
    for (const set of mealSets) {
      const plan = planOf(set.id);
      const at = plan.day.map((l) => l.at).filter((n) => n !== null);
      expect(at, set.id).toEqual([...at].sort((a, b) => b - a));
      const text = lines([...plan.early, ...plan.day]).join(' ');
      for (const id of set.recipes) expect(text, `${set.id}: ${id}`).toContain(recipesById.get(id).name);
    }
  });

  it('rounds a start away from the meal, to 5 minutes', () => {
    const [line] = mealPlan([recipe('Rolls', 'PT10M', 'PT22M')]).day;
    expect(line.at).toBe(32);
    expect(line.when).toBe('35 min before');
  });
});

describe('mealPlan: waits', () => {
  it('puts a marinade the day before and a two-day brine two days before, longest first', () => {
    const plan = mealPlan([
      recipe('Pork', 'PT20M', 'PT55M', { waitTime: 'PT8H', waitLabel: 'marinate 8-12 hr first' }),
      recipe('Bird', 'PT20M', 'PT3H', { waitTime: 'PT48H', waitLabel: 'dry-brine 48-72 hr first' }),
    ]);
    expect(lines(plan.early)).toEqual([
      'At least 2 days before: Get Bird ready: 20 min hands-on, then it waits (dry-brine 48-72 hr).',
      'The day before: Get Pork ready: 20 min hands-on, then it waits (marinate 8-12 hr).',
    ]);
    expect(lines(plan.day)).toEqual([
      '3 hr before: Start cooking Bird: 3 hr.',
      '55 min before: Start cooking Pork: 55 min.',
    ]);
  });

  it('keeps a shorter wait on the day, before the cooking when it is a marinade', () => {
    const { early, day } = mealPlan([recipe('Chicken', 'PT10M', 'PT10M', { waitTime: 'PT4H', waitLabel: 'dry-brine 4-6 hr first' })]);
    expect(early).toEqual([]);
    expect(day.map((l) => l.at)).toEqual([260, 10]);
  });

  it('tells a wait before cooking from one after it by the steps, when the label does not say', () => {
    expect(waitPlace(recipesById.get('soft-pull-apart-dinner-rolls'))).toBe('before');
    expect(waitPlace(recipesById.get('lebanese-kafta-ground-beef-skewers'))).toBe('before');
    expect(waitPlace(recipesById.get('caramelized-french-onion-dip'))).toBe('other');
    expect(waitPlace(recipesById.get('wasabi-deviled-eggs'))).toBe('other');
    expect(waitPlace(recipesById.get('make-ahead-turkey-gravy'))).toBe('other');
  });

  it('counts a drain the recipe times leave out, and not one they already cover', () => {
    const drains = recipe('Salad', 'PT10M', 'PT0M', { instructions: [step('Salt the cucumber and let it drain 15 minutes.')] });
    expect(mealPlan([drains]).day[0]).toMatchObject({ at: 25, text: expect.stringContaining('plus a wait (its steps say 15 min)') });
    const smashed = recipesById.get('smashed-spiced-cucumbers-mint'); // 27 min, drain inside it
    expect(mealPlan([smashed]).day[0].at).toBe(27);
    const cucumber = recipesById.get('lebanese-cucumber-salad'); // 25 min, drain inside it
    expect(mealPlan([cucumber]).day[0].at).toBe(25);
    expect(mealPlan([cucumber]).day[0].text).not.toContain('plus a wait');
  });

  it('says so when a recipe is cooked but gives no cooking time', () => {
    const bird = recipe('Bird', 'PT20M', 'PT0M', { waitTime: 'PT48H', waitLabel: 'dry-brine 48-72 hr first', instructions: [step('Roast as usual.')] });
    const { early, day, oven } = mealPlan([bird]);
    expect(early[0].text).toMatch(/^Get Bird ready/);
    expect(day[0].when).toBe('No time given');
    expect(day[0].text).toMatch(/gives no cooking time, so this plan cannot say when to start it/);
    expect(oven.join(' ')).toContain('needs the oven too, and its recipe gives no temperature');
    // A dish that is simply not cooked is not flagged.
    expect(planOf('persian-chicken-plate').day.every((l) => l.at !== null)).toBe(true);
  });

  it('starts the turkey from its own roasting time, and names what its gravy still needs', () => {
    const { early, day, oven } = planOf('thanksgiving-dinner');
    expect(early[0].text).toMatch(/^Get Citrus-Herb Dry-Brined Turkey/);
    expect(day[0]).toMatchObject({ at: 330, when: '5 hr 30 min before', text: expect.stringMatching(/^Start cooking Citrus-Herb Dry-Brined Turkey/) });
    expect(day.at(-1)).toMatchObject({ when: 'Last steps', text: expect.stringContaining('steps 4 to 6 come after its wait') });
    expect(oven[0]).toMatch(/^Heat the oven to 325°F before Citrus-Herb Dry-Brined Turkey/);
  });
});

describe('mealPlan: the oven', () => {
  it('reads oven settings and not meat temperatures', () => {
    expect(ovenTemps({ instructions: [step('Heat the oven to 425°F. Roast until the thigh reads 175°F.')] })).toEqual([425]);
    expect(ovenTemps({ instructions: [step('Heat the oil to 350°F and fry.')] })).toEqual([]);
  });

  it('names two recipes that need different temperatures at the same time', () => {
    expect(planOf('meatloaf-supper').oven).toEqual([
      'Heat the oven to 350°F before Meatloaf goes in, 1 hr 15 min before you eat.',
      'Meatloaf needs the oven at 350°F and Honey Carrots needs it at 425°F at the same time. One oven cannot do both at once.',
    ]);
  });

  it('asks you to check the pans when they share a temperature, and never says they fit', () => {
    const { oven } = planOf('thanksgiving-dinner');
    expect(oven.at(-1)).toMatch(/all need the oven at 350°F around the same time\. Check that the pans fit/);
    const pair = mealPlan([
      recipe('One', 'PT5M', 'PT30M', { instructions: [step('Bake at 350°F.')] }),
      recipe('Two', 'PT5M', 'PT20M', { instructions: [step('Bake at 350°F.')] }),
    ]);
    expect(pair.oven.at(-1)).toMatch(/^One and Two both need the oven at 350°F/);
  });

  it('leaves out an oven job done the day before', () => {
    const gravy = recipesById.get('make-ahead-turkey-gravy');
    expect(ovenTemps(gravy)).toEqual([425]);
    expect(mealPlan([gravy]).oven).toEqual([]);
  });
});

describe('makeAhead', () => {
  it("quotes the recipe's own words, and only for a recipe tagged make-ahead", () => {
    expect(makeAhead(recipesById.get('cranberry-orange-sauce'))).toEqual({ quote: 'Keeps about 10 days in the fridge.', finished: true });
    expect(makeAhead(recipesById.get('cranberry-sage-stuffing'))).toEqual({
      quote: 'Up to 1 day ahead, cook the vegetables, then cool and refrigerate them.', finished: false,
    });
    expect(makeAhead(recipesById.get('meatloaf'))).toBeNull();
    // Tagged, but the recipe never says how far ahead: nothing to quote.
    expect(makeAhead(recipesById.get('cajun-blackened-chicken-cutlets'))).toBeNull();
  });

  it('every quote is in the recipe, word for word', () => {
    for (const set of mealSets) {
      const recipes = set.recipes.map((r) => recipesById.get(r));
      for (const { name, quote } of mealPlan(recipes).ahead) {
        const r = recipes.find((x) => x.name === name);
        expect(JSON.stringify([r.notes, r.instructions]), name).toContain(quote);
      }
    }
  });
});

describe('the words', () => {
  it('joins names', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A and B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('never says undefined, NaN or an empty time in any meal', () => {
    for (const set of mealSets) {
      const text = JSON.stringify(planOf(set.id));
      expect(text, set.id).not.toMatch(/undefined|NaN|\(\)|: ,/);
    }
  });
});

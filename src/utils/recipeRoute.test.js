import { describe, it, expect } from 'vitest';
import {
  aboutPath, draftsPath, isAboutPath, isDraftsPath, isLearningPath, learningPath, lessonKeyFromPath, mealKeyFromPath,
  mealsPath, recipeKeyFromPath, recipePath,
} from './recipeRoute.js';
import { rawRecipes, recipesById } from '../data/recipeIndex.js';

// The tests pass `base` explicitly: import.meta.env.BASE_URL is '/' under
// vitest and '/bakers-recipe-list/' in the app, and the round trip has to hold
// for whichever one is in force.
const BASE = '/bakers-recipe-list/';

describe('recipePath', () => {
  it('builds a trailing-slash path under the base', () => {
    expect(recipePath('spicy-pork-patties', BASE)).toBe('/bakers-recipe-list/r/spicy-pork-patties/');
  });

  it('swaps the versioned id separator for one a Windows filesystem accepts', () => {
    expect(recipePath('chicken-marinade::v2', BASE)).toBe('/bakers-recipe-list/r/chicken-marinade--v2/');
  });

  it('tolerates a base without its trailing slash', () => {
    expect(recipePath('chili', '/bakers-recipe-list')).toBe('/bakers-recipe-list/r/chili/');
  });
});

describe('recipeKeyFromPath', () => {
  it('reads the recipe back out of its path', () => {
    expect(recipeKeyFromPath('/bakers-recipe-list/r/spicy-pork-patties/', BASE)).toBe('spicy-pork-patties');
  });

  it('restores the versioned id', () => {
    expect(recipeKeyFromPath('/bakers-recipe-list/r/chicken-marinade--v2/', BASE)).toBe('chicken-marinade::v2');
  });

  it('accepts the path without its trailing slash', () => {
    expect(recipeKeyFromPath('/bakers-recipe-list/r/chili', BASE)).toBe('chili');
  });

  it('returns nothing for the list itself', () => {
    expect(recipeKeyFromPath(BASE, BASE)).toBe('');
  });

  it('returns nothing for a path outside the base', () => {
    expect(recipeKeyFromPath('/other/r/chili/', BASE)).toBe('');
  });

  it('returns nothing for a deeper path than one slug', () => {
    expect(recipeKeyFromPath('/bakers-recipe-list/r/chili/extra/', BASE)).toBe('');
  });

  it('does not throw on a malformed escape', () => {
    expect(() => recipeKeyFromPath('/bakers-recipe-list/r/%E0%A4%A/', BASE)).not.toThrow();
  });
});

describe('every recipe survives the round trip', () => {
  it('maps id → path → id for all display rows', () => {
    for (const id of recipesById.keys()) {
      expect(recipeKeyFromPath(recipePath(id, BASE), BASE)).toBe(id);
    }
    // One row per record: every record is routable.
    expect(recipesById.size).toBe(rawRecipes.length);
  });
});

describe('aboutPath / isAboutPath', () => {
  it('builds the About path under the base, with an optional question anchor', () => {
    expect(aboutPath(BASE)).toBe('/bakers-recipe-list/about/');
    expect(aboutPath(BASE, 'photos')).toBe('/bakers-recipe-list/about/#photos');
    expect(aboutPath('/bakers-recipe-list')).toBe('/bakers-recipe-list/about/');
  });

  it('recognises the About path, with or without its trailing slash', () => {
    expect(isAboutPath('/bakers-recipe-list/about/', BASE)).toBe(true);
    expect(isAboutPath('/bakers-recipe-list/about', BASE)).toBe(true);
  });

  it('is not fooled by a recipe, the list, or another site at the same path', () => {
    expect(isAboutPath('/bakers-recipe-list/', BASE)).toBe(false);
    expect(isAboutPath('/bakers-recipe-list/r/about/', BASE)).toBe(false);
    expect(isAboutPath('/bakers-recipe-list/about/more/', BASE)).toBe(false);
    expect(isAboutPath('/about/', BASE)).toBe(false);
  });

  it('does not read About as a recipe key', () => {
    expect(recipeKeyFromPath('/bakers-recipe-list/about/', BASE)).toBe('');
  });
});

describe('draftsPath / isDraftsPath', () => {
  it('builds /drafts/ under the base', () => {
    expect(draftsPath(BASE)).toBe('/bakers-recipe-list/drafts/');
    expect(draftsPath('/bakers-recipe-list')).toBe('/bakers-recipe-list/drafts/');
  });

  it('recognises the Drafts path and nothing else', () => {
    expect(isDraftsPath('/bakers-recipe-list/drafts/', BASE)).toBe(true);
    expect(isDraftsPath('/bakers-recipe-list/drafts', BASE)).toBe(true);
    expect(isDraftsPath('/bakers-recipe-list/r/drafts/', BASE)).toBe(false);
    expect(isDraftsPath('/bakers-recipe-list/about/', BASE)).toBe(false);
    expect(isDraftsPath('/drafts/', BASE)).toBe(false);
  });
});

describe('learningPath / isLearningPath / lessonKeyFromPath', () => {
  it('builds the class page and a lesson under it', () => {
    expect(learningPath(BASE)).toBe('/bakers-recipe-list/learning-to-cook/');
    expect(learningPath(BASE, 'even-dice')).toBe('/bakers-recipe-list/learning-to-cook/even-dice/');
  });

  it('tells the class page from a lesson', () => {
    expect(isLearningPath('/bakers-recipe-list/learning-to-cook/', BASE)).toBe(true);
    expect(isLearningPath('/bakers-recipe-list/learning-to-cook', BASE)).toBe(true);
    expect(isLearningPath('/bakers-recipe-list/learning-to-cook/even-dice/', BASE)).toBe(false);
    expect(lessonKeyFromPath('/bakers-recipe-list/learning-to-cook/even-dice/', BASE)).toBe('even-dice');
    expect(lessonKeyFromPath('/bakers-recipe-list/learning-to-cook/even-dice', BASE)).toBe('even-dice');
    expect(lessonKeyFromPath('/bakers-recipe-list/learning-to-cook/', BASE)).toBe('');
  });

  it('names no lesson for a deeper path, a recipe, or another site', () => {
    expect(lessonKeyFromPath('/bakers-recipe-list/learning-to-cook/even-dice/more/', BASE)).toBe('');
    expect(lessonKeyFromPath('/bakers-recipe-list/r/even-dice/', BASE)).toBe('');
    expect(lessonKeyFromPath('/learning-to-cook/even-dice/', BASE)).toBe('');
    expect(recipeKeyFromPath('/bakers-recipe-list/learning-to-cook/even-dice/', BASE)).toBe('');
  });
});

describe('meals paths', () => {
  it('builds the Meals page and one meal', () => {
    expect(mealsPath(BASE)).toBe('/bakers-recipe-list/meals/');
    expect(mealsPath(BASE, 'meatloaf-supper')).toBe('/bakers-recipe-list/meals/meatloaf-supper/');
  });

  it('reads them back: null for no meals address, empty for the page, else the id', () => {
    expect(mealKeyFromPath('/bakers-recipe-list/meals/', BASE)).toBe('');
    expect(mealKeyFromPath('/bakers-recipe-list/meals', BASE)).toBe('');
    expect(mealKeyFromPath('/bakers-recipe-list/meals/meatloaf-supper/', BASE)).toBe('meatloaf-supper');
    expect(mealKeyFromPath('/bakers-recipe-list/meals/meatloaf-supper', BASE)).toBe('meatloaf-supper');
    for (const p of ['/bakers-recipe-list/', '/bakers-recipe-list/r/meals/', '/bakers-recipe-list/mealsy/', '/bakers-recipe-list/meals/a/b/', '/meals/', undefined]) {
      expect(mealKeyFromPath(p, BASE), String(p)).toBeNull();
    }
    expect(recipeKeyFromPath('/bakers-recipe-list/meals/meatloaf-supper/', BASE)).toBe('');
  });
});

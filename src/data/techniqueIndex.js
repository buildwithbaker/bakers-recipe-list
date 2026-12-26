// The techniques (src/data/techniques.json), which are the lessons of Learn to
// Cook, their classes (src/data/classes.json) and their lookups, built once at
// module load. "Used in" reads the RAW catalog from recipeIndex.js (the same
// records findable by id and by name), never a display-renamed list.
import techniques from './techniques.json';
import classes from './classes.json';
import { rawRecipes } from './recipeIndex.js';
import { recipesUsingTechnique } from '../utils/techniqueUsage.js';
import { lessonPlaceIn } from '../utils/lessonOrder.js';

export { classes, techniques };

export const techniquesById = new Map(techniques.map((t) => [t.id, t]));

/** The recipes whose steps reference this technique id (drafts included). */
export const usedIn = (techniqueId) => recipesUsingTechnique(techniqueId, rawRecipes);

/** A lesson's class, its number there and its neighbours; null when unknown. */
export const lessonPlace = (lessonId) => lessonPlaceIn(classes, lessonId);

// One meal at /meals/<id>/: its recipes, one servings control for all of them,
// one tap to put the lot on the shopping list, what to start first, and the
// nutrition in one plate. Everything is worked out from the recipes; a meal in
// mealSets.json is only a name, a list of ids, an optional `note` and, for a
// recipe counted in pieces, an optional `perPerson` amount.
import { useEffect, useMemo } from 'react';
import { mealRecipes } from '../../utils/mealSets.js';
import { mealsPath, aboutPath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { recipePhoto } from '../../utils/recipePhoto.js';
import { SITE_NAME, mealDocumentTitle } from '../../utils/siteTitle.js';
import { shareLink } from '../../utils/shareLink.js';
import { CAPTION_LINK_TEXT, TESTED } from '../../utils/photoCaption.js';
import { canScale, defaultPeople, eachOf, maxPeople, mealPortion, portionLine } from '../../utils/mealServings.js';
import { pluralUnit } from '../../utils/authoredYield.js';
import {
  PLAN_AHEAD, PLAN_DAY, PLAN_EARLY, PLAN_FOOTNOTE, PLAN_HEADING, PLAN_OVEN, PLAN_READY, mealPlan,
} from '../../utils/mealPlan.js';
import { useMealServings } from '../../hooks/useMealServings.js';
import { useMealPlate } from '../../hooks/useMealPlate.js';
import { useToast } from '../../hooks/useToast.jsx';
import { MEALS_HEADING, MEAL_RECIPES_HEADING, mealCountLine } from '../MealsPage/mealsCopy.js';
import LazyMacroCard from '../MacroCard/LazyMacroCard.jsx';
import MealCollage from '../MealCollage/MealCollage.jsx';
import RecipeCard from '../RecipeCard/RecipeCard.jsx';
import Icon from '../Icon/Icon.jsx';
import styles from './MealPage.module.css';

export const COLLAGE_CAPTION = `AI-generated images. ${TESTED}`;

function Plan({ recipes, note }) {
  const plan = useMemo(() => mealPlan(recipes), [recipes]);
  return (
    <section className={styles.card} aria-labelledby="meal-plan">
      <h2 id="meal-plan">{PLAN_HEADING}</h2>
      {note && <p className={styles.note}>{note}</p>}
      {plan.early.length > 0 && (
        <>
          <h3>{PLAN_EARLY}</h3>
          <ul className={styles.steps}>
            {plan.early.map((l) => <li key={l.text}><b>{l.when}:</b> {l.text}</li>)}
          </ul>
        </>
      )}
      {plan.ahead.length > 0 && (
        <>
          <h3>{PLAN_AHEAD}</h3>
          <ul className={styles.steps}>
            {plan.ahead.map((l) => <li key={l.name}><b>{l.name}:</b> {l.quote}</li>)}
          </ul>
        </>
      )}
      <h3>{PLAN_DAY}</h3>
      <ol className={`${styles.steps} ${styles.day}`}>
        {plan.day.map((l) => <li key={l.text}><b>{l.when}:</b> {l.text}</li>)}
        <li><b>{PLAN_READY}</b></li>
      </ol>
      {plan.oven.length > 0 && (
        <>
          <h3>{PLAN_OVEN}</h3>
          <ul className={styles.steps}>
            {plan.oven.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </>
      )}
      <p className={styles.small}>{PLAN_FOOTNOTE}</p>
    </section>
  );
}

function Plate({ recipes, meal }) {
  const plate = useMealPlate(recipes, meal);
  const unavailable = (
    <p className={styles.small}>
      The nutrition numbers did not load. Check your connection and open this meal again.
    </p>
  );
  return (
    <section className={styles.card} aria-labelledby="meal-plate">
      <h2 id="meal-plate">Nutrition per plate</h2>
      {plate.status === 'loading' && <p className={styles.small}>Loading the nutrition numbers.</p>}
      {plate.status === 'unavailable' && unavailable}
      {plate.status === 'ok' && (
        <>
          {plate.perServing && (
            <>
              <LazyMacroCard status="ok" perServing={plate.perServing} unit="plate" fallback={unavailable} />
              <p className={styles.small}>
                One plate is {plate.counted.map((c, i) => (
                  <span key={c.id}>{i > 0 && ', '}{c.each} {pluralUnit(c.unit, c.each)} of {c.name} ({c.calories} cal)</span>
                ))}.
              </p>
            </>
          )}
          {plate.leftOut.length > 0 && (
            <>
              <h3>Left out of the total</h3>
              <ul className={styles.steps}>
                {plate.leftOut.map((l) => <li key={l.id}><b>{l.name}:</b> {l.reason}.</li>)}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

/**
 * @param meal          a row of mealSets.json
 * @param onOpenMeals   () -> the Meals page
 * @param onViewRecipe  (recipe, scale) -> the recipe's page, at this meal's amount
 * @param onAddToList   ([{ recipe, scale }], meal id) -> the shopping list
 * @param onAbout       (hash) -> the About page
 */
export default function MealPage({ meal, onOpenMeals, onViewRecipe, onAddToList, onAbout }) {
  const recipes = useMemo(() => mealRecipes(meal), [meal]);
  const max = maxPeople(recipes, meal);
  const [people, setPeople] = useMealServings(meal.id, defaultPeople(recipes, meal), max);
  // The amount of one recipe this many people need: the same number for the
  // shopping list and for the recipe's own page.
  const scaleOf = (recipe) => mealPortion(recipe, people, eachOf(meal, recipe.id)).scale;
  const [toastNode, toast] = useToast();
  const ai = recipes.some((r) => recipePhoto(r)?.ai);

  useEffect(() => {
    document.title = mealDocumentTitle(meal.name);
    return () => { document.title = SITE_NAME; };
  }, [meal.name]);

  const inApp = (fn) => (e) => {
    if (isModifiedClick(e) || !fn) return;
    e.preventDefault();
    fn();
  };

  return (
    <main className={`wrap ${styles.page}`}>
      <a className={styles.back} href={mealsPath()} onClick={inApp(onOpenMeals && (() => onOpenMeals('')))}>
        <Icon name="back" />All meals
      </a>
      <header className={styles.top}>
        <div>
          <p className={styles.kicker}>{MEALS_HEADING}</p>
          <h1 className={styles.title}>{meal.name}</h1>
          <p className={styles.count}>{mealCountLine(recipes.length)}</p>
          <button
            type="button"
            className={styles.btn}
            onClick={() => shareLink({
              title: meal.name,
              url: `${window.location.origin}${mealsPath(undefined, meal.id)}`,
              toast,
            })}
          >
            <Icon name="share" />Share
          </button>
        </div>
        <figure className={styles.figure}>
          <MealCollage recipes={recipes} size="large" className={styles.photo} />
          {ai && (
            <figcaption className={styles.small}>
              {COLLAGE_CAPTION}{' '}
              <a href={aboutPath(undefined, 'photos')} onClick={inApp(onAbout && (() => onAbout('photos')))}>
                {CAPTION_LINK_TEXT}
              </a>
            </figcaption>
          )}
        </figure>
      </header>

      <section className={styles.card} aria-labelledby="meal-servings">
        <h2 id="meal-servings">Servings for the meal</h2>
        {canScale(recipes) && (
          <div className={styles.scaler}>
            <button type="button" className={styles.stepBtn} onClick={() => setPeople(people - 1)} disabled={people <= 1} aria-label="Fewer servings">−</button>
            <span className={styles.people} role="status">Serves {people}</span>
            <button type="button" className={styles.stepBtn} onClick={() => setPeople(people + 1)} disabled={people >= max} aria-label="More servings">+</button>
          </div>
        )}
        <ul className={styles.amounts}>
          {recipes.map((r) => (
            <li key={r.id}><b>{r.name}</b><span>{portionLine(r, people, eachOf(meal, r.id))}</span></li>
          ))}
        </ul>
        {onAddToList && (
          <button
            type="button"
            className={`${styles.btn} ${styles.primary}`}
            onClick={() => onAddToList(recipes.map((recipe) => ({ recipe, scale: scaleOf(recipe) })), meal.id)}
          >
            <Icon name="list" />Add the whole meal to the shopping list
          </button>
        )}
      </section>

      <Plan recipes={recipes} note={meal.note} />

      <section aria-labelledby="meal-recipes">
        <h2 id="meal-recipes" className={styles.heading}>{MEAL_RECIPES_HEADING}</h2>
        <ul className={styles.grid}>
          {recipes.map((r) => (
            <RecipeCard
              key={r.id}
              recipe={r}
              onViewRecipe={() => onViewRecipe?.(r, scaleOf(r))}
              showCategory
            />
          ))}
        </ul>
      </section>

      <Plate recipes={recipes} meal={meal} />
      {toastNode}
    </main>
  );
}

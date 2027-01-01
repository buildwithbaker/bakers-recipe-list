// The Meals page at /meals/ (routed and prerendered like About): every meal in
// mealSets.json as one card, its collage, its name and the recipes in it. A
// meal opens its own page (MealPage).
//
// "This week": a weeknight dinner's card also has a tick box and, once ticked,
// the meal page's servings control. A bar at the bottom counts the ticks and
// puts them all on the shopping list. The ticks stay on the device
// (utils/weekPicks.js); none of it prints.
import { useEffect, useMemo, useState } from 'react';
import { allMeals, mealRecipes } from '../../utils/mealSets.js';
import { mealsPath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { joinNames } from '../../utils/mealPlan.js';
import { canScale, defaultPeople, maxPeople, mealPortions } from '../../utils/mealServings.js';
import { isWaterLine, shoppingTexts } from '../../utils/shoppingLines.js';
import { isWeekly, rememberedPeople } from '../../utils/weekPicks.js';
import { MEALS_DOCUMENT_TITLE, SITE_NAME } from '../../utils/siteTitle.js';
import { useWeekPicks } from '../../hooks/useWeekPicks.js';
import MealCollage from '../MealCollage/MealCollage.jsx';
import ServingsControl from '../ServingsControl/ServingsControl.jsx';
import Icon from '../Icon/Icon.jsx';
import {
  LIST_DIFFERS, MEALS_HEADING, MEALS_INTRO, ON_LIST, STILL_ON_LIST, WEEK_ADD, WEEK_HINT, WEEK_LABEL, WEEK_STORAGE, weekCountLine,
} from './mealsCopy.js';
import styles from './MealsPage.module.css';

// Whether every line this meal has on the list is one it would add now. Lines
// taken off by hand (already in the cupboard) are not a difference, and nor is
// water on a list saved before water was left off.
function listMatches(lines, portions) {
  const now = new Map(portions.map(({ recipe, scale }) => [recipe.id, new Set(shoppingTexts(recipe.ingredients, scale))]));
  return lines.every((line) => isWaterLine(line.text) || now.get(line.recipe)?.has(line.text));
}

/** @param people null when not ticked; @param lines this meal's lines on the shopping list */
function WeekPick({ meal, recipes, people, lines, onPick, onSay }) {
  const max = maxPeople(recipes, meal);
  const note = lines.length === 0 ? ''
    : people === null ? STILL_ON_LIST
      : listMatches(lines, mealPortions(recipes, meal, people)) ? ON_LIST : LIST_DIFFERS;

  const toggle = (e) => {
    if (e.target.checked) {
      onPick(meal.id, Math.min(max, rememberedPeople(meal.id) ?? defaultPeople(recipes, meal)));
      onSay('');
    } else {
      onPick(meal.id, null);
      onSay(lines.length ? `${meal.name}: ${STILL_ON_LIST[0].toLowerCase()}${STILL_ON_LIST.slice(1)}` : '');
    }
  };

  return (
    <div className={styles.week}>
      <div className={styles.pick}>
        <label className={styles.tick}>
          <input type="checkbox" checked={people !== null} onChange={toggle} aria-label={`${WEEK_LABEL}: ${meal.name}`} />
          {WEEK_LABEL}
        </label>
        {people !== null && canScale(recipes) && (
          <ServingsControl compact people={people} max={max} mealName={meal.name} onChange={(n) => onPick(meal.id, Math.min(max, Math.max(1, n)))} />
        )}
      </div>
      {note && <p className={styles.note}>{note}</p>}
    </div>
  );
}

/**
 * @param onOpenMeals  (meal id) -> its page
 * @param listItems    the shopping list, to say which dinners are on it
 * @param onAddMeals   ([{ mealId, portions }]) -> the shopping list
 */
export default function MealsPage({ onOpenMeals, listItems = [], onAddMeals }) {
  const [week, pick] = useWeekPicks();
  const [said, say] = useState('');
  const meals = useMemo(() => allMeals.map((meal) => ({ meal, recipes: mealRecipes(meal) })), []);
  // Never past what the meal allows, whatever was saved.
  const peopleFor = ({ meal, recipes }) => (Object.hasOwn(week, meal.id) ? Math.min(maxPeople(recipes, meal), week[meal.id]) : null);
  const picked = meals.filter((m) => peopleFor(m) !== null);

  useEffect(() => {
    document.title = MEALS_DOCUMENT_TITLE;
    return () => { document.title = SITE_NAME; };
  }, []);

  return (
    <main className={`wrap ${styles.page}`}>
      <h1 className={styles.title}>{MEALS_HEADING}<span className={styles.count}>{allMeals.length}</span></h1>
      <p className={styles.intro}>{MEALS_INTRO}</p>
      <p className={styles.hint}>{WEEK_HINT} {WEEK_STORAGE}</p>
      <ul className={styles.grid}>
        {meals.map(({ meal, recipes }) => (
          <li key={meal.id} className={styles.card}>
            <MealCollage recipes={recipes} className={styles.photo} />
            <div className={styles.text}>
              <h2 className={styles.name}>
                <a
                  href={mealsPath(undefined, meal.id)}
                  onClick={(e) => {
                    if (isModifiedClick(e) || !onOpenMeals) return;
                    e.preventDefault();
                    onOpenMeals(meal.id);
                  }}
                >
                  {meal.name}
                </a>
              </h2>
              <p className={styles.n}>{recipes.length} recipes</p>
              <p className={styles.names}>{joinNames(recipes.map((r) => r.name))}</p>
            </div>
            {isWeekly(meal.id) && (
              <WeekPick
                meal={meal}
                recipes={recipes}
                people={peopleFor({ meal, recipes })}
                lines={listItems.filter((line) => line.meal === meal.id)}
                onPick={pick}
                onSay={say}
              />
            )}
          </li>
        ))}
      </ul>
      <p className="sr-only" role="status" data-testid="week-status">{said}</p>
      {picked.length > 0 && (
        <section className={styles.bar} aria-label={WEEK_LABEL}>
          <p>{weekCountLine(picked.length)}</p>
          <button
            type="button"
            onClick={() => onAddMeals?.(picked.map(({ meal, recipes }) => ({
              mealId: meal.id, portions: mealPortions(recipes, meal, peopleFor({ meal, recipes })),
            })))}
          >
            <Icon name="list" />{WEEK_ADD}
          </button>
        </section>
      )}
    </main>
  );
}

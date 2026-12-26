// The Meals shelf on the plain Cookbook list: one short row that scrolls
// sideways on a phone, so the recipes stay near the top. RecipeList shows it
// under the same rule as Pinned and Recently viewed: never during a search,
// with a category or with a filter on.
import { allMeals, mealRecipes } from '../../utils/mealSets.js';
import { mealsPath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { MEALS_HEADING } from '../MealsPage/mealsCopy.js';
import MealCollage from '../MealCollage/MealCollage.jsx';
import shelf from '../Shelves/Shelves.module.css';
import styles from './MealShelf.module.css';

/** @param onOpenMeals (id) -> a meal's page; '' for the Meals page */
export default function MealShelf({ onOpenMeals, meals = allMeals }) {
  if (!meals.length) return null;
  const go = (id) => (e) => {
    if (isModifiedClick(e) || !onOpenMeals) return;
    e.preventDefault();
    onOpenMeals(id);
  };
  return (
    <section className={`${shelf.shelf} ${styles.meals}`} aria-labelledby="shelf-meals">
      <div className={shelf.head}>
        <h2 id="shelf-meals">{MEALS_HEADING}</h2>
        <a className={styles.all} href={mealsPath()} onClick={go('')}>See all meals</a>
      </div>
      <ul>
        {meals.map((meal) => (
          <li key={meal.id}>
            <a className={styles.meal} href={mealsPath(undefined, meal.id)} onClick={go(meal.id)}>
              <MealCollage recipes={mealRecipes(meal)} max={4} className={styles.photo} />
              <span>{meal.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

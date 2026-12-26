// The Meals page at /meals/ (routed and prerendered like About): every meal in
// mealSets.json as one card, its collage, its name and the recipes in it. A
// meal opens its own page (MealPage).
import { useEffect } from 'react';
import { allMeals, mealRecipes } from '../../utils/mealSets.js';
import { mealsPath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { joinNames } from '../../utils/mealPlan.js';
import { MEALS_DOCUMENT_TITLE, SITE_NAME } from '../../utils/siteTitle.js';
import MealCollage from '../MealCollage/MealCollage.jsx';
import { MEALS_HEADING, MEALS_INTRO } from './mealsCopy.js';
import styles from './MealsPage.module.css';

export default function MealsPage({ onOpenMeals }) {
  useEffect(() => {
    document.title = MEALS_DOCUMENT_TITLE;
    return () => { document.title = SITE_NAME; };
  }, []);

  return (
    <main className={`wrap ${styles.page}`}>
      <h1 className={styles.title}>{MEALS_HEADING}<span className={styles.count}>{allMeals.length}</span></h1>
      <p className={styles.intro}>{MEALS_INTRO}</p>
      <ul className={styles.grid}>
        {allMeals.map((meal) => {
          const recipes = mealRecipes(meal);
          return (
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
            </li>
          );
        })}
      </ul>
    </main>
  );
}

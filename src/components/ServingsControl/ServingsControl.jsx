// A meal's one servings control: fewer, "Serves 4", more. On the meal's page
// and, for a dinner ticked for this week, on its card on the Meals page.
import styles from './ServingsControl.module.css';

/**
 * @param people    the number now
 * @param max       the most it goes to (utils/mealServings.js maxPeople)
 * @param onChange  (n) -> the new number
 * @param mealName  names the meal in the buttons, where a page has several
 * @param compact   smaller type, to sit on one line in a card
 */
export default function ServingsControl({ people, max, onChange, mealName, compact = false, className = '' }) {
  const forMeal = mealName ? ` for ${mealName}` : '';
  return (
    <div className={`${styles.scaler} ${compact ? styles.compact : ''} ${className}`}>
      <button type="button" className={styles.stepBtn} onClick={() => onChange(people - 1)} disabled={people <= 1} aria-label={`Fewer servings${forMeal}`}>−</button>
      <span className={styles.people} role="status">Serves {people}</span>
      <button type="button" className={styles.stepBtn} onClick={() => onChange(people + 1)} disabled={people >= max} aria-label={`More servings${forMeal}`}>+</button>
    </div>
  );
}

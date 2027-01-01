// The recipe's ingredients: tick-off list, serving or batch scaler, copy, and
// "Add to shopping list". Rendered only by RecipeView.
// Styled by RecipeView.module.css, which stays one file: its container query,
// print block and .btn overrides cut across the sections of the recipe.
import { useMemo } from 'react';
import styles from '../RecipeView/RecipeView.module.css';
import { yieldLabel } from '../../utils/authoredYield.js';
import { scaleIngredientText } from '../../utils/scaleIngredient.js';
import { batchLine } from '../../utils/batch.js';
import { useIngredientTicks } from '../../hooks/useIngredientTicks.js';
import { recipePath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { linkIngredientText, linkTargetsFor } from '../../utils/mealSets.js';
import { recipesById } from '../../data/recipeIndex.js';
import Icon from '../Icon/Icon.jsx';

export default function RecipeIngredients({ recipeId, items, batch, scale, steps, servings, onScaleDown, onScaleUp, onAddToList, onViewRecipe, Heading, toast }) {
  const linkTargets = useMemo(() => linkTargetsFor(recipeId), [recipeId]);
  const [ticks, toggleTick, clearTicks] = useIngredientTicks(recipeId);

  if (!items?.length) return null;

  const count = items.filter((ing) => ing.type === 'item').length;
  const lineText = (ing) => (ing.type === 'item' ? scaleIngredientText(ing.text, scale) : ing.text);

  const handleCopy = () => {
    const text = items
      .filter((ing) => ing.type !== 'section')
      .map((ing) => (ing.type === 'header' ? `\n${ing.text}` : lineText(ing)))
      .join('\n').trim();
    navigator.clipboard?.writeText(text)
      .then(() => toast('Ingredients copied'))
      .catch(() => toast('Could not copy: your browser blocked the clipboard'));
  };

  return (
    <section className={styles.ingredients} aria-labelledby={`${recipeId}-ing`}>
      <div className={styles.sectionHead}>
        <Heading id={`${recipeId}-ing`}>Ingredients</Heading>
        <span className={styles.n}>{count}</span>
        {ticks.size > 0 && (
          <button type="button" className={styles.textBtn} onClick={clearTicks} data-print-hide>
            Clear ticks
          </button>
        )}
      </div>

      {(batch || servings) && (
        <div className={styles.scaler} data-print-hide>
          {/* The authored yield's own words ("4 servings", "8 patties",
              "About 24 balls"); an estimate stays "About N servings". */}
          {batch ? <span>{batchLine(batch, scale, servings)}</span> : (
            <span>{yieldLabel({ count: Math.round(servings.servings * scale), unit: servings.unit, about: servings.about })}{scale !== 1 && <> (×{scale % 1 === 0 ? scale : scale.toFixed(2)})</>}</span>
          )}
          <button type="button" className={styles.stepBtn} onClick={onScaleDown} aria-label={batch ? 'Fewer batches' : 'Fewer servings'} disabled={scale <= steps[0]}>−</button>
          <button type="button" className={styles.stepBtn} onClick={onScaleUp} aria-label={batch ? 'More batches' : 'More servings'} disabled={scale >= steps.at(-1)}>+</button>
        </div>
      )}

      <ul className={styles.ingList}>
        {items.map((ing, i) => {
          if (ing.type === 'section' || ing.type === 'header') {
            return <li key={i} className={styles.sub}>{ing.text.replace(/:$/, '')}</li>;
          }
          return (
            <li key={i}>
              <label className={styles.check}>
                <input type="checkbox" checked={ticks.has(i)} onChange={() => toggleTick(i)} />
                <span>
                  {linkIngredientText(lineText(ing), linkTargets).map((part, k) => (part.id ? (
                    <a
                      key={k}
                      href={recipePath(part.id)}
                      onClick={(e) => {
                        if (isModifiedClick(e) || !onViewRecipe) return;
                        e.preventDefault();
                        onViewRecipe(recipesById.get(part.id));
                      }}
                    >{part.text}</a>
                  ) : part.text))}
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className={styles.ingActions} data-print-hide>
        {onAddToList && (
          <button type="button" className={styles.btn} onClick={() => onAddToList(items, scale)}>
            <Icon name="plus" />Add to shopping list
          </button>
        )}
        <button type="button" className={styles.btn} onClick={handleCopy}>Copy</button>
      </div>
    </section>
  );
}

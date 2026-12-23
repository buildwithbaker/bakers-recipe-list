// The recipe's ingredients: tick-off list, serving or batch scaler, copy, and
// the "Add to shopping list" picker. Rendered only by RecipeView.
// Styled by RecipeView.module.css, which stays one file: its container query,
// print block and .btn overrides cut across the sections of the recipe.
import { useMemo, useState } from 'react';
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

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function RecipeIngredients({ recipeId, items, batch, scale, steps, servings, onScaleDown, onScaleUp, onAddToList, onListModeChange, onViewRecipe, Heading, toast }) {
  const linkTargets = useMemo(() => linkTargetsFor(recipeId), [recipeId]);
  const [ticks, toggleTick, clearTicks] = useIngredientTicks(recipeId);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());

  if (!items?.length) return null;

  const itemIndices = items.reduce((acc, ing, i) => (ing.type === 'item' ? [...acc, i] : acc), []);
  const lineText = (ing) => (ing.type === 'item' ? scaleIngredientText(ing.text, scale) : ing.text);

  // "Add to shopping list" opens a pick list with every ingredient ticked, so
  // the ones already in the cupboard can be left out.
  const startSelecting = () => {
    setSelected(new Set(itemIndices));
    setSelecting(true);
    onListModeChange?.(true);
  };
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
    onListModeChange?.(false);
  };
  const confirm = () => {
    const chosen = items.filter((ing, i) => ing.type === 'item' && selected.has(i));
    onAddToList?.(chosen, scale);
    stopSelecting();
  };
  const toggleSelected = (i) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(i)) next.delete(i); else next.add(i);
    return next;
  });

  const handleCopy = () => {
    const text = items
      .filter((ing) => ing.type !== 'section')
      .map((ing) => (ing.type === 'header' ? `\n${ing.text}` : lineText(ing)))
      .join('\n').trim();
    navigator.clipboard?.writeText(text)
      .then(() => toast('Ingredients copied'))
      .catch(() => toast('Could not copy: your browser blocked the clipboard'));
  };

  const checked = selecting ? selected : ticks;
  const onCheck = selecting ? toggleSelected : toggleTick;

  return (
    <section className={styles.ingredients} aria-labelledby={`${recipeId}-ing`}>
      <div className={styles.sectionHead}>
        <Heading id={`${recipeId}-ing`}>{selecting ? 'Add to shopping list' : 'Ingredients'}</Heading>
        <span className={styles.n}>{itemIndices.length}</span>
        {!selecting && ticks.size > 0 && (
          <button type="button" className={styles.textBtn} onClick={clearTicks} data-print-hide>
            Clear ticks
          </button>
        )}
      </div>

      {(batch || servings) && !selecting && (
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
                <input type="checkbox" checked={checked.has(i)} onChange={() => onCheck(i)} />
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
        {selecting ? (
          <>
            <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={confirm} disabled={selected.size === 0}>
              Add {plural(selected.size, 'item')}
            </button>
            <button type="button" className={styles.btn} onClick={stopSelecting}>Cancel</button>
          </>
        ) : (
          <>
            {onAddToList && (
              <button type="button" className={styles.btn} onClick={startSelecting}>
                <Icon name="plus" />Add to shopping list
              </button>
            )}
            <button type="button" className={styles.btn} onClick={handleCopy}>Copy</button>
          </>
        )}
      </div>
    </section>
  );
}

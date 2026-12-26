// The recipe's numbered method, with its Display settings, scaled-amount hints
// and the (i) that opens a step's technique. Rendered only by RecipeView.
// Styled by RecipeView.module.css, which stays one file: its container query,
// print block and .btn overrides cut across the sections of the recipe.
import styles from '../RecipeView/RecipeView.module.css';
import { batchNote } from '../../utils/batch.js';
import { hasWhy, stepNumbers } from '../../utils/whyNotes.js';
import { SCALED_STEPS_NOTE, hasStepAmounts, scaleBareStepAmounts, scaleStepAmounts, stepsScale, stripStepAmounts } from '../../utils/stepAmounts.js';
import { techniquesById } from '../../data/techniqueIndex.js';
import DisplaySettings from '../DisplaySettings/DisplaySettings.jsx';
import Icon from '../Icon/Icon.jsx';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function RecipeMethod({ steps, headingId, Heading, settings, onSettingChange, batch, scale, onTechnique }) {
  if (!steps?.length) return null;
  const count = steps.filter((s) => s.type !== 'section' && s.type !== 'header').length;
  // Numbering restarts after a version marker, so each version of a
  // multi-version recipe counts from 1.
  const numbers = stepNumbers(steps);
  const withWhy = hasWhy(steps);
  const withAmounts = hasStepAmounts(steps);
  // "Amounts in steps" off is a display transform only; the why is never
  // touched by it.
  const text = (t) => (settings.amounts ? t : stripStepAmounts(t));
  // A step's body scales with the servings: every amount while they are shown,
  // and the ones written into the sentence when they are not. A batch recipe's
  // steps never do: they are for one batch, made again.
  const body = (t) => {
    if (batch) return text(t);
    return settings.amounts ? scaleStepAmounts(t, scale) : scaleBareStepAmounts(t, scale);
  };
  // The why sits in the step's own paragraph, after a space, as its own
  // element: turning it off removes it and nothing else.
  const why = (s) => settings.why && s.why && <>{' '}<span className={styles.why}>{s.why}</span></>;
  // The (i) after a step's title opens its technique. Always shown, whether
  // the why notes are on or off. Only an id that resolves gets a button.
  const technique = (s) => {
    const t = s.technique && techniquesById.get(s.technique);
    if (!t) return null;
    return (
      <button
        type="button"
        className={styles.techBtn}
        aria-label={`How to: ${t.title}`}
        onClick={(e) => onTechnique?.(t.id, e.currentTarget)}
      >
        <Icon name="info" />
      </button>
    );
  };
  return (
    <section className={styles.method} aria-labelledby={headingId}>
      <div className={styles.sectionHead}>
        <Heading id={headingId} tabIndex={-1}>Method</Heading>
        <span className={styles.n}>{plural(count, 'step')}</span>
        {(withWhy || withAmounts) && (
          <DisplaySettings settings={settings} onChange={onSettingChange} showWhyRow={withWhy} />
        )}
      </div>
      {batch && scale > 1 && <p className={styles.scaledHint}>{batchNote(batch, scale)}</p>}
      {!batch && scale !== 1 && stepsScale(steps, settings.amounts) && (
        <p className={styles.scaledHint}>{SCALED_STEPS_NOTE}</p>
      )}
      <ol className={styles.steps}>
        {steps.map((s, i) => {
          if (numbers[i] === null) {
            return <li key={i} className={styles.sub}>{s.step}</li>;
          }
          // Classic steps carry a short title in `step` and the text in
          // `detail`; grouped steps carry the text in `step` alone.
          return (
            <li key={i} className={styles.step} data-n={numbers[i]}>
              {s.detail ? (
                <>
                  <span className={styles.stepHead}>
                    <span className={styles.stepTitle}>{text(s.step)}</span>
                    {technique(s)}
                  </span>
                  <p>{body(s.detail)}{why(s)}</p>
                </>
              ) : (
                <p>{body(s.step)}{why(s)}{technique(s)}</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

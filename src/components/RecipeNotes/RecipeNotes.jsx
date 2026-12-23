// Recipe notes: the recipe's own notes, plus the why notes while they are
// hidden from the method. Renders nothing when there is neither.
// Styled by RecipeView.module.css, which stays one file: its container query,
// print block and .btn overrides cut across the sections of the recipe.
import { useId } from 'react';
import styles from '../RecipeView/RecipeView.module.css';
import { gatherWhyNotes } from '../../utils/whyNotes.js';
import { stripStepAmounts } from '../../utils/stepAmounts.js';

export default function RecipeNotes({ notes, steps, settings, Heading }) {
  const headingId = useId();
  const gathered = settings.why ? [] : gatherWhyNotes(steps, settings.amounts ? undefined : stripStepAmounts);
  if (!notes?.length && !gathered.length) return null;
  return (
    <section className={styles.recipeNotes} aria-labelledby={headingId}>
      <div className={styles.sectionHead}>
        <Heading id={headingId}>Notes</Heading>
      </div>
      <ul className={styles.noteList}>
        {(notes ?? []).map((note, i) => <li key={`note-${i}`}>{note}</li>)}
        {gathered.map((g) => (
          <li key={`why-${g.n}-${g.label}`}>
            <span className={styles.noteStep}>{g.label}:</span> {g.why}
          </li>
        ))}
      </ul>
    </section>
  );
}

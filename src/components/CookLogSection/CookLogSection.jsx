// "My notes": the reader's own notes and cook count for a recipe, from the cook
// log. Rendered only by RecipeView.
// Styled by RecipeView.module.css, which stays one file: its container query,
// print block and .btn overrides cut across the sections of the recipe.
import { useEffect, useId, useState } from 'react';
import styles from '../RecipeView/RecipeView.module.css';
import { useCookHistoryContext } from '../../context/CookHistoryContext.jsx';
import Icon from '../Icon/Icon.jsx';

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return ''; }
}

export default function CookLogSection({ recipeId, Heading }) {
  const { cookLog, logCook, updateNotes } = useCookHistoryContext();
  const entry = cookLog[recipeId];
  const [draft, setDraft] = useState(entry?.notes ?? '');
  const [loggedFlash, setLoggedFlash] = useState(false);
  const notesId = useId();

  useEffect(() => { setDraft(cookLog[recipeId]?.notes ?? ''); }, [recipeId, cookLog]);

  const handleBlur = () => {
    const trimmed = draft.trim();
    if (trimmed !== (entry?.notes ?? '').trim()) updateNotes(recipeId, trimmed);
  };

  const handleLogCook = () => {
    logCook(recipeId);
    setLoggedFlash(true);
    setTimeout(() => setLoggedFlash(false), 2000);
  };

  const cookCount = entry?.dates?.length ?? 0;
  const lastCooked = cookCount ? formatDate(entry.dates[cookCount - 1]) : null;

  return (
    <section className={styles.notes} data-print-hide>
      <div className={styles.sectionHead}>
        <Heading>My notes</Heading>
        {cookCount > 0 && (
          <span className={styles.n}>Cooked {cookCount}×{lastCooked && <> · last {lastCooked}</>}</span>
        )}
        <button type="button" className={`${styles.btn} ${styles.push}`} onClick={handleLogCook}>
          {loggedFlash ? <><Icon name="check" />Logged</> : <><Icon name="plus" />Log a cook</>}
        </button>
      </div>
      <label htmlFor={notesId} className="sr-only">Your notes on this recipe</label>
      <textarea
        id={notesId}
        className={styles.notesArea}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={handleBlur}
        placeholder="Substitutions, tweaks, how it went…"
        rows={3}
      />
    </section>
  );
}

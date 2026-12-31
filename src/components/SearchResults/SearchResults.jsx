// Results for a search across the Cookbook and Chef's Drafts.
//
// Drafts are searched after the Cookbook, so they come last; each keeps the
// draft pill its card already shows. The mode (Name / Ingredient / All) comes
// from SearchModeContext, provided by App. Each card is told why it matched
// (`matchedLine`, see utils/search.js); a name hit has no line.
//
// "Quickest first" sits beside the count, under the mode toggle. It is the same
// setting as the one beside Filters on the list, and drafts stay last.
import { useContext, useMemo } from 'react';
import { DRAFT_ROWS, ROWS } from '../../data/catalog.js';
import { SEARCH_MODES, searchMatches } from '../../utils/search.js';
import { QUICKEST_LABEL, QUICKEST_NOTE, quickestFirst } from '../../utils/totalTime.js';
import Icon from '../Icon/Icon.jsx';
import RecipeCard from '../RecipeCard/RecipeCard.jsx';
import { SearchModeContext } from './searchModeContext.js';
import styles from './SearchResults.module.css';

const SEARCHED_ROWS = [...ROWS, ...DRAFT_ROWS];

const SCOPE = {
  [SEARCH_MODES.ALL]: { where: '', covers: 'Search covers recipe names, ingredients and tags.' },
  [SEARCH_MODES.NAME]: { where: ' in names', covers: 'Searching recipe names only.' },
  [SEARCH_MODES.INGREDIENT]: { where: ' in ingredients', covers: 'Searching ingredients only.' },
};

export default function SearchResults({ query, onViewRecipe, onClear, quickest = false, onQuickestChange }) {
  const mode = useContext(SearchModeContext);
  const scope = SCOPE[mode] ?? SCOPE[SEARCH_MODES.ALL];
  const hits = useMemo(() => {
    const found = searchMatches(SEARCHED_ROWS, query, mode);
    return quickest ? quickestFirst(found, (hit) => hit.recipe) : found;
  }, [query, mode, quickest]);
  const q = query.trim();

  if (hits.length === 0) {
    return (
      <div className={styles.empty} role="status">
        <h2>No match for “{q}”{scope.where}</h2>
        <p>{scope.covers}</p>
        <button type="button" className={styles.btn} onClick={onClear}>Clear search</button>
      </div>
    );
  }

  return (
    <>
      <div className={styles.summaryRow}>
        <p className={styles.summary} role="status">
          {hits.length} result{hits.length === 1 ? '' : 's'} for “{q}”{scope.where}
        </p>
        <button type="button" className={styles.order} aria-pressed={quickest} onClick={() => onQuickestChange?.(!quickest)}>
          <Icon name="clock" />{QUICKEST_LABEL}
        </button>
      </div>
      {quickest && <p className={styles.orderNote}>{QUICKEST_NOTE}</p>}
      <ul className={styles.grid}>
        {hits.map(({ recipe, matchedLine }) => (
          <RecipeCard
            key={recipe.id}
            recipe={recipe}
            onViewRecipe={onViewRecipe}
            showCategory
            highlight={q}
            matchedLine={matchedLine}
          />
        ))}
      </ul>
    </>
  );
}

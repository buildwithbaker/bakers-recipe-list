// The browser: narrow the Cookbook to a category, read the cards.
//
// Categories are chips (data/catalog.js), and every chip's count is the number
// of cards that chip shows, so a number can never promise rows the list does
// not have.
//
// A search replaces all of this with SearchResults, which also finds Chef's
// Drafts.
//
// Two orders take the headings away and show one run of cards, each naming its
// category: "Quickest first" (utils/totalTime.js), and the made recipes, newest
// first with the date on each card. With a category chosen, its heading stays
// and the order applies inside it.
//
// Chef's Drafts are not listed here: LISTED_ROWS is the Cookbook only. The one
// exception is the made recipes, which keep a draft that has been cooked, draft
// pill and all. A quiet footer line after the last category is the one way in to
// their own page.
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORY_BY_ID, DRAFT_ROWS, LISTED_ROWS, categoryStyle, groupByCategory,
} from '../../data/catalog.js';
import { useCookHistoryContext } from '../../context/CookHistoryContext.jsx';
import { CUISINE_TAGS, getEffectiveTags } from '../../utils/autoTags.js';
import { formatCookDate, lastCooked, newestMadeFirst } from '../../utils/cookDates.js';
import { MADE_ALL, MADE_NOT, MADE_ONLY } from '../../utils/navHistory.js';
import { QUICKEST_LABEL, QUICKEST_NOTE, quickestFirst } from '../../utils/totalTime.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { draftsPath, learningPath } from '../../utils/recipeRoute.js';
import Icon from '../Icon/Icon.jsx';
import RecipeCard from '../RecipeCard/RecipeCard.jsx';
import SearchResults from '../SearchResults/SearchResults.jsx';
import FiltersSheet from '../FiltersSheet/FiltersSheet.jsx';
import Shelves from '../Shelves/Shelves.jsx';
import MealShelf from '../MealShelf/MealShelf.jsx';

// The Filters sheet offers this many of the most-used tags, plus every cuisine
// the list has: cuisine is not a heading, so the sheet is where to pick one.
const TOP_TAGS = 24;
import styles from './RecipeList.module.css';

// What the made filter picks from: a draft that has been cooked was made too.
const MADE_FROM = [...LISTED_ROWS, ...DRAFT_ROWS];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function RecipeList({
  onViewRecipe, searchQuery, onSearch, category, onCategoryChange,
  made: madeFilter = MADE_ALL, onMadeChange, onShowAll, quickest = false, onQuickestChange,
  recentHistory = [], onClearRecent, onOpenDrafts, onOpenLearning, onOpenMeals,
}) {
  const deferredQuery = useDeferredValue(searchQuery || '');
  const isFiltering = (searchQuery || '') !== deferredQuery;
  const [pinnedFilter, setPinnedFilter] = useState(false);
  const [tagFilter, setTagFilter] = useState(() => new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { madeSet, pinnedSet, cookLog } = useCookHistoryContext();
  const chipRowRef = useRef(null);
  const filtersBtnRef = useRef(null);

  const activeFilters = (pinnedFilter ? 1 : 0) + (madeFilter !== MADE_ALL ? 1 : 0) + tagFilter.size;

  // The most-used tags, counted over everything the list shows. A tag on a
  // single recipe is not worth a filter; search finds it. A cuisine always is,
  // from its first recipe.
  const topTags = useMemo(() => {
    const counts = new Map();
    for (const r of LISTED_ROWS) {
      for (const t of getEffectiveTags(r)) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const top = new Set(ranked.filter(([, n]) => n > 1).slice(0, TOP_TAGS).map(([t]) => t));
    return ranked.filter(([t]) => top.has(t) || CUISINE_TAGS.includes(t));
  }, []);

  // The rows after the made / pinned / tag filters. Coming-soon placeholders
  // are never listed: the Chef's Drafts page names them under "Planned". The
  // category chips are counted from THIS list, so each chip's number is what
  // tapping it shows.
  const base = useMemo(() => {
    let rows = LISTED_ROWS;
    if (madeFilter === MADE_ONLY) rows = MADE_FROM.filter((r) => madeSet.has(r.id));
    else if (madeFilter === MADE_NOT) rows = rows.filter((r) => !madeSet.has(r.id));
    if (pinnedFilter) rows = rows.filter((r) => pinnedSet.has(r.id));
    for (const tag of tagFilter) rows = rows.filter((r) => getEffectiveTags(r).includes(tag));
    return rows;
  }, [madeFilter, pinnedFilter, tagFilter, madeSet, pinnedSet]);

  const groups = useMemo(() => groupByCategory(base), [base]);
  const byDate = madeFilter === MADE_ONLY;
  const sorted = useMemo(() => {
    if (quickest) return quickestFirst(base);
    return byDate ? newestMadeFirst(base, cookLog) : null;
  }, [base, quickest, byDate, cookLog]);
  // One run of cards under one heading, or a heading per category.
  const flat = !!sorted && !category;
  let shownGroups = groups;
  if (category) shownGroups = groupByCategory(sorted ?? base).filter((g) => g.category?.id === category);
  else if (flat) shownGroups = sorted.length ? [{ category: null, rows: sorted }] : [];
  const flatLabel = [byDate && 'Made', quickest && QUICKEST_LABEL].filter(Boolean).join(', ').replace(', Q', ', q');
  const shownCount = shownGroups.reduce((n, g) => n + g.rows.length, 0);

  // Keep a chip for the selected category even when a filter empties it, so
  // there is always a visible way to deselect it.
  const chips = groups.map((g) => ({ category: g.category, id: g.category.id, label: g.category.label, n: g.rows.length }));
  const selectedMissing = category && !chips.some((c) => c.id === category);

  // On a phone the chip row scrolls sideways: keep the pressed chip in view by
  // moving the row, never the page. "All" sits right after Filters and Quickest
  // first, so going back to All returns the row to its start and them with it.
  useEffect(() => {
    const row = chipRowRef.current;
    const active = row?.querySelector('[aria-pressed="true"][data-cat]');
    if (!row || !active || row.scrollWidth <= row.clientWidth) return;
    const left = active.offsetLeft - row.offsetLeft;
    const right = left + active.offsetWidth;
    if (!active.dataset.cat) row.scrollLeft = 0;
    else if (left < row.scrollLeft) row.scrollLeft = left - 16;
    else if (right > row.scrollLeft + row.clientWidth) row.scrollLeft = right - row.clientWidth + 16;
  }, [category]);

  const madeOn = (r) => {
    const at = lastCooked(cookLog[r.id]?.dates);
    return at === null ? undefined : formatCookDate(at);
  };

  const handleRandom = () => {
    const pool = shownGroups.flatMap((g) => g.rows);
    if (!pool.length) return;
    onViewRecipe(pool[Math.floor(Math.random() * pool.length)]);
  };

  const clearFilters = useCallback(() => {
    onMadeChange?.(MADE_ALL);
    setPinnedFilter(false);
    setTagFilter(new Set());
  }, [onMadeChange]);

  const toggleTag = useCallback((tag) => {
    setTagFilter((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag); else next.add(tag);
      return next;
    });
  }, []);

  const closeFilters = useCallback(() => setFiltersOpen(false), []);

  // Tags chosen but outside the top list stay visible in the sheet, so a
  // filter that is on can always be turned off.
  const sheetTags = [
    ...[...tagFilter].filter((t) => !topTags.some(([x]) => x === t)).map((t) => [t, 0]),
    ...topTags,
  ];
  const showShelves = !category && activeFilters === 0 && !quickest;
  // The menu's Made list before anything has been made.
  const nothingMade = byDate && activeFilters === 1 && !category && shownCount === 0;

  const q = deferredQuery.trim();
  if (q) {
    return (
      <main className={isFiltering ? styles.filtering : ''}>
        <SearchResults query={deferredQuery} onViewRecipe={onViewRecipe} onClear={() => onSearch?.('')} quickest={quickest} onQuickestChange={onQuickestChange} />
      </main>
    );
  }

  return (
    <main className={isFiltering ? styles.filtering : ''}>
      <div className={styles.chipRow} ref={chipRowRef} role="group" aria-label="Categories and filters">
        {/* Filters leads the row: it is the control people go looking for, and
            at the end of a sideways-scrolling row it started off-screen. */}
        <button
          ref={filtersBtnRef}
          type="button"
          className={`${styles.chip} ${styles.tool}`}
          aria-haspopup="dialog"
          aria-pressed={activeFilters > 0}
          onClick={() => setFiltersOpen(true)}
        >
          <Icon name="filter" />{activeFilters ? `Filters · ${activeFilters}` : 'Filters'}
        </button>
        <button
          type="button"
          className={`${styles.chip} ${styles.tool}`}
          aria-pressed={quickest}
          onClick={() => onQuickestChange?.(!quickest)}
        >
          <Icon name="clock" />{QUICKEST_LABEL}
        </button>
        <button
          type="button"
          className={styles.chip}
          data-cat=""
          aria-pressed={!category}
          onClick={() => onCategoryChange('')}
        >
          All<span className={styles.n}>{base.length}</span>
        </button>
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            className={styles.chip}
            style={categoryStyle(c.category)}
            data-cat={c.id}
            aria-pressed={category === c.id}
            onClick={() => onCategoryChange(category === c.id ? '' : c.id)}
          >
            <span className={styles.dot} aria-hidden="true" />
            {c.label}<span className={styles.n}>{c.n}</span>
          </button>
        ))}
        {selectedMissing && (
          <button type="button" className={styles.chip} data-cat={category} aria-pressed onClick={() => onCategoryChange('')}>
            {CATEGORY_BY_ID.get(category)?.label ?? category}<span className={styles.n}>0</span>
          </button>
        )}
        <button type="button" className={`${styles.chip} ${styles.tool}`} onClick={handleRandom}>
          <Icon name="shuffle" />Surprise me
        </button>
      </div>

      {showShelves && (
        <Shelves pinnedIds={pinnedSet} recent={recentHistory} onViewRecipe={onViewRecipe} onClearRecent={onClearRecent} />
      )}
      {showShelves && <MealShelf onOpenMeals={onOpenMeals} />}

      {nothingMade && (
        <div className={styles.empty} role="status">
          <h2>Nothing made yet</h2>
          <p>Tap Made it on a recipe and it shows up here with the date.</p>
          <button type="button" className={styles.btn} onClick={onShowAll}>Show all recipes</button>
        </div>
      )}

      {shownCount === 0 && !nothingMade && (
        <div className={styles.empty} role="status">
          <h2>Nothing matches</h2>
          <p>No recipes fit these filters.</p>
          <button type="button" className={styles.btn} onClick={() => { clearFilters(); onCategoryChange(''); }}>
            Clear filters
          </button>
        </div>
      )}

      {shownGroups.map((g) => (
        <section
          key={g.category?.id ?? 'all'}
          className={styles.group}
          style={categoryStyle(g.category)}
          aria-labelledby={`g-${g.category?.id ?? 'all'}`}
        >
          {/* A recipe-box divider tab on a rule in the category colour. */}
          <div className={styles.groupHead}>
            <h2 id={`g-${g.category?.id ?? 'all'}`}>
              {g.category?.label ?? flatLabel}<span className={styles.n}>{g.rows.length}</span>
            </h2>
          </div>
          {quickest && <p className={styles.orderNote}>{QUICKEST_NOTE}</p>}
          <ul className={styles.grid}>
            {g.rows.map((r) => (
              <RecipeCard
                key={r.id}
                recipe={r}
                onViewRecipe={onViewRecipe}
                showCategory={flat}
                madeOn={byDate ? madeOn(r) : undefined}
              />
            ))}
          </ul>
        </section>
      ))}

      {/* Footer links: Learn to Cook, and Chef's Drafts (Adam's own
          reference) when there are any. Small muted lines at the very bottom, not a tab, a chip or a heading. A real link, so it can
          be opened in a new tab; a plain click is an in-app navigation. */}
      <footer className={styles.draftsFooter}>
        <a
          href={learningPath()}
          onClick={(e) => {
            if (isModifiedClick(e) || !onOpenLearning) return;
            e.preventDefault();
            onOpenLearning();
          }}
        >
          Learn to Cook
        </a>
        {DRAFT_ROWS.length > 0 && (
          <a
            href={draftsPath()}
            onClick={(e) => {
              if (isModifiedClick(e) || !onOpenDrafts) return;
              e.preventDefault();
              onOpenDrafts();
            }}
          >
            Chef&apos;s Drafts
          </a>
        )}
      </footer>

      {filtersOpen && (
        <FiltersSheet
          onClose={closeFilters}
          returnFocusRef={filtersBtnRef}
          resultCount={shownCount}
          pinnedOnly={pinnedFilter}
          onTogglePinned={() => setPinnedFilter((v) => !v)}
          made={madeFilter}
          onMadeChange={onMadeChange}
          tags={sheetTags}
          selectedTags={tagFilter}
          onToggleTag={toggleTag}
          onClearAll={clearFilters}
        />
      )}
    </main>
  );
}

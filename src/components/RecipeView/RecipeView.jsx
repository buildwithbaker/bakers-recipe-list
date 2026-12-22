// The recipe itself: a header band in the category colour, the actions a cook
// reaches for, ingredients you can tick off, the numbered method, and below
// those the nutrition estimate and your own notes.
//
// ONE component, TWO frames. RecipeModal renders it over the list; RecipePage
// renders it at /r/<slug>/ for someone who arrived from a shared link. They are
// the same route, so a second renderer would be a second thing to keep correct
// — which is exactly how a card and its page drift apart.
import { Component, lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './RecipeView.module.css';
import { estimateServings } from '../../utils/estimateServings.js';
import { yieldLabel } from '../../utils/authoredYield.js';
import { useMacroEstimate } from '../../hooks/useMacroEstimate.js';
import { scaleIngredientText } from '../../utils/scaleIngredient.js';
import { BATCH_STEPS, batchLine, batchNote } from '../../utils/batch.js';
import { useCookHistoryContext } from '../../context/CookHistoryContext.jsx';
import { getEffectiveTags } from '../../utils/autoTags.js';
import { useToast } from '../../hooks/useToast.jsx';
import { shareLink } from '../../utils/shareLink.js';
import { useWakeLock } from '../../hooks/useWakeLock.js';
import { useIngredientTicks } from '../../hooks/useIngredientTicks.js';
import { cookModeMessage } from '../../utils/screenLock.js';
import { aboutPath, learningPath, recipePath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { SITE_NAME, recipeDocumentTitle } from '../../utils/siteTitle.js';
import { recipePhoto } from '../../utils/recipePhoto.js';
import { CAPTION_LINK_TEXT, photoCaptionFor } from '../../utils/photoCaption.js';
import { DRAFT_LABEL, isDraft } from '../../data/sections.js';
import { linkIngredientText, linkTargetsFor } from '../../utils/mealSets.js';
import { asTag, chipLabel } from '../RecipeCard/cardChips.js';
import { formatMinutes, isoToMinutes, recipeTimes } from '../../utils/isoDuration.js';
import { gatherWhyNotes, hasWhy, stepNumbers } from '../../utils/whyNotes.js';
import { SCALED_STEPS_NOTE, hasStepAmounts, scaleStepAmounts, stepsScale, stripStepAmounts } from '../../utils/stepAmounts.js';
import { techniquesById } from '../../data/techniqueIndex.js';
import { techniqueIdsOf } from '../../utils/techniqueUsage.js';
import { useTechniquePopup } from '../../hooks/useTechniquePopup.js';
import TechniqueSheet from '../TechniqueSheet/TechniqueSheet.jsx';
import { loadDisplaySettings, saveDisplaySetting } from '../../utils/displaySettings.js';
import DisplaySettings from '../DisplaySettings/DisplaySettings.jsx';
import { categoryOf, categoryStyle } from '../../data/catalog.js';
import { recipesById } from '../../data/recipeIndex.js';
import { domainOf } from '../../utils/domainOf.js';
import AiBadge from '../AiBadge/AiBadge.jsx';
import Icon from '../Icon/Icon.jsx';

const MacroCard = lazy(() => import('../MacroCard/MacroCard.jsx'));

// Silent error boundary for the macro section — if the lazy chunk 404s after
// a new deployment, the macro card just disappears instead of crashing the view.
class MacroErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

const SCALE_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const isUrl = (s) => typeof s === 'string' && /^https?:\/\//i.test(s);

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return ''; }
}

// ---------------------------------------------------------------------------
// Ingredients
// ---------------------------------------------------------------------------

// Hourglass for the Plan ahead chip. Decorative: the words carry it.
const hourglass = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9" />
  </svg>
);

function Ingredients({ recipeId, items, batch, scale, steps, servings, onScaleDown, onScaleUp, onAddToList, onListModeChange, onViewRecipe, Heading, toast }) {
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

// ---------------------------------------------------------------------------
// Method
// ---------------------------------------------------------------------------

function Method({ steps, headingId, Heading, settings, onSettingChange, batch, scale, onTechnique }) {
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
  // A step's body scales with the servings while its amounts are shown. A
  // batch recipe's steps never do: they are for one batch, made again.
  const body = (t) => {
    if (!settings.amounts) return stripStepAmounts(t);
    return batch ? t : scaleStepAmounts(t, scale);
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
      {!batch && scale !== 1 && settings.amounts && stepsScale(steps) && (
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

// ---------------------------------------------------------------------------
// Recipe notes: the recipe's own notes, plus the why notes while they are
// hidden from the method. Renders nothing when there is neither.
// ---------------------------------------------------------------------------

function RecipeNotes({ notes, steps, settings, Heading }) {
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

// ---------------------------------------------------------------------------
// Notes (cook log)
// ---------------------------------------------------------------------------

function CookLogSection({ recipeId, Heading }) {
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

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

/**
 * The recipe, with no opinion about the frame around it.
 *
 * @param recipe       the display row to render; null renders nothing
 * @param titleId      id put on the title, so a dialog frame can aria-labelledby it
 * @param headingLevel 1 on the full page (the recipe IS the page's subject), 2 in
 *                     the modal (the list is the page). Sections are one below.
 * @param barStart     frame controls at the start of the sticky bar (the page's
 *                     "All recipes")
 * @param barEnd       frame controls at the end of the sticky bar (the modal's
 *                     "Open full page" and Close)
 * @param onTagClick   tag -> search the list
 * @param onAddToList  (recipeId, items, scale) -> shopping list; omit to hide
 * @param footer       extra content after the notes (the page's "Make it a meal")
 * @param onViewRecipe (recipe) -> another recipe, from a linked ingredient line;
 *                     the link is a real <a href> and falls back to it without this
 * @param onAbout      (hash) -> the About page in-app; the AI photo caption
 *                     links to about/#photos and falls back to a plain
 *                     navigation without it
 * @param onLearn      (techniqueId) -> the Learning to Cook page in-app; the
 *                     technique popup's link falls back to a plain navigation
 *                     without it
 */
export default function RecipeView({
  recipe, titleId, headingLevel = 2, barStart = null, barEnd = null,
  onTagClick, onAddToList, footer = null, onAbout, onLearn, onViewRecipe,
}) {
  const [scale, setScale] = useState(1);
  const [listSelecting, setListSelecting] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [display, setDisplay] = useState(loadDisplaySettings);
  const [cardBusy, setCardBusy] = useState(false);
  const wakeLock = useWakeLock();
  const { madeSet, toggleMade, pinnedSet, togglePinned } = useCookHistoryContext();
  const [toastNode, toast] = useToast();
  const titleRef = useRef(null);
  const localId = useId();
  const popup = useTechniquePopup();

  const servingEstimate = useMemo(() => (recipe ? estimateServings(recipe) : null), [recipe]);
  const macroState = useMacroEstimate(recipe, servingEstimate);

  useEffect(() => { setScale(1); setListSelecting(false); }, [recipe]);

  // Name the recipe in the browser tab, history and bookmarks. Covers both
  // frames, and matters most for a returning visitor on /r/<slug>/: the service
  // worker serves them the generic shell, so the prerendered <title> never
  // reaches them.
  //
  // On the way out the tab goes to the site's own name, not back to whatever
  // was there on arrival: after a direct load of /r/<slug>/ that was this
  // recipe's own prerendered title, which would then sit on the list Back
  // lands on. Moving to another recipe runs this cleanup first, then the next
  // recipe's effect names it.
  const recipeName = recipe?.name;
  useEffect(() => {
    if (!recipeName) return undefined;
    document.title = recipeDocumentTitle(recipeName);
    return () => { document.title = SITE_NAME; };
  }, [recipeName]);

  // The sticky bar shows the recipe's name once the title itself has scrolled
  // up under it.
  useEffect(() => {
    const el = titleRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting), { rootMargin: '-56px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [recipe]);

  if (!recipe) return null;

  const openTechnique = popup.openId && techniqueIdsOf(recipe).includes(popup.openId)
    ? techniquesById.get(popup.openId)
    : null;
  const category = categoryOf(recipe);
  const photo = recipePhoto(recipe);
  const isMade = madeSet.has(recipe.id);
  const isPinned = pinnedSet.has(recipe.id);
  const methodId = `${localId}-method`;
  const TitleTag = headingLevel === 1 ? 'h1' : 'h2';
  const Heading = headingLevel === 1 ? 'h2' : 'h3';
  // Effective tags, minus any that only repeats the category label (the same
  // rule the list cards use).
  const repeat = category ? asTag(category.label) : null;
  const tags = getEffectiveTags(recipe).filter((t) => t !== repeat);
  const times = recipeTimes(recipe);
  const wait = isoToMinutes(recipe.waitTime);
  const hasSource = recipe.source && recipe.source !== 'Original';

  const scaleSteps = recipe.batch ? BATCH_STEPS : SCALE_STEPS;
  const scaleIdx = scaleSteps.indexOf(scale);
  const scaleDown = () => { if (scaleIdx > 0) setScale(scaleSteps[scaleIdx - 1]); };
  const scaleUp = () => { if (scaleIdx < scaleSteps.length - 1) setScale(scaleSteps[scaleIdx + 1]); };

  const changeDisplay = (name, on) => {
    setDisplay((prev) => ({ ...prev, [name]: on }));
    saveDisplaySetting(name, on);
  };

  // The card is a PDF built in the browser. pdf-lib and the card fonts load
  // only now, on the tap, so none of it weighs on the page.
  const handleCard = async () => {
    setCardBusy(true);
    try {
      const { downloadRecipeCard } = await import('../../utils/recipeCard.js');
      await downloadRecipeCard(recipe, display, scale);
    } catch {
      toast('Could not make the card. Check your connection and try again');
    } finally {
      setCardBusy(false);
    }
  };

  const handleCook = async () => { toast(cookModeMessage(await wakeLock.toggle())); };

  const handleShare = () => {
    // The recipe's own page, built from the id (which survives a rename). It is
    // the one URL with a prerendered file behind it, so a link preview shows
    // this recipe and not the generic shell.
    const url = `${window.location.origin}${recipePath(recipe.id)}`;
    shareLink({ title: recipe.name, url, toast });
  };

  // In-page jump that does not touch the URL: the path is the route, and a
  // #fragment would add a history entry to step back through.
  const jumpToMethod = (e) => {
    e.preventDefault();
    const target = document.getElementById(methodId);
    target?.scrollIntoView({ block: 'start' });
    target?.focus({ preventScroll: true });
  };

  const cookButton = (className, withLabel) => wakeLock.supported && (
    <button
      type="button"
      className={className}
      onClick={handleCook}
      aria-pressed={wakeLock.active}
      aria-label={withLabel ? undefined : 'Cook mode'}
    >
      <Icon name="sun" />{withLabel && (wakeLock.active ? 'Cook mode on' : 'Start cook mode')}
    </button>
  );

  return (
    <div className={styles.view} style={categoryStyle(category)}>
      {/* Sticky bar: the frame's own controls, plus the name and Cook mode
          once the header has scrolled away. Stays at most 56px tall so Close
          is always on screen, even at 390px. */}
      <div className={`${styles.bar} ${stuck ? styles.stuck : ''}`} data-print-hide>
        {barStart}
        <span className={styles.barTitle} aria-hidden="true">{recipe.name}</span>
        {stuck && cookButton(styles.iconBtn, false)}
        {barEnd}
      </div>

      <header className={styles.top}>
        <div className={styles.head}>
          <div className={styles.headText}>
            {/* The reader-facing category, never the staging state: this page
                is what a shared link opens (architecture.md §8). */}
            {/* One wrapping row above the title: the category first (a plain
                label: the main page has no category route to link to), then
                the tags, each a search. */}
            {(category || tags.length > 0) && (
              <div className={styles.pills} role="group" aria-label="Category and tags">
                {category && <span className={styles.kicker}>{category.label}</span>}
                {tags.map((tag) => (
                  <button key={tag} type="button" className={styles.tag} onClick={() => onTagClick?.(tag)} data-print-hide>
                    {chipLabel(tag)}
                  </button>
                ))}
              </div>
            )}
            <TitleTag id={titleId} ref={titleRef} className={styles.title}>{recipe.name}</TitleTag>
            {/* A Chef's Draft says so right under its name: it has not been cooked yet. */}
            {isDraft(recipe) && <p className={styles.draftLabel}>{DRAFT_LABEL}</p>}
            {!recipe.is_blank && (
              <p className={styles.facts}>
                {times && (
                  <span className={styles.time}>
                    <Icon name="clock" size={18} />
                    <b>{formatMinutes(times.ready)}</b>
                    <span className={styles.handsOn}>{` · ${formatMinutes(times.handsOn)} hands-on`}</span>
                  </span>
                )}
                {wait > 0 && (
                  <span className={styles.plan}>
                    {hourglass}
                    <span>{`Plan ahead: ${recipe.waitLabel || formatMinutes(wait)}`}</span>
                  </span>
                )}
                <a href={`#${methodId}`} onClick={jumpToMethod} data-print-hide>Jump to method</a>
                <span>
                  Source:{' '}
                  {hasSource ? (
                    isUrl(recipe.source)
                      ? <a href={recipe.source} target="_blank" rel="noreferrer noopener">{domainOf(recipe.source) || recipe.source}</a>
                      : recipe.source
                  ) : 'Original recipe'}
                </span>
              </p>
            )}
            {/* Cook mode first, then four equal tiles. Card replaced Print
                (Adam, 2026-10-06); the print stylesheet still serves Ctrl+P. */}
            <div className={styles.actions} data-print-hide>
              {!recipe.is_blank && cookButton(`${styles.btn} ${styles.primary} ${styles.cookBtn}`, true)}
              <div className={styles.tiles}>
                {!recipe.is_blank && (
                  <>
                    <button type="button" className={`${styles.btn} ${styles.tile} ${styles.pinBtn}`} aria-pressed={isPinned} onClick={() => togglePinned(recipe.id)}>
                      <Icon name="star" filled={isPinned} />{isPinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button type="button" className={`${styles.btn} ${styles.tile} ${styles.madeBtn}`} aria-pressed={isMade} onClick={() => toggleMade(recipe.id)}>
                      <Icon name="check" />Made it
                    </button>
                  </>
                )}
                <button type="button" className={`${styles.btn} ${styles.tile}`} onClick={handleShare}><Icon name="share" />Share</button>
                {!recipe.is_blank && (
                  <button type="button" className={`${styles.btn} ${styles.tile}`} onClick={handleCard} disabled={cardBusy} aria-label="Download recipe card (PDF)">
                    <Icon name="download" />Card
                  </button>
                )}
              </div>
            </div>
          </div>
          {/* Only a real photo. alt="" because the title beside it names the
              dish; describing it again is noise to a screen reader. An AI
              image is the exception: its alt says what it is, and it carries
              the badge and a caption (src/data/photoCredits.json). The
              caption links to the About page's photos question; the badge
              stays a plain label. */}
          {photo && (
            <figure className={styles.photoFigure}>
              <div className={styles.photo}>
                <img src={photo.large} alt={photo.ai ? photo.alt : ''} width="800" height="600" />
                {photo.ai && <AiBadge />}
              </div>
              {photo.ai && (
                <figcaption className={styles.photoCaption}>
                  {photoCaptionFor(recipe)}{' '}
                  <a
                    href={aboutPath(undefined, 'photos')}
                    onClick={(e) => {
                      if (isModifiedClick(e) || !onAbout) return;
                      e.preventDefault();
                      onAbout('photos');
                    }}
                  >
                    {CAPTION_LINK_TEXT}
                  </a>
                </figcaption>
              )}
            </figure>
          )}
        </div>
      </header>

      <div className={styles.body}>
        {recipe.is_blank ? (
          <p className={styles.comingSoon}>Recipe coming soon. This one is on the list.</p>
        ) : (
          <div className={styles.columns}>
            <Ingredients
              recipeId={recipe.id}
              items={recipe.ingredients}
              batch={recipe.batch}
              scale={scale}
              steps={scaleSteps}
              servings={servingEstimate}
              onScaleDown={scaleDown}
              onScaleUp={scaleUp}
              onAddToList={onAddToList ? (items, sc) => onAddToList(recipe.id, items, sc) : null}
              onListModeChange={setListSelecting}
              onViewRecipe={onViewRecipe}
              Heading={Heading}
              toast={toast}
            />
            <div className={listSelecting ? styles.dimmed : undefined}>
              <Method
                steps={recipe.instructions}
                headingId={methodId}
                Heading={Heading}
                settings={display}
                onSettingChange={changeDisplay}
                batch={recipe.batch}
                scale={scale}
                onTechnique={popup.open}
              />
              <RecipeNotes notes={recipe.notes} steps={recipe.instructions} settings={display} Heading={Heading} />
            </div>
          </div>
        )}

        {!recipe.is_blank && (
          <div className={styles.extras} data-print-hide>
            {/* Closed by default: an estimate, useful on demand, not the point
                of the page. Hidden entirely when there is nothing to estimate
                (MacroCard renders nothing for those states either). */}
            {macroState.status !== 'none' && (
              <details className={styles.nutrition}>
                <summary>Estimated nutrition</summary>
                <MacroErrorBoundary>
                  <Suspense fallback={null}>
                    <MacroCard {...macroState} unit={servingEstimate?.unit} />
                  </Suspense>
                </MacroErrorBoundary>
              </details>
            )}
            <CookLogSection recipeId={recipe.id} Heading={Heading} />
          </div>
        )}
        {footer}
      </div>
      {toastNode}
      {openTechnique && createPortal(
        <TechniqueSheet
          technique={openTechnique}
          onClose={popup.close}
          onLearn={(id) => {
            // Strip the Back stop in place, then go: Back from Learning to
            // Cook lands on this recipe with the popup closed.
            popup.leave();
            if (onLearn) onLearn(id);
            else window.location.assign(learningPath(undefined, id));
          }}
          returnFocusRef={popup.openerRef}
        />,
        document.body,
      )}
    </div>
  );
}

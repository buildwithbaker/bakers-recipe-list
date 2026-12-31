// The recipe itself: a header band in the category colour, the actions a cook
// reaches for, ingredients you can tick off, the numbered method, and below
// those the nutrition estimate and your own notes.
//
// ONE component, TWO frames. RecipeModal renders it over the list; RecipePage
// renders it at /r/<slug>/ for someone who arrived from a shared link. They are
// the same route, so a second renderer would be a second thing to keep correct
// — which is exactly how a card and its page drift apart.
//
// Its sections (RecipeIngredients, RecipeMethod, RecipeNotes, CookLogSection)
// are their own components, used only here.
import { Component, lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './RecipeView.module.css';
import { estimateServings } from '../../utils/estimateServings.js';
import { useMacroEstimate } from '../../hooks/useMacroEstimate.js';
import { BATCH_STEPS } from '../../utils/batch.js';
import { servingSteps } from '../../utils/servingSteps.js';
import { useCookHistoryContext } from '../../context/CookHistoryContext.jsx';
import { getEffectiveTags } from '../../utils/autoTags.js';
import { useNarrow } from '../../hooks/useNarrow.js';
import { useToast } from '../../hooks/useToast.jsx';
import { shareLink } from '../../utils/shareLink.js';
import { glide } from '../../utils/glide.js';
import { useRecipeScale } from '../../hooks/useRecipeScale.js';
import { useWakeLock } from '../../hooks/useWakeLock.js';
import { cookModeMessage } from '../../utils/screenLock.js';
import { aboutPath, learningPath, recipePath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { SITE_NAME, recipeDocumentTitle } from '../../utils/siteTitle.js';
import { recipePhoto } from '../../utils/recipePhoto.js';
import { CAPTION_LINK_TEXT, photoCaptionFor } from '../../utils/photoCaption.js';
import { DRAFT_LABEL, isDraft } from '../../data/sections.js';
import { asTag, chipLabel } from '../RecipeCard/cardChips.js';
import {
  formatMinutes, isoToMinutes, recipeTimes, unattendedMinutes, waitBadgeText,
} from '../../utils/isoDuration.js';
import { techniquesById } from '../../data/techniqueIndex.js';
import { techniqueIdsOf } from '../../utils/techniqueUsage.js';
import { useTechniquePopup } from '../../hooks/useTechniquePopup.js';
import TechniqueSheet from '../TechniqueSheet/TechniqueSheet.jsx';
import { loadDisplaySettings, saveDisplaySetting } from '../../utils/displaySettings.js';
import RecipeIngredients from '../RecipeIngredients/RecipeIngredients.jsx';
import RecipeMethod from '../RecipeMethod/RecipeMethod.jsx';
import RecipeNotes from '../RecipeNotes/RecipeNotes.jsx';
import CookLogSection from '../CookLogSection/CookLogSection.jsx';
import { categoryOf, categoryStyle } from '../../data/catalog.js';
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

const isUrl = (s) => typeof s === 'string' && /^https?:\/\//i.test(s);

// Hourglass for the Plan ahead and Mostly hands-off chips. Decorative: the words carry it.
const hourglass = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9" />
  </svg>
);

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
 * @param onLearn      (lessonId) -> that lesson in-app, or Learn to Cook for ''; the
 *                     technique popup's link falls back to a plain navigation
 *                     without it
 * @param startScale   the amount to open at: a meal page's servings, carried
 *                     over. It can sit between the scaler's own steps. A change the
 *                     cook makes is kept for the session (useRecipeScale)
 */
export default function RecipeView({
  recipe, titleId, headingLevel = 2, barStart = null, barEnd = null,
  onTagClick, onAddToList, footer = null, onAbout, onLearn, onViewRecipe, startScale = 1,
}) {
  const [scale, setScale] = useRecipeScale(recipe?.id, startScale);
  const [listSelecting, setListSelecting] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [display, setDisplay] = useState(loadDisplaySettings);
  const [cardBusy, setCardBusy] = useState(false);
  const wakeLock = useWakeLock();
  const narrow = useNarrow();
  const { madeSet, toggleMade, pinnedSet, togglePinned } = useCookHistoryContext();
  const [toastNode, toast] = useToast();
  const titleRef = useRef(null);
  const localId = useId();
  const popup = useTechniquePopup();

  const servingEstimate = useMemo(() => (recipe ? estimateServings(recipe) : null), [recipe]);
  const macroState = useMacroEstimate(recipe, servingEstimate);

  useEffect(() => { setListSelecting(false); }, [recipe]);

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
  const unattended = unattendedMinutes(recipe);
  const hasSource = recipe.source && recipe.source !== 'Original';

  const scaleSteps = recipe.batch ? BATCH_STEPS : servingSteps(servingEstimate);
  // The next step below or above, wherever the amount is now.
  const scaleDown = () => { const next = scaleSteps.findLast((s) => s < scale); if (next) setScale(next); };
  const scaleUp = () => { const next = scaleSteps.find((s) => s > scale); if (next) setScale(next); };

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
    target?.scrollIntoView({ block: 'start', behavior: glide() });
    target?.focus({ preventScroll: true });
  };

  // The reader-facing category, never the staging state: this page is what a
  // shared link opens (architecture.md §8). One wrapping row: the category
  // first (a plain label: the main page has no category route to link to), then
  // the tags, each a search. Above the title; on a phone below the actions, so
  // the name and cook mode are on the first screen. Moved in the page, not with
  // CSS order, so Tab goes the way the eye does.
  const pills = (category || tags.length > 0) && (
    <div className={styles.pills} role="group" aria-label="Category and tags">
      {category && <span className={styles.kicker}>{category.label}</span>}
      {tags.map((tag) => (
        <button key={tag} type="button" className={styles.tag} onClick={() => onTagClick?.(tag)} data-print-hide>
          {chipLabel(tag)}
        </button>
      ))}
    </div>
  );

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
          <div className={`${styles.headText} ${narrow ? styles.stacked : ''}`}>
            {!narrow && pills}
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
                {unattended !== null && (
                  <span className={styles.wait}>
                    {hourglass}
                    <span>{waitBadgeText(unattended)}</span>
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
            {narrow && pills}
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
            <RecipeIngredients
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
              <RecipeMethod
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
                (MacroCard renders nothing for those states either). The
                nutrition data loads when the recipe opens; until it is in the
                disclosure is here with nothing under it, as it is while the
                MacroCard chunk loads. */}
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
            // Strip the Back stop in place, then go: Back from the lesson
            // lands on this recipe with the popup closed.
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

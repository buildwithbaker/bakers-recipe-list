// One lesson of Learn to Cook, as a real page at /learning-to-cook/<id>/
// (routed and prerendered like About). The content is the lesson's item in
// src/data/techniques.json, the same one the technique popup shows the short
// version of; its place in the class is src/data/classes.json.
//
// scripts/prerender.mjs writes the same content, in the same order, into the
// page's <noscript>. Change the order here and it changes there too.
import { useEffect } from 'react';
import { lessonPlace, techniquesById, usedIn } from '../../data/techniqueIndex.js';
import { recipesById } from '../../data/recipeIndex.js';
import { BASE_PATH, learningPath, recipePath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { SITE_NAME, recipeDocumentTitle } from '../../utils/siteTitle.js';
import {
  LEARNING_HEADING, LESSON_MISTAKES, LESSON_NEEDS, LESSON_NEXT, LESSON_PRACTICE, LESSON_PREVIOUS,
  LESSON_SAFETY, LESSON_SOURCES, LESSON_STEPS, LESSON_USED_IN, lessonNumberText, minutesText,
} from '../LearningPage/learningCopy.js';
import Icon from '../Icon/Icon.jsx';
import RecipeCard from '../RecipeCard/RecipeCard.jsx';
import styles from './LessonPage.module.css';

/**
 * @param lessonId      a technique id
 * @param done          whether the reader has marked it as done
 * @param onToggleDone  (lessonId)
 * @param onLearn       (lessonId) -> that lesson, or the class page for ''
 * @param onViewRecipe  (recipe) -> the recipe, in-app
 */
export default function LessonPage({ lessonId, done, onToggleDone, onLearn, onViewRecipe }) {
  const lesson = techniquesById.get(lessonId);
  const place = lessonPlace(lessonId);

  useEffect(() => {
    document.title = recipeDocumentTitle(lesson.title);
    window.scrollTo({ top: 0 });
    return () => { document.title = SITE_NAME; };
  }, [lesson]);

  // A real link that a plain click follows in-app.
  const go = (follow) => (e) => {
    if (isModifiedClick(e) || !follow) return;
    e.preventDefault();
    follow();
  };
  const learnLink = (id) => ({ href: learningPath(undefined, id), onClick: go(onLearn && (() => onLearn(id))) });

  const others = usedIn(lessonId).filter((r) => r.id !== lesson.practice.recipe);
  const previous = techniquesById.get(place.prevId);
  const next = techniquesById.get(place.nextId);

  return (
    <main className={styles.page}>
      <a className={styles.back} {...learnLink('')}>
        <Icon name="back" />{LEARNING_HEADING}
      </a>
      <article className={styles.card} aria-labelledby="lesson-title">
        <p className={styles.kicker}>{lessonNumberText(place)}<span aria-hidden="true"> · </span>{lesson.kicker}</p>
        <h1 id="lesson-title" className={styles.title}>{lesson.title}</h1>
        <p className={styles.summary}>{lesson.summary}</p>
        <ul className={styles.facts}>
          <li><Icon name="clock" />{minutesText(lesson.minutes)}</li>
          <li>{lesson.level}</li>
          {done && <li className={styles.doneFact}><Icon name="check" />Done</li>}
        </ul>

        <h2>{LESSON_NEEDS}</h2>
        <ul className={styles.list}>
          {lesson.needs.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <p className={styles.intro}>{lesson.intro}</p>

        {/* An <img>, not inline SVG: every drawing uses the same two ids for
            its title and description, so two on one page would mix them up.
            The size holds its place: a drawing that arrived late pushed the
            page down and Back landed below where you were. */}
        {lesson.diagrams.map((d) => (
          <img key={d.src} className={styles.diagram} src={`${BASE_PATH}${d.src}`} alt={d.alt} width="400" height={d.height} decoding="async" />
        ))}

        <h2>{LESSON_STEPS}</h2>
        <ol className={styles.steps}>
          {lesson.steps.map((s) => (
            <li key={s.step}>
              <strong>{s.step}</strong>
              <p>{s.detail}</p>
              {s.why && <p className={styles.why}>{s.why}</p>}
            </li>
          ))}
        </ol>

        {lesson.extra && (
          <>
            <h2>{lesson.extra.title}</h2>
            {lesson.extra.text.map((p) => <p key={p} className={styles.para}>{p}</p>)}
          </>
        )}

        <h2>{LESSON_MISTAKES}</h2>
        <ul className={styles.mistakes}>
          {lesson.mistakes.map((m) => (
            <li key={m.problem}>
              <strong>{m.problem}</strong>
              <p>{m.cause}.</p>
              <p><strong>Fix:</strong> {m.fix}.</p>
            </li>
          ))}
        </ul>

        <section className={styles.safety} aria-labelledby="lesson-safety">
          <h2 id="lesson-safety">{LESSON_SAFETY}</h2>
          <ul className={styles.list}>
            {lesson.safety.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>

        <h2>{LESSON_PRACTICE}</h2>
        <p className={styles.para}>{lesson.practice.why}</p>
        <ul className={styles.practice}>
          <RecipeCard recipe={recipesById.get(lesson.practice.recipe)} onViewRecipe={onViewRecipe} showCategory />
        </ul>

        {others.length > 0 && (
          <>
            <h2>{LESSON_USED_IN}</h2>
            <ul className={styles.links}>
              {others.map((r) => (
                <li key={r.id}><a href={recipePath(r.id)} onClick={go(onViewRecipe && (() => onViewRecipe(r)))}>{r.name}</a></li>
              ))}
            </ul>
          </>
        )}

        <h2>{LESSON_SOURCES}</h2>
        <ul className={styles.links}>
          {lesson.sources.map((s) => (
            <li key={s.name}>
              {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}
            </li>
          ))}
        </ul>

        {/* Constant name, state in aria-pressed, the tick and the colour. */}
        <button
          type="button"
          className={styles.doneBtn}
          aria-pressed={done}
          aria-label="Mark as done"
          onClick={() => onToggleDone(lessonId)}
        >
          {done ? <><Icon name="check" />Done</> : 'Mark as done'}
        </button>
      </article>

      <nav className={styles.nav} aria-label="Lessons">
        {previous && (
          <a {...learnLink(previous.id)}>
            <Icon name="back" />
            <span><small>{LESSON_PREVIOUS}</small>{previous.title}</span>
          </a>
        )}
        {next && (
          <a className={styles.next} {...learnLink(next.id)}>
            <span><small>{LESSON_NEXT}</small>{next.title}</span>
            <Icon name="back" />
          </a>
        )}
      </nav>
    </main>
  );
}

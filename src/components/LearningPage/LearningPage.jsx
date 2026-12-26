// Learn to Cook, as a real page at /learning-to-cook/ (routed and prerendered
// like About): one card per class (src/data/classes.json) with its lessons in
// order. Each lesson is a page of its own (LessonPage). A lesson the reader has
// marked as done shows a tick here; the control is on the lesson.
//
// The page's own words live in learningCopy.js, shared with
// scripts/prerender.mjs. Lessons are not part of recipe search and not in any
// recipe JSON-LD.
import { useEffect } from 'react';
import { classes, techniquesById } from '../../data/techniqueIndex.js';
import { learningPath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { LEARNING_DOCUMENT_TITLE, SITE_NAME } from '../../utils/siteTitle.js';
import Icon from '../Icon/Icon.jsx';
import { LEARNING_HEADING, LEARNING_INTRO, minutesText } from './learningCopy.js';
import styles from './LearningPage.module.css';

/**
 * @param done     Set of lesson ids marked as done
 * @param onLearn  (lessonId) -> that lesson, in-app
 */
export default function LearningPage({ done, onLearn }) {
  useEffect(() => {
    document.title = LEARNING_DOCUMENT_TITLE;
    window.scrollTo({ top: 0 });
    return () => { document.title = SITE_NAME; };
  }, []);

  return (
    <main className={styles.page}>
      <h1 id="learning-title" className={styles.title}>{LEARNING_HEADING}</h1>
      <p className={styles.intro}>{LEARNING_INTRO}</p>
      {classes.map((group) => {
        const lessons = group.lessons.map((id) => techniquesById.get(id));
        const doneCount = lessons.filter((l) => done.has(l.id)).length;
        return (
          <section key={group.id} className={styles.card} aria-labelledby={`${group.id}-title`}>
            <h2 id={`${group.id}-title`} className={styles.cardTitle}>{group.title}</h2>
            <p className={styles.summary}>{group.summary}</p>
            <p className={styles.progress}>{`${doneCount} of ${lessons.length} lessons done`}</p>
            <ol className={styles.lessons}>
              {lessons.map((lesson, i) => {
                const isDone = done.has(lesson.id);
                return (
                  <li key={lesson.id} className={styles.lesson} data-done={isDone || undefined}>
                    <span className={styles.number} aria-hidden="true">
                      {isDone ? <Icon name="check" /> : i + 1}
                    </span>
                    <div className={styles.text}>
                      <h3 className={styles.lessonTitle}>
                        <a
                          className={styles.link}
                          href={learningPath(undefined, lesson.id)}
                          onClick={(e) => {
                            if (isModifiedClick(e) || !onLearn) return;
                            e.preventDefault();
                            onLearn(lesson.id);
                          }}
                        >
                          {lesson.title}
                        </a>
                      </h3>
                      <p className={styles.line}>{lesson.summary}</p>
                      <p className={styles.meta}>
                        <Icon name="clock" />
                        {minutesText(lesson.minutes)}
                        {isDone && <span className={styles.done}>Done</span>}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </main>
  );
}

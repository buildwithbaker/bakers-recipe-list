// The words of the Learn to Cook pages that are not lesson content, in ONE
// place: LearningPage and LessonPage render them and scripts/prerender.mjs
// imports them for the head and <noscript>. The lessons themselves are
// src/data/techniques.json and the class is src/data/classes.json.
export const LEARNING_HEADING = 'Learn to Cook';
export const LEARNING_INTRO = 'Short lessons on the techniques the recipes lean on, each with a drawing, the steps and a recipe to practice on.';
export const LEARNING_DESCRIPTION = LEARNING_INTRO;

export const LESSON_NEEDS = 'What you need';
export const LESSON_STEPS = 'Steps';
export const LESSON_MISTAKES = 'Common mistakes';
export const LESSON_SAFETY = 'Stay safe';
export const LESSON_PRACTICE = 'Practice recipe';
export const LESSON_USED_IN = 'Also used in';
export const LESSON_SOURCES = 'Sources';
export const LESSON_PREVIOUS = 'Previous lesson';
export const LESSON_NEXT = 'Next lesson';

export const minutesText = (n) => `${n} min`;
export const lessonNumberText = ({ number, total }) => `Lesson ${number} of ${total}`;

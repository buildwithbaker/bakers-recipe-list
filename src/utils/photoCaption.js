// The caption under an AI-generated recipe photo (RecipeView): one sentence
// saying what the image is, then whether the dish itself has been cooked,
// then a "Why?" link to the About page's photos question. Only "Why?" is the
// link. Two lines at most on a 360px phone (Adam, 2026-10-06).
//
// The cooked line is about the dish, not the wording of today's steps, which can
// be newer than the last time it was cooked (Adam, 2026-12-31). A Chef's Draft
// has not been cooked yet, so its caption must never carry it (Adam, 2026-10-11).
import { isDraft } from '../data/sections.js';

export const AI_CAPTION = 'AI-generated image.';
export const TESTED = 'Every dish here has been cooked by a real person. Steps get updated.';
export const DRAFT_NOTE = "This one is a Chef's Draft: I haven't cooked it yet.";
// The same draft once it is marked made on this device.
export const DRAFT_MADE_NOTE = "This one is a Chef's Draft.";
export const AI_PHOTO_CAPTION = `${AI_CAPTION} ${TESTED}`;
export const DRAFT_PHOTO_CAPTION = `${AI_CAPTION} ${DRAFT_NOTE}`;
export const DRAFT_MADE_PHOTO_CAPTION = `${AI_CAPTION} ${DRAFT_MADE_NOTE}`;
export const CAPTION_LINK_TEXT = 'Why?';

// The caption sentence(s) for this recipe's AI photo, before the "Why?" link.
// `made`: marked made on this device.
export const photoCaptionFor = (recipe, made = false) => {
  if (!isDraft(recipe)) return AI_PHOTO_CAPTION;
  return made ? DRAFT_MADE_PHOTO_CAPTION : DRAFT_PHOTO_CAPTION;
};

import { describe, it, expect } from 'vitest';
import { AI_PHOTO_CAPTION, CAPTION_LINK_TEXT, DRAFT_PHOTO_CAPTION, TESTED, photoCaptionFor } from './photoCaption.js';

describe('AI photo caption', () => {
  it('says what the image is and that the dish has been cooked', () => {
    expect(AI_PHOTO_CAPTION).toBe(
      'AI-generated image. Every dish here has been cooked by a real person. Steps get updated.',
    );
  });

  it('ends with a short "Why?" link', () => {
    expect(CAPTION_LINK_TEXT).toBe('Why?');
  });

  it('never makes the cooked claim for a Chef\'s Draft', () => {
    expect(DRAFT_PHOTO_CAPTION).toBe("AI-generated image. This one is a Chef's Draft: I haven't cooked it yet.");
    expect(photoCaptionFor({ section: 'CHEFS DRAFTS' })).toBe(DRAFT_PHOTO_CAPTION);
    expect(photoCaptionFor({ section: 'CHEFS DRAFTS' })).not.toContain(TESTED);
  });

  it('keeps the cooked claim for a cookbook recipe', () => {
    expect(photoCaptionFor({ section: 'AMERICAN' })).toBe(AI_PHOTO_CAPTION);
  });
});

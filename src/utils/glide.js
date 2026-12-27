// How a scroll the reader asked for on this page should move: a glide, or a
// jump for someone who has asked for less motion.
//
// Only for "Jump to method" and a tap on the current tab. Never for going to a
// new page or coming Back: an animated one can stop part-way (globals.css).
export function glide() {
  const calm = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return calm ? 'auto' : 'smooth';
}

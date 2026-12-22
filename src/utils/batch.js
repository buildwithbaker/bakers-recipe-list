// A recipe sized to one pan (`batch`, e.g. "one 9x13") is made again rather
// than made bigger: the list scales by whole batches and the steps stay as
// tested.
import { yieldLabel } from './authoredYield.js';

export const BATCH_STEPS = [1, 2, 3, 4];

const NUMBER_WORDS = { 2: 'two', 3: 'three', 4: 'four' };
const TIMES_WORDS = { 2: 'twice', 3: 'three times', 4: 'four times' };

const pluralPan = (pan) => {
  if (/loaf$/i.test(pan)) return pan.replace(/f$/i, 'ves');
  return /(?:sh|ch|ss)$/i.test(pan) ? `${pan}es` : `${pan}s`;
};

// "one 9x13", "two 9x13s"; a pan not written as "one ..." gets "×N".
export function panLabel(batch, count) {
  if (count === 1) return batch;
  const one = /^one\s+(.+)$/i.exec(batch);
  return one ? `${NUMBER_WORDS[count]} ${pluralPan(one[1])}` : `${batch} ×${count}`;
}

// The batch control's line: "2 batches (two 9x13s) · 16 servings".
export function batchLine(batch, count, servings) {
  const line = `${count} ${count === 1 ? 'batch' : 'batches'} (${panLabel(batch, count)})`;
  if (!servings) return line;
  const total = yieldLabel({ count: Math.round(servings.servings * count), unit: servings.unit, about: servings.about });
  return `${line} · ${total.replace(/^About/, 'about')}`;
}

export const batchNote = (batch, count) =>
  `Sized for ${batch}. The list above is for ${count} batches; the steps are for one batch. Make it ${TIMES_WORDS[count]}.`;

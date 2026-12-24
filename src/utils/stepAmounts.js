// The quantities a step repeats from the ingredient list, like "(1 tsp)".
// With "Amounts in steps" on they scale with the servings control; with it off
// they are taken out, and an amount written into the sentence still scales.
// Display transforms only: recipes.json, the ingredients,
// the why notes and the JSON-LD never pass through here.
import { AMOUNT_PATTERN as AMOUNT, scaleLeadingAmount, scaleSizedContainer } from './scaleIngredient.js';
import { agreeNoun } from './unitNouns.js';

const FRACTIONS = '¼½¾⅓⅔⅛⅜⅝⅞';

// A parenthetical is an amount when it starts with a quantity: a digit, a
// Unicode fraction, or one of the words cooks write before one.
const QUANTITY_START = new RegExp(
  `^(?:[0-9${FRACTIONS}]|(?:about|scant|up to|a pinch|pinch|start with|from)\\b)`,
  'i',
);

// ...unless it is a duration, which starts with a number too but is an
// instruction, not an amount: "(5-6 hr Ahead)", "(4-5 min max)".
const DURATION = new RegExp(
  `^[0-9${FRACTIONS}][0-9${FRACTIONS}\\s.\\-–]*(?:hrs?|hours?|mins?|minutes?|secs?|seconds?)\\b`,
  'i',
);

export function isAmountParenthetical(content) {
  const c = content.trim();
  return QUANTITY_START.test(c) && !DURATION.test(c);
}

// Words that come before the number: "(about ½ cup)", "(from the 12 cups)".
const LEAD_IN = /^\s*(?:(?:about|scant|up to|start with|from(?: the)?)\s+)?/i;

// A number that is not a quantity of food: a temperature, a time, a size.
const NOT_A_QUANTITY = new RegExp(
  `^(?:${AMOUNT})(?:\\s*(?:-|–|to)\\s*(?:${AMOUNT}))?\\s*-?\\s*`
    + '(?:°|degrees?\\b|F\\b|%|inch|in\\b|x\\s*\\d|hrs?\\b|hours?\\b|mins?\\b|minutes?\\b'
    + '|secs?\\b|seconds?\\b|days?\\b|times\\b|if cold\\b|portions?\\b)',
  'i',
);

// Also not an amount: a rate ("1 tsp per lb"), and oil measured by the pan's depth.
const FIXED_CONTENT = /^\S+\s+\S+\s+per\b|\benough for\b.*\binch/i;

// A vessel's size, which never scales: a number hyphenated to its unit
// ("3-quart", "4- to 5-quart"), a hyphenated capacity anywhere in the
// parenthesis, or "5 quarts or more".
const HYPHENATED_START = new RegExp(
  `^(?:${AMOUNT})(?:\\s*[-–]\\s*(?:${AMOUNT}))?-(?=[a-z\\s])`,
  'i',
);
const HYPHENATED_CAPACITY = new RegExp(`(?:${AMOUNT})-(?:quart|qt|cup|pint)\\b`, 'i');
const CAPACITY_CONTENT = new RegExp(
  `^(?:at least\\s+(?:${AMOUNT})\\s+(?:quarts?|qt)|(?:${AMOUNT})\\s+(?:quarts?|qt)\\s+or\\s+(?:more|larger))\\b`,
  'i',
);

/**
 * Whether a parenthesis holds an amount of food: the one test behind both
 * scaling it and taking it out, so a temperature, a time or a size is left
 * alone by both.
 */
export function isStepAmount(content) {
  if (!isAmountParenthetical(content)) return false;
  const c = content.trim();
  const body = c.slice(c.match(LEAD_IN)[0].length);
  return ![NOT_A_QUANTITY, FIXED_CONTENT, HYPHENATED_START, HYPHENATED_CAPACITY, CAPACITY_CONTENT]
    .some((re) => re.test(body));
}

export function stripStepAmounts(text) {
  if (!text) return text;
  return text
    .replace(/\s*\(([^()]*)\)/g, (match, content) => (isStepAmount(content) ? '' : match))
    .replace(/ {2,}/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1')
    .trim();
}

// Whether turning "Amounts in steps" off would change anything on this recipe.
export const hasStepAmounts = (steps) =>
  (steps ?? []).some((s) => [s.step, s.detail].some((t) => t && stripStepAmounts(t) !== t));

// ---------------------------------------------------------------------------
// Scaling
// ---------------------------------------------------------------------------

const UNITS = 'cups?|Tbsp|tsp|quarts?|pints?|lbs?|oz|cloves?|jars?|cans?|cartons?|packages?';

// A second amount of the same thing inside one parenthesis: "2 Tbsp + 2 tsp",
// "1 Tbsp fresh or 1 tsp dried", "8, about 2½ lb". A per-piece or per-serving
// size ("about 6 oz each") stays.
const SECOND_RE = new RegExp(
  `(\\+\\s*|\\bplus\\s+|\\bor\\s+(?:about\\s+)?|,\\s*about\\s+)((?:${AMOUNT})(?:(?:\\s*[-–]\\s*|\\s+to\\s+)(?:${AMOUNT}))?)`
    + `(\\s+(?:${UNITS})\\b)(?!\\s+(?:each|per)\\b)`,
  'g',
);

function scaleAmountContent(content, factor, note) {
  const lead = content.match(LEAD_IN)[0];
  const body = content.slice(lead.length);
  // "4 oz can" names the size of one can, so the count goes in front of it,
  // written as the ingredient list writes it: "2 (4 oz) cans".
  const sized = scaleSizedContainer(body, factor);
  if (sized) {
    note?.(true, `(${content})`);
    return `${lead}${sized}`;
  }
  const scaled = scaleLeadingAmount(body, factor);
  if (!scaled) {
    note?.(false, `(${content})`);
    return content;
  }
  note?.(true, `(${content})`);
  const rest = agreeNoun(scaled.rest, scaled.high).replace(SECOND_RE, (m, joiner, qty, unit) => {
    const second = scaleLeadingAmount(qty, factor);
    return `${joiner}${second.text}${agreeNoun(unit, second.high)}`;
  });
  return `${lead}${scaled.text}${rest}`;
}

// A quantity with its unit outside any parenthesis: "Set aside 1¼ cups". The
// space before the unit is required, so a vessel size ("5-quart", "4-cup")
// never matches.
const BARE_RE = new RegExp(
  `(?<![\\w./°-])((?:${AMOUNT})(?:(?:\\s*[-–]\\s*|\\s+to\\s+)(?:${AMOUNT}))?)(\\s+(?:${UNITS}))\\b`,
  'g',
);
// A size or an increment rather than the recipe's total: it stays as written.
const FIXED_BEFORE = /\b(?:batches of|portions of|per|every)\s+(?:about\s+)?$/i;
const FIXED_AFTER = /^(?:\s+(?:at a time|each|steps?\b|of a muffin|muffin)|[^.;,()]{0,30}?\bper\b)/i;

// A vessel's capacity: "holds 5 quarts", or "at least 6 quarts" / "5 quarts or
// more" where the sentence is about a vessel and no food follows the unit.
const HOLDS_BEFORE = /\bholds?\s+(?:(?:about|at least)\s+)?$/i;
const VESSEL = /\b(?:pot|oven|dish|pan|skillet|saucepan|cooker|container|bowl|crock)\b[^.]*$/i;
const NO_FOOD_AFTER = /^(?:\s+or\s+(?:more|larger))?(?:\s*[.,;:)]|\s+capacity\b|$)/i;

function isCapacity(before, unit, after) {
  if (!/(?:quart|pint|cup)s?$/i.test(unit)) return false;
  if (HOLDS_BEFORE.test(before)) return true;
  const bounded = /\bat least\s+$/i.test(before) || /^\s+or\s+(?:more|larger)\b/i.test(after);
  return bounded && VESSEL.test(before) && NO_FOOD_AFTER.test(after);
}

function scaleBare(segment, factor, note) {
  return segment.replace(BARE_RE, (match, qty, unit, offset) => {
    const before = segment.slice(0, offset);
    const after = segment.slice(offset + match.length);
    if (FIXED_BEFORE.test(before) || FIXED_AFTER.test(after) || isCapacity(before, unit, after)) {
      note?.(false, match);
      return match;
    }
    const scaled = scaleLeadingAmount(qty, factor);
    if (!scaled) {
      note?.(false, match);
      return match;
    }
    note?.(true, match);
    return `${scaled.text}${agreeNoun(unit, scaled.high)}`;
  });
}

const PARENTHESES = /(\([^()]*\))/;

/**
 * A step's text with its amounts multiplied by `factor`. Temperatures, times,
 * sizes and pans are left alone.
 *
 * @param note optional (didScale, matchedText), called for every candidate
 *   amount; the test sweep uses it to list what was left as written.
 */
export function scaleStepAmounts(text, factor, note) {
  if (!text || factor === 1) return text;
  // Odd entries of the split are the parentheses.
  return text
    .split(PARENTHESES)
    .map((part, i) => {
      if (i % 2 === 0) return scaleBare(part, factor, note);
      const content = part.slice(1, -1);
      if (isStepAmount(content)) return `(${scaleAmountContent(content, factor, note)})`;
      if (isAmountParenthetical(content)) note?.(false, part);
      return part;
    })
    .join('');
}

/**
 * A step with "Amounts in steps" off: the amounts repeated from the ingredient
 * list are taken out, and an amount written into the sentence itself ("until
 * it reaches 3 cups") still scales, because that one cannot be taken out. The
 * same amounts scale here as outside the parentheses with the setting on.
 */
export function scaleBareStepAmounts(text, factor) {
  if (!text || factor === 1) return stripStepAmounts(text);
  return stripStepAmounts(
    text.split(PARENTHESES).map((part, i) => (i % 2 === 0 ? scaleBare(part, factor) : part)).join(''),
  );
}

// Whether the servings control changes anything in this recipe's steps, with
// "Amounts in steps" on or off.
export const stepsScale = (steps, amounts = true) =>
  (steps ?? []).some((s) => {
    const t = s.detail || s.step;
    if (!t) return false;
    return amounts ? scaleStepAmounts(t, 2) !== t : scaleBareStepAmounts(t, 2) !== stripStepAmounts(t);
  });

// The line that says what does not scale: under the method on the page and on
// the recipe card.
export const SCALED_STEPS_NOTE =
  'Amounts in the steps scale with the servings. Cook times, pan sizes and oven temperatures are for the original yield.';

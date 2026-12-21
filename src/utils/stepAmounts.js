// The quantities a step repeats from the ingredient list, like "(1 tsp)".
// With "Amounts in steps" on they scale with the servings control; with it off
// they are taken out. Display transforms only: recipes.json, the ingredients,
// the why notes and the JSON-LD never pass through here.
import { formatQuantity } from './fractions.js';
import { AMOUNT_PATTERN as AMOUNT, scaleLeadingAmount } from './scaleIngredient.js';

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

export function stripStepAmounts(text) {
  if (!text) return text;
  return text
    .replace(/\s*\(([^()]*)\)/g, (match, content) => (isAmountParenthetical(content) ? '' : match))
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

// Words that come before the number: "(about ½ cup)", "(from the 12 cups)".
const LEAD_IN = /^\s*(?:(?:about|scant|up to|start with|from(?: the)?)\s+)?/i;

// A number that is not a quantity of food: a temperature, a time, a size.
const NOT_A_QUANTITY = new RegExp(
  `^(?:${AMOUNT})(?:\\s*(?:-|–|to)\\s*(?:${AMOUNT}))?\\s*-?\\s*`
    + '(?:°|degrees?\\b|F\\b|%|inch|in\\b|x\\s*\\d|hrs?\\b|hours?\\b|mins?\\b|minutes?\\b'
    + '|secs?\\b|seconds?\\b|days?\\b|times\\b|if cold\\b|portions?\\b)',
  'i',
);

// Also left alone: a rate ("1 tsp per lb"), and oil measured by the pan's depth.
const FIXED_CONTENT = /^\S+\s+\S+\s+per\b|\benough for\b.*\binch/i;

// "4 oz can" names the size of one can, so the count goes in front of it.
const SIZED_CONTAINER = new RegExp(`^(?:${AMOUNT})\\s*oz\\s+(?:can|bag|jar|package|carton)\\b`, 'i');

const UNITS = 'cups?|Tbsp|tsp|quarts?|pints?|lbs?|oz|cloves?|jars?|cans?|cartons?|packages?';

// Nouns that follow a count and change with it. Tbsp, tsp, lb and oz do not.
const PLURALS = {
  cup: 'cups', quart: 'quarts', pint: 'pints', clove: 'cloves', jar: 'jars', can: 'cans',
  carton: 'cartons', package: 'packages', packet: 'packets', head: 'heads', stalk: 'stalks',
  rib: 'ribs', bag: 'bags', bunch: 'bunches', lemon: 'lemons', lime: 'limes', orange: 'oranges',
  onion: 'onions', tomato: 'tomatoes', leaf: 'leaves', piece: 'pieces', handful: 'handfuls',
  slice: 'slices', half: 'halves',
};
const SINGULARS = Object.fromEntries(Object.entries(PLURALS).map(([one, many]) => [many, one]));
const NOUN_RE = new RegExp(
  `^(\\s+(?:(?:small|medium|large|heaping)\\s+)?)(${[...Object.keys(SINGULARS), ...Object.keys(PLURALS)].join('|')})\\b`,
);

const agree = (rest, high) => rest.replace(NOUN_RE, (m, space, noun) => {
  const one = SINGULARS[noun] ?? noun;
  return `${space}${high > 1 ? PLURALS[one] : one}`;
});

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
  if (SIZED_CONTAINER.test(body)) {
    note?.(true, `(${content})`);
    return `${lead}${formatQuantity(factor)} × ${body}`;
  }
  const fixed = NOT_A_QUANTITY.test(body) || FIXED_CONTENT.test(body);
  const scaled = fixed ? null : scaleLeadingAmount(body, factor);
  if (!scaled) {
    note?.(false, `(${content})`);
    return content;
  }
  note?.(true, `(${content})`);
  const rest = agree(scaled.rest, scaled.high).replace(SECOND_RE, (m, joiner, qty, unit) => {
    const second = scaleLeadingAmount(qty, factor);
    return `${joiner}${second.text}${agree(unit, second.high)}`;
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

function scaleBare(segment, factor, note) {
  return segment.replace(BARE_RE, (match, qty, unit, offset) => {
    if (FIXED_BEFORE.test(segment.slice(0, offset)) || FIXED_AFTER.test(segment.slice(offset + match.length))) {
      note?.(false, match);
      return match;
    }
    const scaled = scaleLeadingAmount(qty, factor);
    if (!scaled) {
      note?.(false, match);
      return match;
    }
    note?.(true, match);
    return `${scaled.text}${agree(unit, scaled.high)}`;
  });
}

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
    .split(/(\([^()]*\))/)
    .map((part, i) => {
      if (i % 2 === 0) return scaleBare(part, factor, note);
      const content = part.slice(1, -1);
      return isAmountParenthetical(content) ? `(${scaleAmountContent(content, factor, note)})` : part;
    })
    .join('');
}

// Whether the servings control changes anything in this recipe's steps.
export const stepsScale = (steps) =>
  (steps ?? []).some((s) => {
    const t = s.detail || s.step;
    return Boolean(t) && scaleStepAmounts(t, 2) !== t;
  });

// The line that says what does not scale: under the method on the page and on
// the recipe card.
export const SCALED_STEPS_NOTE =
  'Amounts in the steps scale with the servings. Cook times, pan sizes and oven temperatures are for the original yield.';

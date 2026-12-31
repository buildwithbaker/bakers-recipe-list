// Shared helper — scales the leading quantity in an ingredient text string.
// Used by RecipeModal (display) and App.jsx (shopping list export).
import { parseIngredient } from './parseIngredient.js';
import { formatQuantity, parseQuantityStr } from './fractions.js';
import { agreeFood, agreeUnit } from './unitNouns.js';
import { ingredientLineProblem } from './ingredientLineRule.js';

const LEADING_QTY_RE = /^([\d½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘./\s]+)/;

// One amount: "2 ½", "1½", "1 1/2", "3/4", "½", "1.5", "2".
const FRAC = '[½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘]';
const AMOUNT = `(?:\\d+\\s?${FRAC}|\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?|${FRAC})`;
// A leading range, "3-4 lb" or "1 to 2 Tbsp": both ends and the author's separator.
const LEADING_RANGE_RE = new RegExp(`^(${AMOUNT})(\\s*[-–]\\s*|\\s+to\\s+)(${AMOUNT})(?=\\s|$)`);

const amountValue = (s) => parseQuantityStr(s.replace(new RegExp(`(\\d)\\s+(${FRAC})`), '$1$2'));

export const AMOUNT_PATTERN = AMOUNT;
const LEADING_AMOUNT_RE = new RegExp(`^(${AMOUNT})`);

// The leading amount or range of `text`, scaled: { text, high, rest }, or null
// when it does not start with one. `text` is the scaled quantity alone and
// `high` its upper value, so a caller can pluralize what follows. Shared with
// the step scaler (stepAmounts.js).
export function scaleLeadingAmount(text, scale) {
  const range = text.match(LEADING_RANGE_RE);
  if (range) {
    const lo = amountValue(range[1]);
    const hi = amountValue(range[3]);
    if (lo > 0 && hi > 0) {
      return {
        text: `${formatQuantity(lo * scale)}${range[2]}${formatQuantity(hi * scale)}`,
        high: hi * scale,
        rest: text.slice(range[0].length),
      };
    }
  }
  const one = text.match(LEADING_AMOUNT_RE);
  if (!one) return null;
  const value = amountValue(one[1]);
  if (!(value > 0)) return null;
  return { text: formatQuantity(value * scale), high: value * scale, rest: text.slice(one[0].length) };
}

// "4 oz can" is one can of that size, so the count goes in front of it and the
// size stays: "2 (4 oz) cans".
const SIZED_CONTAINER_RE = new RegExp(`^(${AMOUNT})\\s*oz\\s+((?:can|bag|jar|package|packet|carton)s?)\\b`, 'i');

// A line or a step amount that starts with a package size, scaled; null when
// `text` does not start with one. Shared with the step scaler (stepAmounts.js),
// so a step reads the way the ingredient list does.
export function scaleSizedContainer(text, scale) {
  const sized = text.match(SIZED_CONTAINER_RE);
  if (!sized) return null;
  const container = agreeUnit(` ${sized[2]}`, scale);
  return `${formatQuantity(scale)} (${sized[1]} oz)${container}${text.slice(sized[0].length)}`;
}

// The words after a scaled amount, in number with it: the unit ("2 cups") and,
// on a counted line, the food ("2 small yellow onions").
const agree = (rest, high) => agreeFood(agreeUnit(rest, high), high);

// parseIngredient names the food for the nutrition lookup, and returns nothing
// for a line whose name it cannot clean ("12 fresh or frozen curry leaves").
// Such a line still scales when it has one amount, at the front, followed by
// words. Only the number changes: the words stay exactly as written.
function scaleUnnamed(text, scale) {
  const lead = scaleLeadingAmount(text, scale);
  if (!lead || !/^\s+[a-z]/i.test(lead.rest) || ingredientLineProblem(text)) return text;
  return `${lead.text}${lead.rest}`;
}

export function scaleIngredientText(text, scale) {
  if (scale === 1) return text;

  const sized = scaleSizedContainer(text, scale);
  if (sized) return sized;

  if (LEADING_RANGE_RE.test(text)) {
    const range = scaleLeadingAmount(text, scale);
    if (range) return `${range.text}${agree(range.rest, range.high)}`;
  }

  const parsed = parseIngredient(text);
  if (!parsed) return scaleUnnamed(text, scale);
  const newQty = parsed.quantity * scale;
  const qStr = formatQuantity(newQty);
  const after = text.replace(LEADING_QTY_RE, '').trimStart();
  if (!after) return qStr;
  // "Olive oil (¼ cup)" has no amount in front, so nothing after it is counted.
  return `${qStr}${(LEADING_QTY_RE.test(text) ? agree : agreeUnit)(` ${after}`, newQty)}`;
}

/** The shopping list's lines for a recipe's ingredients: items only, headings left out. */
export const scaledItemTexts = (ingredients, scale) => ingredients
  .filter((ing) => ing.type === 'item')
  .map((ing) => scaleIngredientText(ing.text, scale));

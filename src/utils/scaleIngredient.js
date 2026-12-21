// Shared helper — scales the leading quantity in an ingredient text string.
// Used by RecipeModal (display) and App.jsx (shopping list export).
import { parseIngredient } from './parseIngredient.js';
import { formatQuantity, parseQuantityStr } from './fractions.js';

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

export function scaleIngredientText(text, scale) {
  if (scale === 1) return text;

  if (LEADING_RANGE_RE.test(text)) {
    const range = scaleLeadingAmount(text, scale);
    if (range) return `${range.text}${range.rest}`;
  }

  const parsed = parseIngredient(text);
  if (!parsed) return text;
  const newQty = parsed.quantity * scale;
  const qStr = formatQuantity(newQty);
  const after = text.replace(LEADING_QTY_RE, '').trimStart();
  return after ? `${qStr} ${after}` : qStr;
}

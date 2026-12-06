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

export function scaleIngredientText(text, scale) {
  if (scale === 1) return text;

  const range = text.match(LEADING_RANGE_RE);
  if (range) {
    const lo = amountValue(range[1]);
    const hi = amountValue(range[3]);
    if (lo > 0 && hi > 0) {
      const after = text.slice(range[0].length);
      return `${formatQuantity(lo * scale)}${range[2]}${formatQuantity(hi * scale)}${after}`;
    }
  }

  const parsed = parseIngredient(text);
  if (!parsed) return text;
  const newQty = parsed.quantity * scale;
  const qStr = formatQuantity(newQty);
  const after = text.replace(LEADING_QTY_RE, '').trimStart();
  return after ? `${qStr} ${after}` : qStr;
}

// The one-amount-per-line rule for ingredient lines (2026-12-05).
//
// The servings control (scaleIngredient.js) scales only the leading amount of a
// line, so an item line carries one amount, at the front. Any other number must
// describe ONE unit (package size, weight each, cut size, temperature, lean
// ratio, rate, time, pieces per item), because those stay true at any scale.
// The rule is documented on ingredients.items.text in recipe.schema.json and
// enforced at build time by scripts/validate-recipes.mjs.
const D = '0-9½¼¾⅓⅔⅛⅜⅝⅞';
const NUM = `[${D}][${D}./]*`; // 1  1½  13.5  1/2
const AMOUNT = `${NUM}(?:\\s+${NUM})?`; // 2 ½ (mixed number with a space)
const LEAD = new RegExp(`^${AMOUNT}(?:\\s*(?:-|to)\\s*${AMOUNT})?(?=[\\s\\-]|$)`);
const RANGE = `${NUM}(?:\\s*(?:-|to)\\s*${NUM})?`;
const CONTAINER = '(?:cans?|bags?|jars?|packages?|containers?|boxes|box|bottles?|cartons?)';

// Package size right after the count: "1 can (15 oz)", "1 bag (14 to 16 oz)", "1 (14.5 oz) can".
// Only here, so "1 cup (8 oz) sour cream" (a second amount) still fails.
const PACKAGE_AT_START = [
  new RegExp(`^(${AMOUNT}\\s+${CONTAINER}\\s*)\\(${RANGE}[\\s-]?oz\\)`),
  new RegExp(`^(${AMOUNT}\\s*)\\(${RANGE}[\\s-]?oz\\)(?=\\s*${CONTAINER})`),
];

// Other per-unit number patterns, removed anywhere after the lead.
const PER_UNIT = [
  // "(15 oz each)", "(about 6 oz each)", "(18-22 lb each)"
  new RegExp(`\\((?:about\\s+)?${RANGE}[\\s-]?(?:oz|lb)\\s+each\\)`, 'g'),
  // "from a 14 oz bag"
  new RegExp(`from an? ${NUM}[\\s-]?oz ${CONTAINER}`, 'g'),
  // cut and piece sizes: "1-inch", "½ inch", "¼ inch thick", "4½ by 9 inches"
  new RegExp(`${NUM}\\s+by\\s+${NUM}\\s+inch(?:es)?`, 'g'),
  new RegExp(`${NUM}[\\s-]inch(?:es)?`, 'g'),
  // temperature
  new RegExp(`${NUM}\\s*°F`, 'g'),
  // lean ratio and fat percent: "80/20", "85/15", "2%"
  /\b\d{2}\/\d{2}\b/g,
  /\d+(?:\.\d+)?%/g,
  // a rate: "½ tsp per lb"
  new RegExp(`${NUM}\\s+(?:tsp|Tbsp|cups?)\\s+per\\s+(?:lb|pound)`, 'g'),
  // a time: "cooled 5 minutes"
  new RegExp(`${NUM}\\s+(?:minutes?|min|hours?|hr)\\b`, 'g'),
  // pieces per item: "cut into 3 pieces", "cut into 2-3 large pieces", "into 3 or 4 pieces"
  new RegExp(`into ${NUM}(?:\\s*(?:-|to|or)\\s*${NUM})?(?:\\s+large)?\\s+pieces`, 'g'),
];

/** Returns null when the line is fine, or a short reason string when it is not. */
export function ingredientLineProblem(text) {
  let t = text;
  for (const re of PACKAGE_AT_START) t = t.replace(re, '$1');
  const lead = t.match(LEAD);
  let rest = lead ? t.slice(lead[0].length) : t;
  for (const re of PER_UNIT) rest = rest.replace(re, ' ');
  if (!new RegExp(`[${D}]`).test(rest)) return null;
  return lead
    ? 'has a second amount after the leading one; the servings control will not scale it'
    : 'has an amount that is not at the start of the line; the servings control will not scale it';
}

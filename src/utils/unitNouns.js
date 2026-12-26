// The words that change with a scaled amount: "1 cup" -> "2 cups". The one
// table for the ingredient list (scaleIngredient.js) and the step text
// (stepAmounts.js). Tbsp, tsp, lb and oz do not change.

// Units and containers: what an amount is measured in.
const UNIT_NOUNS = {
  cup: 'cups', quart: 'quarts', pint: 'pints', clove: 'cloves', jar: 'jars', can: 'cans',
  carton: 'cartons', package: 'packages', packet: 'packets', container: 'containers',
  head: 'heads', stalk: 'stalks', rib: 'ribs', bag: 'bags', bunch: 'bunches', piece: 'pieces',
  handful: 'handfuls', slice: 'slices', sprig: 'sprigs',
};

// Foods counted on their own. Only safe inside a step's amount parenthesis: in
// an ingredient line "1 orange bell pepper" must not become "oranges".
const FOOD_NOUNS = {
  leaf: 'leaves', half: 'halves', lemon: 'lemons', lime: 'limes', orange: 'oranges',
  onion: 'onions', tomato: 'tomatoes',
};

function agreement(plurals) {
  const singulars = Object.fromEntries(Object.entries(plurals).map(([one, many]) => [many, one]));
  // The noun sits right after the number, past a describing word or a package
  // size: "2 large heads", "1 thin slice", "2 (14.5 oz) cans".
  const re = new RegExp(
    `^(\\s+(?:\\([^()]*\\)\\s+)?(?:(?:small|medium|large|heaping|scant|thin|thick)\\s+)?)(${[...Object.keys(singulars), ...Object.keys(plurals)].join('|')})\\b`,
  );
  // `high` is the amount (or the top of a range) just written before `rest`.
  return (rest, high) => rest.replace(re, (m, space, noun) => {
    const one = singulars[noun] ?? noun;
    // formatQuantity writes anything under 1.04 as "1".
    return `${space}${high >= 1.04 ? plurals[one] : one}`;
  });
}

export const agreeUnit = agreement(UNIT_NOUNS);
export const agreeNoun = agreement({ ...UNIT_NOUNS, ...FOOD_NOUNS });

// ---------------------------------------------------------------------------
// Counted foods in the ingredient list: "1 small yellow onion" at double is
// "2 small yellow onions", and "2 large eggs" at half is "1 large egg".
// ---------------------------------------------------------------------------

// A line is counted when no measure sits between the number and the food.
// "1 stick butter" and "4 thin slices fresh ginger" are measured, so their
// food word stays as written. As the last word a measure is the thing being
// counted: "1 cinnamon stick", "1 bay leaf", "3 garlic cloves".
const MEASURE_WORDS = new Set([
  ...Object.entries(UNIT_NOUNS).flat(),
  ...('leaf leaves sprig sprigs stick sticks sheet sheets strip strips block blocks bottle bottles link links'
    + ' scoop scoops box boxes tub tubs tube tubes tin tins envelope envelopes pouch pouches sleeve sleeves'
    + ' rack racks slab slabs knob knobs thumb thumbs loaf loaves ear ears bulb bulbs crown crowns dozen pair pairs'
    + ' pinch pinches dash dashes splash splashes drop drops recipe recipes batch batches inch inches'
    + ' tablespoon tablespoons teaspoon teaspoons ounce ounces pound pounds gram grams liter liters gallon gallons').split(' '),
]);
// Written the same at any amount.
const UNCHANGING = new Set('tbsp tbl tb tsp oz lb lbs g kg ml l c t qt qts pt gal pkg dozen'.split(' '));

// Words that describe the food and are never the food itself.
const DESCRIBERS = new Set(('small medium large big heaping scant thin thick fine whole fresh ripe raw hot'
  + ' cold frozen dried cut beaten torn broken split boneless skinless').split(' '));
const COLOURS = new Set('red green yellow white black orange purple brown golden'.split(' '));
const isParticiple = (w) => /[^e]ed$|ly$|less$/.test(w) || DESCRIBERS.has(w);
const describes = (w) => isParticiple(w) || COLOURS.has(w) || w.includes('-');

// Where the food's own name ends: "3 chipotles in adobo", "chiles de arbol".
const PREPOSITIONS = new Set('in de with of from for on plus to per at as like without about into each'.split(' '));
const JOINERS = new Set(['or', 'and', '&', '+']);

// Never counted, even when a line has no measure this table knows.
const MASS_NOUNS = new Set(('garlic ginger butter salmon fish shrimp rice corn celery cabbage broccoli cauliflower'
  + ' lettuce spinach kale thyme rosemary parsley cilantro basil mint dill sage salt sugar flour water milk cream'
  + ' cheese bread beef pork bacon ham oil vinegar juice zest sauce broth stock paste powder mix seasoning yeast'
  + ' honey syrup mustard mayonnaise mayo ketchup yogurt tofu pasta spaghetti macaroni couscous quinoa asparagus'
  + ' okra squash zucchini fruit meat dough').split(' '));

// The plurals the catalog uses that are not "add s".
const IRREGULAR = { leaf: 'leaves', half: 'halves', tomato: 'tomatoes', potato: 'potatoes', chili: 'chilies' };
const IRREGULAR_ONE = Object.fromEntries(Object.entries(IRREGULAR).map(([one, many]) => [many, one]));
const IE_NOUNS = /^(?:cookie|brownie|veggie|smoothie|pie)s$/;

const looksPlural = (w) => w in IRREGULAR_ONE || (/s$/.test(w) && !/(?:ss|us|is)$/.test(w));

function pluralOf(w) {
  if (w in IRREGULAR) return IRREGULAR[w];
  if (looksPlural(w)) return w;
  if (/(?:s|sh|ch|x|z)$/.test(w)) return `${w}es`;
  if (/[^aeiou]y$/.test(w)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
}

function singularOf(w) {
  if (w in IRREGULAR_ONE) return IRREGULAR_ONE[w];
  if (!looksPlural(w)) return w;
  if (/ies$/.test(w) && w.length > 4 && !IE_NOUNS.test(w)) return `${w.slice(0, -3)}y`;
  if (/(?:ss|sh|ch|x|z|[^aeiou]o)es$/.test(w)) return w.slice(0, -2);
  return w.slice(0, -1);
}

/**
 * The food noun of a counted ingredient line, made to agree with the amount
 * just written before `rest`. A line with a measure, a line that reads as
 * anything but "number, describers, food", and a food that is not counted all
 * come back unchanged.
 */
export function agreeFood(rest, high) {
  // Past a package size, up to the comma or parenthesis that ends the name.
  const m = rest.match(/^(\s+(?:\([^()]*\)\s+)?)([^,;:()]+)/);
  if (!m) return rest;
  const words = [...m[2].matchAll(/\S+/g)];
  const lower = words.map((w) => w[0].toLowerCase());
  let end = lower.findIndex((w) => PREPOSITIONS.has(w) || JOINERS.has(w));
  if (end === -1) end = words.length;
  else if (JOINERS.has(lower[end])) return rest;
  if (end === 0) return rest;
  const head = words[end - 1][0];
  const before = lower.slice(0, end - 1);
  if (before.some((w) => MEASURE_WORDS.has(w) || UNCHANGING.has(w.replace(/\.$/, '')))) return rest;
  // "1 red onion sliced thin": the name ended before the comma did.
  if (before.some((w, i) => i > 0 && isParticiple(w) && !describes(before[i - 1]))) return rest;
  // Lower case letters only: not a proper name, a hyphenated word or a number.
  if (!/^[a-z\u00e0-\u00ff]+$/.test(head)) return rest;
  if (UNCHANGING.has(head) || MASS_NOUNS.has(head) || isParticiple(head)) return rest;
  const agreed = high >= 1.04 ? pluralOf(head) : singularOf(head);
  const at = m[1].length + words[end - 1].index;
  return `${rest.slice(0, at)}${agreed}${rest.slice(at + head.length)}`;
}

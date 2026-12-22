// The words that change with a scaled amount: "1 cup" -> "2 cups". The one
// table for the ingredient list (scaleIngredient.js) and the step text
// (stepAmounts.js). Tbsp, tsp, lb and oz do not change.

// Units and containers: what an amount is measured in.
const UNIT_NOUNS = {
  cup: 'cups', quart: 'quarts', pint: 'pints', clove: 'cloves', jar: 'jars', can: 'cans',
  carton: 'cartons', package: 'packages', packet: 'packets', container: 'containers',
  head: 'heads', stalk: 'stalks', rib: 'ribs', bag: 'bags', bunch: 'bunches', piece: 'pieces',
  handful: 'handfuls', slice: 'slices',
};

// Foods counted on their own. Only safe inside a step's amount parenthesis: in
// an ingredient line "1 orange bell pepper" must not become "oranges".
const FOOD_NOUNS = {
  leaf: 'leaves', half: 'halves', lemon: 'lemons', lime: 'limes', orange: 'oranges',
  onion: 'onions', tomato: 'tomatoes',
};

function agreement(plurals) {
  const singulars = Object.fromEntries(Object.entries(plurals).map(([one, many]) => [many, one]));
  // The noun sits right after the number, past a size word or a package size:
  // "2 large heads", "2 (14.5 oz) cans".
  const re = new RegExp(
    `^(\\s+(?:\\([^()]*\\)\\s+)?(?:(?:small|medium|large|heaping)\\s+)?)(${[...Object.keys(singulars), ...Object.keys(plurals)].join('|')})\\b`,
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

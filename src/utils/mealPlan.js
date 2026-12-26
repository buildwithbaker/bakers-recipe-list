// "What to start first": a meal's game plan, worked out from the times its
// recipes already carry (prepTime, cookTime, waitTime + waitLabel) and counted
// back from "ready to eat". Nothing here is written per meal; a meal that
// needs a sentence of its own has an optional `note` in mealSets.json.
//
// No JSON and no Vite imports: scripts/prerender.mjs runs this in plain Node,
// so the page and its no-JavaScript copy say the same thing.
//
// The rules, in order:
//   1. A wait of 8 hours or more (or a recipe that takes 12 hours in all) goes
//      on the day before, or two days before for a 48 hour brine.
//   2. Everything else is counted back so it is ready when you eat.
//   3. One cook has two hands: hands-on time (prepTime) is lined up one recipe
//      at a time, latest first, so a recipe may be got ready earlier than it
//      needs to be, never later.
//   4. Two recipes in the oven at once are named, with the temperatures their
//      steps state. The plan never says that they fit.
import { formatMinutes, isoToMinutes } from './isoDuration.js';

const DAY = 24 * 60;
const LONG_WAIT = 8 * 60;
const LONG_TOTAL = 12 * 60;

const HEAT_RE = /\b(?:roast|bake|grill|broil|fry|sear|simmer|boil|steam|saut[eé]|caramelize|melt|cook)\b/i;
const WAIT_RE = /\b(?:refrigerate|marinate|chill|let rise|proof|ice bath|cool|overnight)\b/i;

const stepText = (s) => `${s?.step ?? ''}. ${s?.detail ?? ''}`;
const stepsOf = (recipe) => (recipe.instructions ?? []).map(stepText);
const sentences = (text) => String(text).split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);

// "A", "A and B", "A, B and C"
export function joinNames(names) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * Where a recipe's wait sits.
 *   'before'  between getting it ready and cooking it (a marinade, a rise)
 *   'other'   anywhere else (chilling a finished dip, stock left overnight)
 * The label says it outright when it can ("marinate 1-6 hr first"); otherwise
 * the steps do: nothing is cooked up to the first wait, and something is after it.
 */
export function waitPlace(recipe) {
  if (/\bfirst\b|^(?:marinate|dry[ -]brine|brine)\b/i.test(recipe.waitLabel ?? '')) return 'before';
  const steps = stepsOf(recipe);
  const at = steps.findIndex((t) => WAIT_RE.test(t));
  if (at < 0) return 'other';
  const heated = steps.slice(0, at + 1).some((t) => HEAT_RE.test(t));
  const cookedLater = steps.slice(at + 1).some((t) => HEAT_RE.test(t));
  return !heated && cookedLater ? 'before' : 'other';
}

// The first step that comes after the recipe's wait, counted from 1; 0 when
// the wait is the last thing in the recipe.
function stepAfterWait(recipe) {
  const steps = stepsOf(recipe);
  const at = steps.findIndex((t) => /\bovernight\b/i.test(t));
  const from = at >= 0 ? at : steps.findIndex((t) => WAIT_RE.test(t));
  return from >= 0 && from < steps.length - 1 ? from + 2 : 0;
}

// A step can state a wait the recipe's times leave out: a cucumber that drains
// 15 minutes in a recipe timed at 10. Counted only when it is longer than the
// whole recipe claims to take, so a wait already inside those times is not
// counted twice.
function unlistedWait(recipe, prep, cook) {
  let most = 0;
  for (const text of stepsOf(recipe)) {
    for (const m of text.matchAll(/\b(?:drain|soak)\b[^.]*?(\d+)\s*(?:minutes|min)\b/gi)) {
      most = Math.max(most, Number(m[1]));
    }
  }
  return most > prep + cook ? most : 0;
}

/** The oven temperatures a recipe's steps state, in order: [350], [425], []. */
export function ovenTemps(recipe) {
  const out = [];
  for (const text of stepsOf(recipe)) {
    for (const s of sentences(text)) {
      if (!/\b(?:oven|bake|roast)\b/i.test(s)) continue;
      for (const m of s.matchAll(/(\d{3})\s*°F/g)) {
        const t = Number(m[1]);
        // Under 250°F it is a meat temperature, not an oven setting.
        if (t >= 250 && !out.includes(t)) out.push(t);
      }
    }
  }
  return out;
}

/**
 * The recipe's own words on making it ahead, for one tagged #make-ahead: the
 * sentence that says how long it keeps, else the step or note that says what
 * can be done early. Null when the recipe never says.
 * @returns {{ quote: string, finished: boolean } | null}  finished: the whole
 *   dish keeps, so its line in the plan can be skipped
 */
export function makeAhead(recipe) {
  if (!(recipe.tags ?? []).includes('#make-ahead')) return null;
  const steps = (recipe.instructions ?? []).flatMap((s) => sentences(s?.detail ?? ''));
  const notes = (recipe.notes ?? []).flatMap(sentences);
  const keeps = [...notes, ...steps].find((s) => /^Keeps\b.*\b(?:days?|weeks?)\b/.test(s));
  if (keeps) return { quote: keeps, finished: true };
  const early = [...steps, ...notes].find((s) => /\bahead\b|\bnext day\b|\bup to \d+ days?\b/i.test(s));
  return early ? { quote: early, finished: false } : null;
}

const daysBefore = (n) => (n === 1 ? 'The day before' : `At least ${n} days before`);
// Clock times are rounded away from the meal, to 5 minutes: early is safe.
const roundUp = (mins) => Math.ceil(mins / 5) * 5;
const before = (mins) => `${formatMinutes(roundUp(mins))} before`;

// Reads one recipe's times into what the plan needs.
function readRecipe(recipe) {
  const prep = isoToMinutes(recipe.prepTime) ?? 0;
  const cook = isoToMinutes(recipe.cookTime) ?? 0;
  const listed = isoToMinutes(recipe.waitTime) ?? 0;
  const wait = listed || unlistedWait(recipe, prep, cook);
  const early = wait >= LONG_WAIT || prep + cook + wait >= LONG_TOTAL;
  return {
    recipe,
    name: recipe.name,
    prep,
    cook,
    wait,
    waitText: recipe.waitLabel?.replace(/\s+first$/i, '') || (wait ? `its steps say ${formatMinutes(wait)}` : ''),
    place: listed ? waitPlace(recipe) : 'other',
    early,
    days: early ? Math.max(1, Math.ceil(wait / DAY)) : 0,
    // Cooked, by its own steps, with no cooking time given.
    untimed: cook === 0 && stepsOf(recipe).some((t) => /\b(?:roast|bake|grill|broil|fry)\b/i.test(t)),
    ahead: makeAhead(recipe),
  };
}

const handsOn = (r) => `${formatMinutes(r.prep)} hands-on`;
const skipLine = (r) => {
  if (!r.ahead) return '';
  return r.ahead.finished ? ' Skip this if you made it ahead.' : ' Less to do if you started it ahead.';
};

// The whole recipe in one go: "15 min hands-on, then 1 hr 15 min cooking."
function wholeLine(r) {
  if (r.wait) {
    const work = r.cook ? `${handsOn(r)} and ${formatMinutes(r.cook)} cooking` : handsOn(r);
    return `Start ${r.name}: ${work}, plus a wait (${r.waitText}).`;
  }
  return r.cook
    ? `Start ${r.name}: ${handsOn(r)}, then ${formatMinutes(r.cook)} cooking.`
    : `Make ${r.name}: ${handsOn(r)}, no cooking.`;
}
const readyLine = (r) => (r.wait
  ? `Get ${r.name} ready: ${handsOn(r)}, then it waits (${r.waitText}).`
  : `Get ${r.name} ready: ${handsOn(r)}.`);
const cookLine = (r) => `Start cooking ${r.name}: ${formatMinutes(r.cook)}.`;

// The days before: long waits only.
function earlyLines(rows) {
  return rows
    .filter((r) => r.early)
    .sort((a, b) => b.days - a.days)
    .map((r) => ({ when: daysBefore(r.days), text: r.place === 'before' ? readyLine(r) : wholeLine(r) }));
}

// The day itself, earliest first. `at` is minutes before you eat; null for
// something the recipe gives no time for.
function dayLines(rows) {
  const untimed = [];
  const last = [];
  const timed = [];
  // Hands-on blocks still to place: `due` is how long before the meal the
  // hands-on work has to be done by.
  const blocks = [];
  for (const r of rows) {
    if (r.untimed) {
      untimed.push({
        at: null,
        when: 'No time given',
        text: `Cook ${r.name}. Its recipe gives no cooking time, so this plan cannot say when to start it. Work that out first.`,
      });
      continue;
    }
    if (r.early && r.place === 'before') {
      if (r.cook) timed.push({ at: r.cook, order: 0, text: cookLine(r) });
      continue;
    }
    if (r.early) {
      const from = stepAfterWait(r.recipe);
      const to = (r.recipe.instructions ?? []).length;
      if (from) {
        last.push({
          at: null,
          when: 'Last steps',
          text: `Finish ${r.name}: ${from === to ? `step ${from} comes` : `steps ${from} to ${to} come`} after its wait, so leave time for ${from === to ? 'it' : 'them'}.`,
        });
      }
      continue;
    }
    blocks.push({ r, due: r.cook + r.wait });
  }
  // Latest first: each block ends when it has to, or when the block after it
  // starts, whichever is earlier.
  let free = 0;
  blocks.sort((a, b) => a.due - b.due);
  for (const { r, due } of blocks) {
    const end = Math.max(due, free);
    const start = end + r.prep;
    free = start;
    const gap = end - due;
    const split = r.cook > 0 && (r.wait ? r.place === 'before' : gap > 5);
    if (split) {
      timed.push({ at: start, order: 1, text: `${readyLine(r)}${skipLine(r)}` });
      timed.push({ at: r.cook, order: 0, text: cookLine(r) });
    } else {
      timed.push({ at: start, order: 1, text: `${wholeLine(r)}${skipLine(r)}` });
    }
  }
  timed.sort((a, b) => b.at - a.at || a.order - b.order);
  return [...untimed, ...timed.map(({ at, text }) => ({ at, when: before(at), text })), ...last];
}

// What the oven is asked to do at once, on the day.
function ovenLines(rows) {
  const uses = rows
    .filter((r) => r.cook > 0 && !(r.early && r.place !== 'before'))
    .map((r) => {
      const temps = ovenTemps(r.recipe);
      // Minutes before the meal that the cooking starts and ends.
      const end = r.wait && r.place !== 'before' ? r.wait : 0;
      return { r, temps, start: r.cook + end, end };
    })
    .filter((u) => u.temps.length);
  const together = (a, b) => a.start > b.end && b.start > a.end;
  const lines = [];
  const first = [...uses].sort((a, b) => b.start - a.start)[0];
  if (first) {
    lines.push(`Heat the oven to ${first.temps[0]}°F before ${first.r.name} goes in, ${formatMinutes(roundUp(first.start))} before you eat.`);
  }
  for (const r of rows) {
    if (r.untimed && !ovenTemps(r.recipe).length && stepsOf(r.recipe).some((t) => /\b(?:roast|bake|oven)\b/i.test(t))) {
      lines.push(`${r.name} needs the oven too, and its recipe gives no temperature.`);
    }
  }
  uses.forEach((a, i) => {
    for (const b of uses.slice(i + 1)) {
      if (!together(a, b) || a.temps.some((t) => b.temps.includes(t))) continue;
      lines.push(
        `${a.r.name} needs the oven at ${a.temps.join('°F and ')}°F and ${b.r.name} needs it at ${b.temps.join('°F and ')}°F at the same time. One oven cannot do both at once.`,
      );
    }
  });
  const byTemp = new Map();
  for (const u of uses) for (const t of u.temps) byTemp.set(t, [...(byTemp.get(t) ?? []), u]);
  for (const [t, group] of byTemp) {
    const shared = group.filter((u) => group.some((v) => v !== u && together(u, v)));
    if (shared.length > 1) {
      const all = shared.length === 2 ? 'both' : 'all';
      lines.push(`${joinNames(shared.map((u) => u.r.name))} ${all} need the oven at ${t}°F around the same time. Check that the pans fit before you start.`);
    }
  }
  return lines;
}

/**
 * @param {object[]} recipes  the meal's recipes, in set order
 * @returns {{
 *   early: {when: string, text: string}[],         days before, long waits
 *   ahead: {name: string, quote: string}[],        optional, in the recipe's words
 *   day:   {at: number|null, when: string, text: string}[],
 *   oven:  string[],
 * }}
 */
export function mealPlan(recipes) {
  const rows = recipes.map(readRecipe);
  return {
    early: earlyLines(rows),
    ahead: rows.filter((r) => r.ahead).map((r) => ({ name: r.name, quote: r.ahead.quote })),
    day: dayLines(rows),
    oven: ovenLines(rows),
  };
}

// The words around the plan, shared by MealPage and prerender.mjs.
export const PLAN_HEADING = 'What to start first';
export const PLAN_EARLY = 'Before the day';
export const PLAN_AHEAD = 'Do ahead if you like';
export const PLAN_DAY = 'On the day, counting back from when you eat';
export const PLAN_READY = 'Ready to eat.';
export const PLAN_OVEN = 'Oven';
export const PLAN_FOOTNOTE =
  "Worked out from each recipe's own prep, cook and wait times. Hands-on work is lined up one recipe at a time, but cooking can need you too. A bigger amount takes longer. Burners are not checked.";

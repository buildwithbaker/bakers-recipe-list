// The downloadable recipe card: a 5x7 inch PDF in the site's look (design A,
// "Site Match", Adam 2026-10-06). Cream page, double amber border, Young
// Serif navy title, small amber meta line, ingredients in two columns with
// amber dots, a numbered method, why notes in muted italic, notes, technique
// diagrams (PNG companions of the page's SVGs), and the site name at the foot
// of every page.
//
// Real vector text in embedded, subset fonts. Never smaller than 9pt: a
// recipe that does not fit continues on another page with the same frame.
//
// pdf-lib is passed in, not imported, so this module costs nothing until the
// lazy chunk (recipeCard.js) hands it over, and tests can run it in Node.
import { yieldLabel } from './authoredYield.js';
import { scaleIngredientText } from './scaleIngredient.js';
import { SCALED_STEPS_NOTE, scaleBareStepAmounts, scaleStepAmounts, stripStepAmounts } from './stepAmounts.js';
import { gatherWhyNotes, stepNumbers } from './whyNotes.js';

export const PAGE = { width: 5 * 72, height: 7 * 72 };
export const MIN_SIZE = 9;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const COLOURS = {
  page: hex('#fffbf5'),
  amber: hex('#b7791f'),
  navy: hex('#1f3a5f'),
  ink: hex('#2a221c'),
  muted: hex('#5f5349'),
  rule: hex('#e6d8c3'),
};

const MARGIN_X = 30;        // text inset from the page edge
const TOP = 36;             // first baseline region below the top edge
const FOOTER_Y = 20;        // footer baseline above the bottom edge
const BOTTOM = 40;          // lowest a content line may sit
const CONTENT_W = PAGE.width - MARGIN_X * 2;

const SIZE = { title: 18, heading: 12, body: MIN_SIZE, numeral: 11, meta: MIN_SIZE, footer: MIN_SIZE };
const LEAD = 1.38;          // body line height, as a multiple of the size
const MIN_DIAGRAM_SCALE = 0.6; // a diagram is never drawn narrower than this share of the content width

const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

// "PT1H30M" -> "1 HR 30 MIN"
function duration(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(iso ?? '');
  if (!m) return null;
  return [m[1] && `${m[1]} HR`, m[2] && `${m[2]} MIN`].filter(Boolean).join(' ') || null;
}

export function metaLine(recipe, servings, factor = 1) {
  const parts = [];
  // A scaled card says the yield it was scaled to, not the authored one.
  if (factor !== 1 && servings?.servings) {
    parts.push(yieldLabel({ count: Math.round(servings.servings * factor), unit: servings.unit ?? 'serving', about: servings.about }));
  } else if (factor !== 1) parts.push(`${recipe.recipeYield ?? 'Recipe'} ×${factor}`);
  else if (recipe.recipeYield) parts.push(recipe.recipeYield);
  else if (servings?.servings) parts.push(`Serves about ${Math.round(servings.servings)}`);
  // A batch recipe's line ends with its yield and pan: "8 servings (one 9x13)".
  const yielded = recipe.batch ? parts.pop() : undefined;
  const prep = duration(recipe.prepTime);
  const cook = duration(recipe.cookTime);
  if (prep) parts.push(`Prep ${prep}`);
  if (cook) parts.push(`Cook ${cook}`);
  if (recipe.batch) {
    // Some authored yields already name the pan.
    const named = yielded?.toLowerCase().includes(recipe.batch.toLowerCase());
    parts.push(named ? yielded : [yielded, `(${recipe.batch})`].filter(Boolean).join(' '));
  }
  return parts.join(' · ').toUpperCase();
}

// Break runs of differently styled text into lines no wider than `width`.
// A run is { text, font, colour }; a line is a list of positioned pieces.
export function wrapRuns(runs, width, size, measure) {
  const words = [];
  for (const run of runs) {
    for (const w of clean(run.text).split(' ').filter(Boolean)) words.push({ ...run, text: w });
  }
  const lines = [];
  let line = [];
  let x = 0;
  for (const w of words) {
    const ww = measure(w.font, w.text, size);
    const space = line.length ? measure(w.font, ' ', size) : 0;
    if (line.length && x + space + ww > width) {
      lines.push(line);
      line = [];
      x = 0;
    }
    const prev = line[line.length - 1];
    if (prev && prev.font === w.font && prev.colour === w.colour) {
      // Same style as the word before: one piece, so the font's own spacing holds.
      prev.text += ` ${w.text}`;
      x += space + ww;
    } else {
      const at = line.length ? x + space : 0;
      line.push({ text: w.text, font: w.font, colour: w.colour, x: at });
      x = at + ww;
    }
  }
  if (line.length) lines.push(line);
  return lines;
}

/**
 * Lay the card out as drawing operations, page by page.
 *
 * @param recipe    the display row
 * @param settings  { why, amounts } — the reader's Display settings
 * @param measure   (fontKey, text, size) -> width in points
 * @param servings  estimateServings() result, used when no yield is authored
 * @param diagrams  [{ caption?, width, height }] — the technique diagrams in
 *   recipe order, with their pixel size (only the aspect ratio is used)
 * @param factor    the page's servings multiplier; 1 is the recipe as written
 * @returns { pages: Array<Array<op>> } where an op is
 *   { kind: 'text', text, font, size, colour, x, y } |
 *   { kind: 'dot', x, y, r, colour } | { kind: 'line', x1, y1, x2, y2, width, colour } |
 *   { kind: 'image', index, x, y, width, height } (index into `diagrams`, y = bottom edge)
 */
export function layoutCard({ recipe, settings, measure, servings = null, diagrams = [], factor: pageFactor = 1 }) {
  // A batch recipe's card is always one batch, whatever the page is set to.
  const factor = recipe.batch ? 1 : pageFactor;
  const pages = [];
  let ops;
  let y;
  const newPage = () => {
    ops = [];
    pages.push(ops);
    y = PAGE.height - TOP;
  };
  const room = (h) => y - h >= BOTTOM;
  const ensure = (h) => { if (!room(h)) newPage(); };
  const text = (t, font, size, colour, x, yy = y) => ops.push({ kind: 'text', text: t, font, size, colour, x, y: yy });

  const stepText = (t) => (settings.amounts ? clean(t) : clean(stripStepAmounts(t)));
  const bodyText = (t) => clean(settings.amounts ? scaleStepAmounts(t, factor) : scaleBareStepAmounts(t, factor));
  const lineH = SIZE.body * LEAD;

  newPage();

  // Title
  const titleFont = 'title';
  for (const l of wrapRuns([{ text: recipe.name, font: titleFont, colour: 'navy' }], CONTENT_W, SIZE.title, measure)) {
    y -= SIZE.title;
    for (const p of l) text(p.text, p.font, SIZE.title, p.colour, MARGIN_X + p.x);
    y -= SIZE.title * 0.18;
  }

  // Meta line, then a rule
  const meta = metaLine(recipe, servings, factor);
  if (meta) {
    y -= 6;
    for (const l of wrapRuns([{ text: meta, font: 'sans', colour: 'amber' }], CONTENT_W, SIZE.meta, measure)) {
      y -= SIZE.meta;
      for (const p of l) text(p.text, p.font, SIZE.meta, p.colour, MARGIN_X + p.x);
      y -= 3;
    }
  }
  y -= 8;
  ops.push({ kind: 'line', x1: MARGIN_X, y1: y, x2: PAGE.width - MARGIN_X, y2: y, width: 0.75, colour: 'rule' });
  y -= 6;

  // A paragraph that fits on a fresh page starts on one rather than splitting.
  const keepTogether = (lineCount) => {
    const h = lineCount * lineH + 3;
    if (!room(h) && h <= PAGE.height - TOP - BOTTOM) newPage();
  };

  const headingH = SIZE.heading + 10;
  const freshH = PAGE.height - TOP - BOTTOM;
  // `below` is the height that must share the heading's page.
  const heading = (label, below = 3 * lineH) => {
    ensure(headingH + below); // never a heading alone at the foot of a page
    y -= SIZE.heading + 6;
    text(label, 'serif', SIZE.heading, 'navy', MARGIN_X);
    y -= 4;
  };

  // The heading of a section of paragraphs, kept with its first block: the
  // whole of it when that fits a fresh page under the heading, else its first
  // line. Returns whether that block may still move as one (keepTogether); a
  // block too tall to sit under the heading splits instead of leaving it behind.
  // `lead` is the height of any sub-heading above the block.
  const sectionHeading = (label, lineCount, lead = 0) => {
    const whole = lead + lineCount * lineH + 3;
    const fits = headingH + whole <= freshH;
    heading(label, fits ? whole + 0.01 : lead + lineH + 3);
    return fits;
  };

  // Ingredients: two columns, read down the left then down the right. Laid
  // out row by row (left item i beside right item i) so a page break never
  // splits a column out of order.
  const ingredients = (recipe.ingredients ?? []).filter((i) => clean(i.text));
  if (ingredients.length) {
    heading('Ingredients');
    const gap = 14;
    const colW = (CONTENT_W - gap) / 2;
    const indent = 8;
    const cell = (ing) => {
      if (ing.type !== 'item') {
        return { sub: true, lines: wrapRuns([{ text: clean(ing.text).replace(/:$/, '').toUpperCase(), font: 'sansBold', colour: 'amber' }], colW, SIZE.body, measure) };
      }
      return { sub: false, lines: wrapRuns([{ text: scaleIngredientText(ing.text, factor), font: 'sans', colour: 'ink' }], colW - indent, SIZE.body, measure) };
    };
    const cells = ingredients.map(cell);
    const cellH = (c) => c.lines.length * lineH + 2;
    // Split by rendered height, not entry count, and never leave a heading
    // as the last cell of the left column: it moves to the top of the right.
    let split = Math.ceil(cells.length / 2);
    let best = Infinity;
    for (let k = 1; k <= cells.length; k += 1) {
      if (cells[k - 1].sub) continue;
      const lh = cells.slice(0, k).reduce((h, c) => h + cellH(c), 0);
      const rh = cells.slice(k).reduce((h, c) => h + cellH(c), 0);
      if (Math.max(lh, rh) < best - 0.001) { best = Math.max(lh, rh); split = k; }
    }
    const left = cells.slice(0, split);
    const right = cells.slice(split);
    const drawCell = (c, x0, top) => {
      c.lines.forEach((l, li) => {
        const yy = top - SIZE.body - li * lineH;
        if (li === 0 && !c.sub) ops.push({ kind: 'dot', x: x0 + 2, y: yy + SIZE.body * 0.32, r: 1.5, colour: 'amber' });
        for (const p of l) text(p.text, p.font, SIZE.body, p.colour, x0 + (c.sub ? 0 : indent) + p.x, yy);
      });
    };
    const colHeight = (col) => col.reduce((h, c) => h + cellH(c), 0);
    const blockH = Math.max(colHeight(left), colHeight(right));
    if (room(blockH)) {
      // The whole block fits: each column flows on its own, like the page.
      [left, right].forEach((col, ci) => {
        let top = y;
        for (const c of col) {
          drawCell(c, MARGIN_X + ci * (colW + gap), top);
          top -= c.lines.length * lineH + 2;
        }
      });
      y -= blockH;
    } else {
      // Too long for the rest of the page: row by row (left item i beside
      // right item i), so a page break never reads a column out of order.
      const rows = Math.max(left.length, right.length);
      const rowOf = (i) => [left[i], right[i]].filter(Boolean);
      const rowH = (i) => Math.max(...rowOf(i).map((c) => c.lines.length)) * lineH + 2;
      const hasHeading = (i) => rowOf(i).some((c) => c.sub);
      for (let i = 0; i < rows; i += 1) {
        const row = rowOf(i);
        const h = rowH(i);
        // A heading row travels with the row below it, so a heading is never
        // the last cell on a page.
        let need = h;
        for (let j = i; hasHeading(j) && j + 1 < rows; j += 1) need += rowH(j + 1);
        ensure(need);
        row.forEach((c) => drawCell(c, MARGIN_X + (c === left[i] ? 0 : colW + gap), y));
        y -= h;
      }
    }
  }

  // Method
  const steps = recipe.instructions ?? [];
  if (steps.length) {
    const numbers = stepNumbers(steps);
    const indent = 18;
    const stepLines = (i) => {
      const s = steps[i];
      const runs = s.detail
        ? [{ text: `${stepText(s.step)}.`, font: 'sansBold', colour: 'navy' }, { text: bodyText(s.detail), font: 'sans', colour: 'ink' }]
        : [{ text: bodyText(s.step), font: 'sans', colour: 'ink' }];
      if (settings.why && s.why) runs.push({ text: s.why, font: 'sansItalic', colour: 'muted' });
      return wrapRuns(runs, CONTENT_W - indent, SIZE.body, measure);
    };
    const first = numbers.findIndex((n) => n !== null);
    const leadH = (first < 0 ? steps.length : first) * (SIZE.body + 6);
    const firstWhole = sectionHeading('Method', first < 0 ? 0 : stepLines(first).length, leadH);
    steps.forEach((s, i) => {
      if (numbers[i] === null) {
        // Keep the sub-heading with what follows: the next step's first line,
        // or all of it when it would move to a fresh page whole (keepTogether).
        let need = SIZE.body + 6;
        for (let j = i + 1; j < steps.length; j += 1) {
          if (numbers[j] === null) { need += SIZE.body + 6; continue; }
          const n = stepLines(j).length * lineH + 3;
          need += n <= freshH && (j !== first || firstWhole) ? n : lineH + 3;
          break;
        }
        ensure(need);
        y -= SIZE.body + 4;
        text(clean(s.step).toUpperCase(), 'sansBold', SIZE.body, 'amber', MARGIN_X);
        y -= 2;
        return;
      }
      const lines = stepLines(i);
      if (i !== first || firstWhole) keepTogether(lines.length);
      lines.forEach((l, li) => {
        const step = li === 0 ? lineH + 3 : lineH;
        ensure(step);
        y -= step;
        if (li === 0) text(String(numbers[i]), 'serif', SIZE.numeral, 'amber', MARGIN_X);
        for (const p of l) text(p.text, p.font, SIZE.body, p.colour, MARGIN_X + indent + p.x);
      });
    });
    if (factor !== 1) {
      const lines = wrapRuns([{ text: SCALED_STEPS_NOTE, font: 'sansItalic', colour: 'muted' }], CONTENT_W, SIZE.body, measure);
      keepTogether(lines.length);
      lines.forEach((l, li) => {
        const step = li === 0 ? lineH + 5 : lineH;
        ensure(step);
        y -= step;
        for (const p of l) text(p.text, p.font, SIZE.body, p.colour, MARGIN_X + p.x);
      });
    }
  }

  // Notes: the recipe's own, then the why notes the reader moved out of the
  // method — the same rule as the page.
  const gathered = settings.why ? [] : gatherWhyNotes(steps, (t) => stepText(t));
  const notes = [
    ...(recipe.notes ?? []).map((n) => [{ text: n, font: 'sans', colour: 'ink' }]),
    ...gathered.map((g) => [{ text: `${g.label}:`, font: 'sansBold', colour: 'navy' }, { text: g.why, font: 'sansItalic', colour: 'muted' }]),
  ];
  if (notes.length) {
    const indent = 8;
    const noteLines = notes.map((runs) => wrapRuns(runs, CONTENT_W - indent, SIZE.body, measure));
    const firstWhole = sectionHeading('Notes', noteLines[0].length);
    for (const [n, lines] of noteLines.entries()) {
      if (n > 0 || firstWhole) keepTogether(lines.length);
      lines.forEach((l, li) => {
        const step = li === 0 ? lineH + 3 : lineH;
        ensure(step);
        y -= step;
        if (li === 0) ops.push({ kind: 'dot', x: MARGIN_X + 2, y: y + SIZE.body * 0.32, r: 1.5, colour: 'amber' });
        for (const p of l) text(p.text, p.font, SIZE.body, p.colour, MARGIN_X + indent + p.x);
      });
    }
  }

  // Technique: each diagram at the content width, its caption below. One that
  // does not fit in the rest of the page starts a new page rather than shrinking.
  if (diagrams.length) {
    const captionOf = (d) => (d.caption ? wrapRuns([{ text: d.caption, font: 'sansItalic', colour: 'muted' }], CONTENT_W, SIZE.body, measure) : []);
    const plan = diagrams.map((d) => {
      const caption = captionOf(d);
      const extra = 4 + (caption.length ? caption.length * lineH + 3 : 0) + 8; // gap above, caption, gap below
      let w = CONTENT_W;
      let h = (CONTENT_W * d.height) / d.width;
      // Taller than a whole page (heading and caption included): shrink to fit,
      // but never below the minimum share of the content width.
      const room1 = freshH - headingH - extra;
      if (h > room1) {
        const scale = Math.max(MIN_DIAGRAM_SCALE, room1 / h);
        w *= scale;
        h *= scale;
      }
      return { caption, w, h, need: h + extra };
    });
    // The heading travels with the first diagram.
    heading('Technique', plan[0].need);
    plan.forEach((p, i) => {
      if (i > 0) ensure(p.need);
      y -= 4;
      ops.push({ kind: 'image', index: i, x: MARGIN_X + (CONTENT_W - p.w) / 2, y: y - p.h, width: p.w, height: p.h });
      y -= p.h;
      p.caption.forEach((l, li) => {
        y -= li === 0 ? lineH + 3 : lineH;
        for (const run of l) text(run.text, run.font, SIZE.body, run.colour, MARGIN_X + run.x);
      });
      y -= 8;
    });
  }

  // The frame and the footer go on every page, under everything else.
  const footer = "BAKER'S RECIPE LIST";
  return {
    pages: pages.map((pageOps) => [
      { kind: 'frame' },
      {
        kind: 'text', text: footer, font: 'sans', size: SIZE.footer, colour: 'amber',
        x: (PAGE.width - measure('sans', footer, SIZE.footer)) / 2, y: FOOTER_Y,
      },
      ...pageOps,
    ]),
  };
}

const FONT_KEYS = ['serif', 'sans', 'sansBold', 'sansItalic'];

/**
 * Build the card PDF.
 *
 * @param pdfLib     the pdf-lib module ({ PDFDocument, rgb })
 * @param fontkit    @pdf-lib/fontkit
 * @param fontBytes  { serif, sans, sansBold, sansItalic } — font file bytes
 * @param diagrams   [{ src, caption?, alt, png: Uint8Array }] — the recipe's
 *   technique diagrams with their PNG companions already fetched (this module
 *   never fetches); omit or pass [] for none
 * @returns Uint8Array
 */
export async function buildCardPdf({ pdfLib, fontkit, fontBytes, recipe, settings, servings, diagrams = [], factor = 1 }) {
  const { PDFDocument, rgb } = pdfLib;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(recipe.name);
  doc.setCreator("Baker's Recipe List");
  doc.setProducer("Baker's Recipe List");

  const fonts = {};
  for (const key of FONT_KEYS) fonts[key] = await doc.embedFont(fontBytes[key], { subset: true });
  // Young Serif's web subset lacks a few glyphs (⅓, ⅔, ⅛). A title that needs
  // one is set in Inter SemiBold rather than printing an empty box.
  const serif = fontkit.create(fontBytes.serif);
  const serifCovers = [...recipe.name].every((c) => c === ' ' || serif.hasGlyphForCodePoint(c.codePointAt(0)));
  fonts.title = serifCovers ? fonts.serif : fonts.sansBold;

  const measure = (key, t, size) => fonts[key].widthOfTextAtSize(t, size);
  const colour = (name) => rgb(...COLOURS[name]);
  const images = [];
  for (const d of diagrams) images.push(await doc.embedPng(d.png));
  const { pages } = layoutCard({
    recipe, settings, measure, servings, factor,
    diagrams: diagrams.map((d, i) => ({ caption: d.caption, width: images[i].width, height: images[i].height })),
  });

  for (const ops of pages) {
    const page = doc.addPage([PAGE.width, PAGE.height]);
    for (const op of ops) {
      if (op.kind === 'frame') {
        page.drawRectangle({ x: 0, y: 0, width: PAGE.width, height: PAGE.height, color: colour('page') });
        page.drawRectangle({ x: 9, y: 9, width: PAGE.width - 18, height: PAGE.height - 18, borderColor: colour('amber'), borderWidth: 1.25 });
        page.drawRectangle({ x: 13, y: 13, width: PAGE.width - 26, height: PAGE.height - 26, borderColor: colour('amber'), borderWidth: 0.6 });
      } else if (op.kind === 'text') {
        page.drawText(op.text, { x: op.x, y: op.y, size: op.size, font: fonts[op.font], color: colour(op.colour) });
      } else if (op.kind === 'dot') {
        page.drawCircle({ x: op.x, y: op.y, size: op.r, color: colour(op.colour) });
      } else if (op.kind === 'image') {
        page.drawImage(images[op.index], { x: op.x, y: op.y, width: op.width, height: op.height });
      } else if (op.kind === 'line') {
        page.drawLine({ start: { x: op.x1, y: op.y1 }, end: { x: op.x2, y: op.y2 }, thickness: op.width, color: colour(op.colour) });
      }
    }
  }
  return doc.save();
}

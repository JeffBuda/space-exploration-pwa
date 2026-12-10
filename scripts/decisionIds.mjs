/**
 * Decision rows. Rows are append-only: a file is rebuilt as origin/main's text plus the rows this
 * branch adds, so two branches never both append at the same place, and a row whose ID main
 * already uses gets the next free ID.
 *
 * An ID is `<PREFIX>-<NNN>`. The shared log `docs/starbot/DECISIONS.md` uses `D`. A game's ledger
 * uses `MG-<FULL-SLUG>`, for example `MG-CARGO-SNAG-001`, so each game numbers its own rows.
 */

const ROW = /^\| ([A-Z][A-Z0-9-]*)-(\d+) \|/;
const SEPARATOR = /^\|?[\s:|-]*$/;
export const SHARED_PREFIX = 'D';

const isRow = (line) => ROW.test(line);
const prefixOf = (line) => ROW.exec(line)[1];
const numberOf = (line) => Number(ROW.exec(line)[2]);
export const formatId = (number, prefix = SHARED_PREFIX) =>
  `${prefix}-${String(number).padStart(3, '0')}`;
export const ledgerPrefix = (slug) => `MG-${slug.toUpperCase()}`;

/** A row with its cell padding removed, so a re-aligned table still matches. */
const keyOf = (line) =>
  line
    .split('|')
    .map((cell) => cell.trim())
    .join('|');

const linesOf = (text) => text.split('\n');

const rowsWith = (prefix, text) =>
  linesOf(text).filter((line) => isRow(line) && prefixOf(line) === prefix);

export function highestNumber(prefix, ...texts) {
  return Math.max(0, ...texts.flatMap((text) => rowsWith(prefix, text).map(numberOf)));
}

/** One more than the highest ID with `prefix` in any text: pass origin/main first, then the branch. */
export function nextId(prefix, ...texts) {
  return formatId(highestNumber(prefix, ...texts) + 1, prefix);
}

export const nextDecisionId = (...texts) => nextId(SHARED_PREFIX, ...texts);

/**
 * The file as origin/main plus this branch's own rows. `newRow(id)` may add one more row; it takes
 * the next free ID. A branch row whose ID main already uses is renumbered. Throws on any other
 * edit, because only rows may change in these files.
 */
export function rebuildDecisionLog({ mainText, workingText, newRow, prefix = SHARED_PREFIX }) {
  const withNew = newRow
    ? appendRow(workingText, newRow(nextId(prefix, mainText, workingText)))
    : workingText;
  const mainLines = linesOf(mainText);
  const onMain = new Set(mainLines.map(keyOf));
  const taken = new Set(rowsWith(prefix, mainText).map(numberOf));
  const working = linesOf(withNew);
  const own = working.filter((line) => isRow(line) && !onMain.has(keyOf(line)));
  const stray = working.filter(
    (line) => !isRow(line) && !SEPARATOR.test(line) && !onMain.has(keyOf(line))
  );
  if (stray.length > 0) {
    throw new Error(`the decision log has edits outside new rows: ${stray[0].slice(0, 60)}`);
  }
  let next = highestNumber(prefix, mainText, withNew);
  const renumbered = own.map((line) => {
    if (!taken.has(numberOf(line))) {
      taken.add(numberOf(line));
      return line;
    }
    next += 1;
    taken.add(next);
    return line.replace(ROW, `| ${formatId(next, prefixOf(line))} |`);
  });
  const base = mainText.endsWith('\n') ? mainText : `${mainText}\n`;
  return `${base}${renumbered.map((line) => `${line}\n`).join('')}`;
}

function appendRow(text, row) {
  return `${text.endsWith('\n') ? text : `${text}\n`}${row}\n`;
}

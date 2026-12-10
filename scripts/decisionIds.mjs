/**
 * Decision rows in `docs/starbot/DECISIONS.md`. Rows are append-only, so the log is rebuilt as
 * origin/main's text plus the rows this branch adds. That keeps two branches from both
 * appending at the end of the file, and a row whose ID another branch already took on main
 * gets the next free ID.
 */

const ROW = /^\| D-(\d+) \|/;
const SEPARATOR = /^\|?[\s:|-]*$/;

const isRow = (line) => ROW.test(line);
const numberOf = (line) => Number(ROW.exec(line)[1]);
export const formatId = (number) => `D-${String(number).padStart(3, '0')}`;

/** A row with its cell padding removed, so a re-aligned table still matches. */
const keyOf = (line) =>
  line
    .split('|')
    .map((cell) => cell.trim())
    .join('|');

const linesOf = (text) => text.split('\n');

export function highestDecision(...texts) {
  return Math.max(0, ...texts.flatMap((text) => linesOf(text).filter(isRow).map(numberOf)));
}

/** One more than the highest ID in any of `texts`: pass origin/main first, then the branch. */
export function nextDecisionId(...texts) {
  return formatId(highestDecision(...texts) + 1);
}

/**
 * The log as origin/main plus this branch's own rows. `newRow(id)` may add one more row; it
 * takes the next free ID. A branch row whose ID main already uses is renumbered. Throws on any
 * other edit, because only rows may change in this file.
 */
export function rebuildDecisionLog({ mainText, workingText, newRow }) {
  const withNew = newRow
    ? appendRow(workingText, newRow(nextDecisionId(mainText, workingText)))
    : workingText;
  const mainLines = linesOf(mainText);
  const onMain = new Set(mainLines.map(keyOf));
  const mainIds = new Set(mainLines.filter(isRow).map(numberOf));
  const working = linesOf(withNew);
  const own = working.filter((line) => isRow(line) && !onMain.has(keyOf(line)));
  const stray = working.filter(
    (line) => !isRow(line) && !SEPARATOR.test(line) && !onMain.has(keyOf(line))
  );
  if (stray.length > 0) {
    throw new Error(`DECISIONS.md has edits outside new rows: ${stray[0].slice(0, 60)}`);
  }
  let next = highestDecision(mainText, withNew);
  const taken = new Set(mainIds);
  const renumbered = own.map((line) => {
    if (!taken.has(numberOf(line))) {
      taken.add(numberOf(line));
      return line;
    }
    next += 1;
    taken.add(next);
    return line.replace(ROW, `| ${formatId(next)} |`);
  });
  const base = mainText.endsWith('\n') ? mainText : `${mainText}\n`;
  return `${base}${renumbered.map((line) => `${line}\n`).join('')}`;
}

function appendRow(text, row) {
  return `${text.endsWith('\n') ? text : `${text}\n`}${row}\n`;
}

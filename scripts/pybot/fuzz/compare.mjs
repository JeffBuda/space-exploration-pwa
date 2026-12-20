// Classifies one program's outcome against CPython's (S2-7, PB-040). A returned value, the printed text, and a raised
// error's type and line must all match. A resource fault from the VM is permitted, not a difference (PB-053, PB-045,
// PB-127): PyBot faults when a program needs more than its budget, and never answers differently.

/** Faults PyBot raises on purpose when a budget or the 53-bit integer range is exceeded. */
export const PERMITTED_FAULTS = new Set([
  'BudgetExceeded',
  'AllocationLimit',
  'MemoryLimit',
  'OverflowError',
  'RecursionError',
]);

const FAILURE_KINDS = new Set(['refused', 'generator', 'mismatch']);

/** The console keeps 20 lines of 200 characters per run and drops the rest (LANGUAGE.md section 5, PB-142). */
export const PRINT_LINES = 20;
export const PRINT_LINE_CHARS = 200;

/** CPython's printed text as PyBot's console keeps it: the first 20 lines, each cut to 200 characters, newline-ended. */
export function consoleText(printed) {
  const lines = printed === '' ? [] : printed.replace(/\n$/, '').split('\n');
  return lines
    .slice(0, PRINT_LINES)
    .map((line) => `${line.slice(0, PRINT_LINE_CHARS)}\n`)
    .join('');
}

export const isFailure = (kind) => FAILURE_KINDS.has(kind);

function sameValue(left, right) {
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return left === right;
  }
  if (Array.isArray(left)) {
    return (
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => sameValue(item, right[index]))
    );
  }
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => sameValue(left[key], right[key]))
  );
}

function sameRun(cpython, pybot) {
  if (cpython.status !== pybot.status || consoleText(cpython.printed) !== pybot.printed)
    return false;
  if (cpython.status === 'returned') return sameValue(cpython.value, pybot.value);
  return cpython.error.type === pybot.error.type && cpython.error.line === pybot.error.line;
}

function describeRun(run) {
  if (run.status === 'returned') return `returned ${JSON.stringify(run.value)}`;
  return `raised ${run.error.type} on line ${run.error.line}`;
}

function mismatchReason(cpython, pybot) {
  if (consoleText(cpython.printed) !== pybot.printed) return 'the printed text differs';
  return `CPython ${describeRun(cpython)}; PyBot ${describeRun(pybot)}`;
}

/**
 * Check refuses the script for the aliasing rule (S2-8, PB-126), which is not a failure. `spared` marks a refusal where
 * the VM, run anyway, still matches CPython (the rule was stricter than that program needed); `aliasing` marks one where
 * the VM would have answered differently, so the refusal was necessary.
 */
function aliasingVerdict(cpython, pybot) {
  return sameRun(cpython, pybot.ran)
    ? { kind: 'spared', reason: `Check refuses ${pybot.code}, though PyBot would match CPython` }
    : {
        kind: 'aliasing',
        reason: `Check refuses ${pybot.code}, and PyBot would differ from CPython`,
      };
}

/** `{ kind, reason }`: kind is match, permitted, aliasing, spared, refused, generator or mismatch. */
export function classify(cpython, pybot) {
  if (cpython.status === 'timeout') {
    return { kind: 'generator', reason: 'CPython does not finish the program in time' };
  }
  if (cpython.status === 'raised' && cpython.error.type === 'SyntaxError') {
    return {
      kind: 'generator',
      reason: `CPython cannot parse the program (line ${cpython.error.line})`,
    };
  }
  if (pybot.status === 'aliasing') {
    return aliasingVerdict(cpython, pybot);
  }
  if (pybot.status === 'refused') {
    return {
      kind: 'refused',
      reason: `Check refuses a program CPython runs: ${pybot.message} (line ${pybot.line})`,
    };
  }
  if (pybot.status === 'raised' && PERMITTED_FAULTS.has(pybot.error.type)) {
    return {
      kind: 'permitted',
      reason: `PyBot faults with ${pybot.error.type}, a budget or range limit`,
    };
  }
  if (sameRun(cpython, pybot)) {
    return { kind: 'match', reason: '' };
  }
  return { kind: 'mismatch', reason: mismatchReason(cpython, pybot) };
}

import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { textOfValue } from './conversions';
import { chargeWork } from './natives';
import { collect } from './outcome';
import { failure, done, type Step, type VmState } from './state';
import { textChars } from './text';
import { NONE, type Value } from './values';

/** One printed text as console lines: each line cut to the line length, and the lines after the cap dropped. */
export function appendLines(lines: readonly string[], text: string): readonly string[] {
  const kept = text
    .split('\n')
    .map((line) => textChars(line).slice(0, PYBOT_LIMITS.printLineChars).join(''));
  return [...lines, ...kept].slice(0, PYBOT_LIMITS.printLines);
}

/**
 * `print(*args)`: the arguments as `str` (each one), joined by one space, as one line of the console. Lines printed
 * before a fault stay in the console, which is why the console is part of the state a fault carries.
 */
export function printCall(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  const texts = collect(args.map((arg) => textOfValue(arg, span)));
  if (!texts.ok) {
    return failure(state, texts.error);
  }
  const charged = chargeWork(state, args, false, span);
  if (!charged.ok) {
    return charged;
  }
  const console = appendLines(charged.state.console, texts.value.join(' '));
  return done({ ...charged.state, console }, NONE);
}

export const printedText = (lines: readonly string[]): string =>
  lines.map((line) => `${line}\n`).join('');

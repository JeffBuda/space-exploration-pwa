/**
 * The words of a plan: the proposal the player hears before saying yes, and the report after it
 * ran. Short on purpose, because the same text is read aloud in a hands-free session.
 */
import { ELEMENTS } from '@/lib/elements';
import type { GameState } from '@/engine/gameStateMachine.types';

/** "a", "a and b", "a, b and c". */
export function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function counted(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** Ship time as it is said aloud: "30 seconds", "7 minutes", "1 hour 20 minutes". */
export function shipTime(seconds: number): string {
  const whole = Math.max(1, Math.round(seconds));
  if (whole < 90) return counted(whole, 'second');
  const minutes = Math.round(whole / 60);
  if (minutes < 60) return counted(minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0
    ? counted(hours, 'hour')
    : `${counted(hours, 'hour')} ${counted(rest, 'minute')}`;
}

/** The question the player answers with yes or no. The last word is always "Proceed?". */
export function proposalPrompt(labels: readonly string[], seconds: number): string {
  const head = labels.length === 1 ? 'Next step' : `Here is a ${labels.length}-step plan`;
  const time = seconds > 0 ? `, about ${shipTime(seconds)} of ship time` : '';
  const lines = labels.map((label, index) => `${index + 1}. ${label}.`);
  return [`${head}${time}:`, ...lines, 'Proceed?'].join('\n');
}

/** The pending proposal's one-line name, for "Still waiting on …". */
export function proposalSummary(labels: readonly string[]): string {
  return `plan: ${labels.join(', ').toLowerCase()}`;
}

export interface RunReport {
  readonly lines: readonly string[];
  readonly seconds: number;
  readonly stopped: string | null;
  readonly final: GameState;
}

/** What the plan did: one line per step done, the Codex count, and why it stopped early. */
export function runReply(report: RunReport): string {
  const { lines, seconds, stopped, final } = report;
  const codex = `Codex: ${final.discoveredElementIds.length} of ${ELEMENTS.length} elements.`;
  const spent = seconds > 0 ? ` About ${shipTime(seconds)} of ship time passed.` : '';
  const won = final.endGameOutcome?.outcome === 'CODEX_VICTORY' ? ' The Codex is complete.' : '';
  const head = stopped === null ? 'Done.' : 'Stopped early.';
  const tail = stopped === null ? [] : [stopped, 'Ask "what should I do next" for a fresh plan.'];
  return [
    head,
    ...lines.map((line, index) => `${index + 1}. ${line}.`),
    `${codex}${spent}${won}`,
    ...tail,
  ].join('\n');
}

/**
 * Win rates of three players over the same keys: the oracle, an idle player and a seeded random
 * player. The oracle must win every key; the other two say how forgiving the game is. Printed as a
 * table by the nightly soak (informational: a game may be hard to play at random on purpose).
 */
import { hashSeed } from '@/engine/codexNaming';
import type { MinigameBinding } from '@/engine/minigames/bind';
import type { MinigameInputEvent, MinigameLog } from '@/engine/minigames/minigame.types';
import { drawBelow, drawBetween, rngSeed } from '@/minigames/kit/rng32';

export interface BalanceRow {
  readonly kind: string;
  readonly keys: number;
  readonly oracleWins: number;
  readonly idleWins: number;
  readonly randomWins: number;
}

const RANDOM_EVENTS = 40;
const RANDOM_VALUE_MAX = 9;

/** A log of `RANDOM_EVENTS` events, one in each slice of the run, each with random small integers; the key seeds it. */
export function randomLog(binding: MinigameBinding, key: string): MinigameLog {
  const seed = hashSeed(key);
  const slot = Math.max(1, Math.floor(binding.maxSteps / RANDOM_EVENTS));
  const { events } = Array.from({ length: RANDOM_EVENTS }).reduce<{
    readonly state: number;
    readonly events: readonly MinigameInputEvent[];
  }>(
    (acc, _, index) => {
      const offset = drawBelow(acc.state, slot);
      const values = Array.from({ length: binding.inputBudget.arity }).reduce<{
        readonly state: number;
        readonly list: readonly number[];
      }>(
        (inner) => {
          const draw = drawBetween(inner.state, 0, RANDOM_VALUE_MAX);
          return { state: draw.state, list: [...inner.list, draw.value] };
        },
        { state: offset.state, list: [] }
      );
      const event = { step: index * slot + offset.value, input: values.list };
      return { state: values.state, events: [...acc.events, event] };
    },
    { state: rngSeed(seed), events: [] }
  );
  return { steps: binding.maxSteps, events };
}

export function balanceRow(binding: MinigameBinding, keys: readonly string[]): BalanceRow {
  const wins = (play: (key: string) => MinigameLog) =>
    keys.filter((key) => binding.judge(key, play(key)).won).length;
  return {
    kind: binding.kind,
    keys: keys.length,
    oracleWins: wins((key) => binding.solve(key)),
    idleWins: wins(() => ({ steps: binding.maxSteps, events: [] })),
    randomWins: wins((key) => randomLog(binding, key)),
  };
}

const percent = (wins: number, keys: number): string => `${((wins * 100) / keys).toFixed(1)}%`;

/** The rows as a Markdown table. */
export function balanceTable(rows: readonly BalanceRow[]): string {
  const lines = rows.map(
    (row) =>
      `| ${row.kind} | ${String(row.keys)} | ${percent(row.oracleWins, row.keys)} | ${percent(row.idleWins, row.keys)} | ${percent(row.randomWins, row.keys)} |`
  );
  return [
    '| Game | Keys | Oracle | Idle | Random |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...lines,
  ].join('\n');
}

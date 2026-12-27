/** `debug reveal`: put systems on the map, or scan them. The action does the work; this previews it so the reply can say what changed. */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { revealSystems as previewReveal } from '@/engine/gameStateMachine.debugReveal';
import { viewOf } from './findRows';
import { sourceOf } from './sources';
import { systemName } from './sources/shared';
import type { Parsed, WriteCommand, WriteDone } from './types';
import { marked } from './writeMark';

type Reveal = Extract<WriteCommand, { readonly cmd: 'reveal' }>;

const plural = (count: number, noun: string): string =>
  `${String(count)} ${noun}${count === 1 ? '' : 's'}`;

/** The systems the command covers: the one named, or every system that is not yet in the state it asks for. */
function targetsOf(cmd: Reveal, state: GameState): readonly string[] {
  if (cmd.systemId !== null) return [cmd.systemId];
  const done = cmd.scan ? state.scannedSystemIds : state.revealedNodeIds;
  return Object.keys(state.universeNodes).filter((id) => !done.includes(id));
}

function summary(cmd: Reveal, before: GameState, after: GameState): string {
  const shown = after.revealedNodeIds.length - before.revealedNodeIds.length;
  const scanned = after.scannedSystemIds.length - before.scannedSystemIds.length;
  const where =
    cmd.systemId === null
      ? plural(cmd.scan ? scanned : shown, 'system')
      : systemName(before, cmd.systemId);
  if (!cmd.scan) return `Revealed ${where}.`;
  const extra = shown === 0 ? '' : ` ${plural(shown, 'system')} newly on the map.`;
  return `Scanned ${where}.${extra}`;
}

export function revealSystems(cmd: Reveal, state: GameState, line: string): Parsed<WriteDone> {
  const ids = targetsOf(cmd, state);
  const action: GameAction = {
    type: 'DEBUG_REVEAL',
    payload: { systemIds: ids, scan: cmd.scan },
  };
  const next = previewReveal(state, action.payload);
  if (next === state) {
    const what = cmd.scan ? 'scanned' : 'on the map';
    return { ok: false, error: `Already ${what}. Nothing was changed.` };
  }
  const source = sourceOf('systems');
  const rows = source.rows(next).filter((row) => cmd.systemId === row.id);
  return {
    ok: true,
    value: {
      actions: [action],
      next,
      text: `${summary(cmd, state, next)}${marked(state)}`,
      view: rows.length === 0 ? null : viewOf(source, rows, line),
    },
  };
}

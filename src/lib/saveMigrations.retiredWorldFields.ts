import { omitKey } from '@/lib/records';
import { isRecord } from './saveGuards';

const RETIRED_WORLD_FIELDS: readonly string[] = ['safety', 'resourceHints'];

function withoutRetiredFields(value: unknown): unknown {
  return isRecord(value)
    ? RETIRED_WORLD_FIELDS.reduce((acc, key) => omitKey(acc, key), value)
    : value;
}

/**
 * Save migration: Safe/Unsafe ratings and pre-scan resource hints are gone, so a world no longer
 * carries them. Bodies and systems that were rated Unsafe keep the elements they were generated with.
 */
export function withSafetyAndHintsRemoved(state: unknown): unknown {
  if (!isRecord(state)) return state;
  const nodes = isRecord(state.universeNodes)
    ? Object.fromEntries(
        Object.entries(state.universeNodes).map(([id, node]) => [id, withoutRetiredFields(node)])
      )
    : state.universeNodes;
  const bodies = isRecord(state.universeBodies)
    ? Object.fromEntries(
        Object.entries(state.universeBodies).map(([id, list]) => [
          id,
          Array.isArray(list) ? list.map(withoutRetiredFields) : list,
        ])
      )
    : state.universeBodies;
  return { ...state, universeNodes: nodes, universeBodies: bodies };
}

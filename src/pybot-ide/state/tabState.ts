import type { IdeDialog } from './dialogTypes';
import { isDirty, mapScript, revertedEntry, savedEntry, type LibraryScript } from './scriptEntries';

/** The part of the IDE state that tabs read and change. */
export interface TabFields {
  readonly scripts: readonly LibraryScript[];
  readonly openIds: readonly string[];
  readonly activeId: string;
  readonly revision: number;
  readonly dialog: IdeDialog | null;
}

export function saveScript<S extends TabFields>(state: S, id: string, source: string): S {
  return { ...state, scripts: mapScript(state.scripts, id, (e) => savedEntry(e, source)) };
}

export function selectScript<S extends TabFields>(state: S, id: string): S {
  if (!state.scripts.some((entry) => entry.record.id === id)) return state;
  if (id === state.activeId && state.openIds.includes(id)) return state;
  return {
    ...state,
    openIds: state.openIds.includes(id) ? state.openIds : [...state.openIds, id],
    activeId: id,
    revision: state.revision + 1,
  };
}

/** The tab that takes over when `id` closes: its left neighbour, else the next one, else none. */
function neighbourOf(openIds: readonly string[], id: string): string {
  const at = openIds.indexOf(id);
  return (at > 0 ? openIds.at(at - 1) : openIds.at(at + 1)) ?? '';
}

export function closeTab<S extends TabFields>(state: S, id: string, discard: boolean): S {
  if (!state.openIds.includes(id)) return { ...state, dialog: null };
  const scripts = discard ? mapScript(state.scripts, id, revertedEntry) : state.scripts;
  const wasActive = id === state.activeId;
  return {
    ...state,
    scripts,
    openIds: state.openIds.filter((openId) => openId !== id),
    activeId: wasActive ? neighbourOf(state.openIds, id) : state.activeId,
    revision: wasActive ? state.revision + 1 : state.revision,
    dialog: null,
  };
}

export function askToClose<S extends TabFields>(state: S, id: string): S {
  const entry = state.scripts.find((candidate) => candidate.record.id === id);
  if (entry === undefined || !isDirty(entry)) return closeTab(state, id, false);
  return { ...state, dialog: { kind: 'closeTab', id } };
}

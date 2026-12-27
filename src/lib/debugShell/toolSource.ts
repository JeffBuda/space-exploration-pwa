/** The sources that read the app and the whole state rather than a list of pieces: state, diff, log, snapshots, seed, device, report. */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { DebugHostData } from './hostTypes';
import { logView, snapshotsView } from './logViews';
import { diffView, stateView } from './stateViews';
import { deviceView, reportView, seedView } from './textViews';
import type { DebugSource, DebugView, Parsed } from './types';

export interface ToolContext {
  readonly state: GameState;
  readonly host: DebugHostData | null;
  readonly chat: readonly string[];
  readonly line: string;
}

export type ToolSource = Extract<
  DebugSource,
  { readonly kind: 'state' | 'diff' | 'log' | 'snapshots' | 'report' | 'device' | 'seed' }
>;

const TOOL_KINDS: ReadonlySet<string> = new Set([
  'state',
  'diff',
  'log',
  'snapshots',
  'report',
  'device',
  'seed',
]);

export const isToolSource = (source: DebugSource): source is ToolSource =>
  TOOL_KINDS.has(source.kind);

export function toolView(source: ToolSource, ctx: ToolContext): Parsed<DebugView> {
  const { state, host, chat, line } = ctx;
  switch (source.kind) {
    case 'state':
      return { ok: true, value: stateView(state, source.path, line) };
    case 'diff':
      return diffView(host?.lastChange ?? null, line);
    case 'log':
      return logView(source.which, host, line);
    case 'snapshots':
      return snapshotsView(host, line);
    case 'report':
      return reportView(state, host, chat, line);
    case 'device':
      return deviceView(host, line);
    case 'seed':
      return { ok: true, value: seedView(state, line) };
  }
}

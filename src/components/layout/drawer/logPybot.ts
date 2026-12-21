/**
 * Captain's Log formatters for PyBot actions (SPEC.md section 6 & 7).
 * Emits one concise summary line per command, fault, or lifecycle change.
 */
import { isRecord } from '@/lib/records';
import { made, str, type DescribedEntry } from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';

type Payload = Record<string, unknown>;

function scriptNameOf(commit: Record<string, unknown> | null): string {
  return commit && typeof commit.scriptName === 'string' && commit.scriptName !== ''
    ? commit.scriptName
    : 'PyBot';
}

function describeFault(name: string, fault: Record<string, unknown>): DescribedEntry {
  const kind = typeof fault.kind === 'string' ? fault.kind : 'Fault';
  const line = typeof fault.line === 'number' ? fault.line : 1;
  const message = typeof fault.message === 'string' ? fault.message : '';
  return made('autobot', `PyBot (${name}) faulted: ${kind} at line ${line} — ${message}`);
}

function describeActions(name: string, actions: readonly unknown[]): DescribedEntry {
  const types = actions
    .map((action) => (isRecord(action) && typeof action.type === 'string' ? action.type : 'ACTION'))
    .join(', ');
  return made('autobot', `PyBot (${name}) sent ${types}`);
}

function describePyBotStep(
  _entry: RawLogEntry,
  p: Payload,
  _names: LogNames
): DescribedEntry | null {
  const commit = isRecord(p.commit) ? p.commit : null;
  const name = scriptNameOf(commit);
  if (commit && isRecord(commit.fault)) return describeFault(name, commit.fault);
  if (Array.isArray(p.actions) && p.actions.length > 0) return describeActions(name, p.actions);
  return null;
}

export const PYBOT_ACTION_BUILDERS = {
  PYBOT_ACTIVATE: (_e: RawLogEntry, p: Payload) =>
    made('autobot', `PyBot activated: ${str(p.scriptName) || 'script'}`),
  PYBOT_PAUSE: (_e: RawLogEntry, p: Payload) =>
    made('autobot', p.reason ? `PyBot paused: ${str(p.reason)}` : 'PyBot paused'),
  PYBOT_RESUME: () => made('autobot', 'PyBot resumed'),
  PYBOT_DEACTIVATE: () => made('autobot', 'PyBot deactivated'),
  PYBOT_RESET_MEMORY: () => made('autobot', 'PyBot memory reset'),
  PYBOT_STEP: describePyBotStep,
} as const;

/**
 * Captain's Log formatters for AutoPylot (`PYBOT_*`) actions.
 * Emits one concise summary line per command, fault, or lifecycle change under `'autopylot'`.
 */
import { isRecord } from '@/lib/records';
import { made, str, type DescribedEntry } from './logMessageParts';
import type { LogNames, RawLogEntry } from './logTypes';

type Payload = Record<string, unknown>;

function scriptNameOf(commit: Record<string, unknown> | null): string {
  return commit && typeof commit.scriptName === 'string' && commit.scriptName !== ''
    ? commit.scriptName
    : 'AutoPylot';
}

function describeFault(name: string, fault: Record<string, unknown>): DescribedEntry {
  const kind = typeof fault.kind === 'string' ? fault.kind : 'Fault';
  const line = typeof fault.line === 'number' ? fault.line : 1;
  const message = typeof fault.message === 'string' ? fault.message : '';
  return made('autopylot', `AutoPylot (${name}) faulted: ${kind} at line ${line} — ${message}`);
}

function describeActions(name: string, actions: readonly unknown[]): DescribedEntry {
  const types = actions
    .map((action) => (isRecord(action) && typeof action.type === 'string' ? action.type : 'ACTION'))
    .join(', ');
  return made('autopylot', `AutoPylot (${name}) sent ${types}`);
}

function describePausedStep(name: string, commit: Record<string, unknown>): DescribedEntry {
  const memory = isRecord(commit.memory) ? commit.memory : null;
  const rawStatus = memory?._status;
  const reason = typeof rawStatus === 'string' && rawStatus.trim() !== '' ? rawStatus.trim() : null;
  const charter = memory && isRecord(memory.charter) ? memory.charter : null;
  const verb = charter?.completed === true ? 'completed' : 'paused';
  return made(
    'autopylot',
    reason ? `AutoPylot (${name}) ${verb}: ${reason}` : `AutoPylot (${name}) ${verb}`
  );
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
  if (commit?.mode === 'PAUSED') return describePausedStep(name, commit);
  return null;
}

export const PYBOT_ACTION_BUILDERS = {
  PYBOT_ACTIVATE: (_e: RawLogEntry, p: Payload) =>
    made('autopylot', `AutoPylot activated: ${str(p.scriptName) || 'script'}`),
  PYBOT_PAUSE: (_e: RawLogEntry, p: Payload) =>
    made('autopylot', p.reason ? `AutoPylot paused: ${str(p.reason)}` : 'AutoPylot paused'),
  PYBOT_RESUME: () => made('autopylot', 'AutoPylot resumed'),
  PYBOT_DEACTIVATE: () => made('autopylot', 'AutoPylot deactivated'),
  PYBOT_RESET_MEMORY: () => made('autopylot', 'AutoPylot memory reset'),
  PYBOT_PATCH_MEMORY: () => made('autopylot', 'AutoPylot configuration updated'),
  PYBOT_STEP: describePyBotStep,
} as const;

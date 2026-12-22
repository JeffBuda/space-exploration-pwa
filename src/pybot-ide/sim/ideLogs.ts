import type { DebugEvent, ProbeLogLine } from '@/pybot/vm/debugTypes';
import type { Usage } from '@/pybot/vm/run';
import type { DebugRunResult } from './debugSession';
import type { IdeChatStepResult } from './ideChat';
import type { StepSessionResult, TrialOutcome } from './session';

export type IdeLogCategory = 'probe' | 'autopylot' | 'pythonvm' | 'fault';
export type IdeLogFilter = 'all' | IdeLogCategory;

export interface IdeLogEntry {
  readonly id: string;
  readonly category: IdeLogCategory;
  readonly timestamp: string;
  readonly message: string;
}

export const MAX_IDE_LOGS = 200;

export function formatGameClock(elapsedSeconds: number): string {
  return `T+${Math.max(0, Math.floor(elapsedSeconds))}s`;
}

export function appendIdeLogs(
  existing: readonly IdeLogEntry[],
  additions: readonly IdeLogEntry[]
): readonly IdeLogEntry[] {
  return additions.length === 0 ? existing : [...existing, ...additions].slice(-MAX_IDE_LOGS);
}

export function filterIdeLogs(
  entries: readonly IdeLogEntry[],
  filter: IdeLogFilter
): readonly IdeLogEntry[] {
  return filter === 'all' ? entries : entries.filter((entry) => entry.category === filter);
}

interface LogDraft {
  readonly category: IdeLogCategory;
  readonly message: string;
}

const draft = (category: IdeLogCategory, message: string): LogDraft => ({ category, message });

function makeEntries(
  items: readonly LogDraft[],
  elapsedSeconds: number,
  startSeq: number
): readonly IdeLogEntry[] {
  const timestamp = formatGameClock(elapsedSeconds);
  return items.map((item, offset) => ({
    id: `ide-log-${startSeq + offset}`,
    category: item.category,
    timestamp,
    message: item.message,
  }));
}

function formatUsage(label: string, usage: Usage): string {
  return `${label}: ${usage.instructions} instr · stack ${usage.peakStack} · alloc ${usage.allocations} · mem ${usage.memoryBytes} B`;
}

function formatDebugEvent(event: DebugEvent): string {
  if (event.kind === 'watch') {
    return `debug.watch at L${event.line}:${event.col} = ${event.valueRepr ?? ''}`;
  }
  if (event.kind === 'dump_memory') {
    return `debug.dump_memory at L${event.line}:${event.col} (${event.memoryBytes ?? 0} B)`;
  }
  return `debug.breakpoint at L${event.line}:${event.col}`;
}

function probeLogItem(line: ProbeLogLine): LogDraft {
  return draft('probe', `[L${line.line} ${line.level}] ${line.message}`);
}

function debugOutcomeItems(result: DebugRunResult): readonly LogDraft[] {
  if (result.status === 'check-error') {
    return [draft('fault', `Check failed (${result.diagnostics.length} error(s)).`)];
  }
  const usageItem =
    result.usage === null ? [] : [draft('pythonvm', formatUsage('Debug VM', result.usage))];
  const pauseItem =
    result.status === 'paused' && result.pause !== null
      ? [
          draft(
            'pythonvm',
            `Paused (${result.pause.reason}) at L${result.pause.line}:${result.pause.col}`
          ),
        ]
      : [];
  const commandItem =
    result.status === 'completed' && result.commandText !== 'None'
      ? [draft('autopylot', `AutoPylot planned ${result.commandText}`)]
      : [];
  const faultItem =
    result.fault === null
      ? []
      : [
          draft(
            'fault',
            `${result.fault.kind} at L${result.fault.line}:${result.fault.col}: ${result.fault.message}`
          ),
        ];
  return [...usageItem, ...pauseItem, ...commandItem, ...faultItem];
}

export function logsFromDebugRun(
  result: DebugRunResult,
  elapsedSeconds: number,
  startSeq: number
): readonly IdeLogEntry[] {
  const probeItems = result.logs.map(probeLogItem);
  const debugItems = result.debugEvents.map((event) => draft('pythonvm', formatDebugEvent(event)));
  const items = [...probeItems, ...debugItems, ...debugOutcomeItems(result)];
  return makeEntries(items, elapsedSeconds, startSeq);
}

export function logsFromTrial(
  outcome: TrialOutcome,
  elapsedSeconds: number,
  startSeq: number
): readonly IdeLogEntry[] {
  if (outcome.status === 'check-error') {
    return makeEntries(
      [draft('fault', `Trial Check failed (${outcome.diagnostics.length} error(s)).`)],
      elapsedSeconds,
      startSeq
    );
  }
  const base = [draft('pythonvm', formatUsage('Trial VM', outcome.usage))];
  const extra =
    outcome.fault !== null
      ? [
          draft(
            'fault',
            `${outcome.fault.kind} at L${outcome.fault.line}:${outcome.fault.col}: ${outcome.fault.message}`
          ),
        ]
      : [draft('autopylot', `Trial command: ${outcome.commandText}`)];
  return makeEntries([...base, ...extra], elapsedSeconds, startSeq);
}

export function logsFromStep(
  result: StepSessionResult,
  elapsedSeconds: number,
  startSeq: number
): readonly IdeLogEntry[] {
  if (result.status === 'check-error') {
    return makeEntries(
      [draft('fault', `Step Check failed (${result.diagnostics.length} error(s)).`)],
      elapsedSeconds,
      startSeq
    );
  }
  const usageItem =
    result.usage === null ? [] : [draft('pythonvm', formatUsage('Step VM', result.usage))];
  const faultItem =
    result.fault === null
      ? []
      : [
          draft(
            'fault',
            `${result.fault.kind} at L${result.fault.line}:${result.fault.col}: ${result.fault.message}`
          ),
        ];
  const autoItem =
    result.status === 'ok' ? [draft('autopylot', `AutoPylot step: ${result.commandText}`)] : [];
  return makeEntries([...usageItem, ...autoItem, ...faultItem], elapsedSeconds, startSeq);
}

export function logsFromChat(
  label: string,
  result: IdeChatStepResult,
  startSeq: number
): readonly IdeLogEntry[] {
  const hasProbeAction = result.appliedActions.some((action) => action.type.includes('PROBE'));
  const category: IdeLogCategory = hasProbeAction ? 'probe' : 'autopylot';
  const summary =
    result.appliedActions.length > 0
      ? `StarBot "${label}" -> ${result.appliedActions.map((a) => a.type).join(', ')}`
      : `StarBot "${label}": ${result.replyText ?? 'ok'}`;
  return makeEntries([draft(category, summary)], result.gameState.elapsedSeconds, startSeq);
}

import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { GameState, PyBotMode } from '@/engine/gameStateMachine.types';
import { formatWholeNumber } from '@/lib/formatNumber';
import { SettingsGroup } from './SettingsGroup';

const MODE_BADGE: Readonly<
  Record<PyBotMode, { readonly label: string; readonly tone: StatusTone }>
> = {
  IDLE: { label: 'IDLE', tone: 'neutral' },
  ACTIVE: { label: 'RUNNING', tone: 'success' },
  PAUSED: { label: 'PAUSED', tone: 'caution' },
  FAULT: { label: 'FAULT', tone: 'danger' },
  ENDED: { label: 'ENDED', tone: 'neutral' },
};

/** Displays the active PyBot script name, status badge, counters, and any fault banner. */
export function PyBotStatusPanel({ state }: { readonly state: GameState }) {
  const { pybot } = state;
  const badge = MODE_BADGE[pybot.mode];
  return (
    <SettingsGroup label="PyBot status">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-foreground">
          {pybot.scriptName || 'No active script'}
        </span>
        <StatusBadge tone={badge.tone} compact data-testid="pybot-mode-badge">
          {badge.label}
        </StatusBadge>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span>Runs: {formatWholeNumber(pybot.counters.runs)}</span>
        <span>Commands: {formatWholeNumber(pybot.counters.commandsSent)}</span>
      </div>
      {pybot.fault ? (
        <div
          data-testid="pybot-fault-banner"
          className="rounded-lg border border-destructive/50 bg-destructive/10 p-2 text-xs text-destructive"
        >
          {pybot.fault.kind} L{pybot.fault.line}: {pybot.fault.message}
        </div>
      ) : null}
    </SettingsGroup>
  );
}

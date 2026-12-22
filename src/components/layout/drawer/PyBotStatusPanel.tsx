import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { GameState, PyBotSlice } from '@/engine/gameStateMachine.types';
import { formatWholeNumber } from '@/lib/formatNumber';
import { pybotPillViewFromSlice } from '@/lib/pybotView';
import { SettingsGroup } from './SettingsGroup';

const TONE_MAP: Readonly<Record<string, StatusTone>> = {
  neutral: 'neutral',
  active: 'success',
  paused: 'caution',
  fault: 'danger',
  completed: 'success',
};

function statusHeaderOf(pybot: PyBotSlice): {
  readonly name: string;
  readonly label: string;
  readonly tone: StatusTone;
  readonly progress: string | null;
  readonly detail: string | null;
} {
  const name = pybot.scriptName || 'No active script';
  const pill = pybotPillViewFromSlice(pybot);
  if (pill === null) {
    return {
      name,
      label: pybot.mode === 'ENDED' ? 'ENDED' : 'IDLE',
      tone: 'neutral',
      progress: null,
      detail: null,
    };
  }
  return {
    name,
    label: pill.badge,
    tone: TONE_MAP[pill.tone] ?? 'neutral',
    progress: pill.progress,
    detail: pill.detail,
  };
}

/** Displays the active AutoPylot script name, status badge, charter progress, counters, and faults. */
export function PyBotStatusPanel({ state }: { readonly state: GameState }) {
  const { pybot } = state;
  const header = statusHeaderOf(pybot);

  return (
    <SettingsGroup label="AutoPylot status">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-foreground">{header.name}</span>
        <StatusBadge tone={header.tone} compact data-testid="pybot-mode-badge">
          {header.label}
        </StatusBadge>
      </div>
      {header.progress ? (
        <p className="text-xs font-medium text-foreground/80" data-testid="pybot-charter-progress">
          {header.progress}
        </p>
      ) : null}
      {header.detail ? (
        <p className="text-xs text-muted-foreground" data-testid="pybot-status-detail">
          {header.detail}
        </p>
      ) : null}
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

import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { PyBotPillControl, PyBotPillTone, PyBotPillView } from '@/lib/pybotView';

const TONE_BY_PILL: Readonly<Record<PyBotPillTone, StatusTone>> = {
  neutral: 'neutral',
  active: 'success',
  paused: 'caution',
  fault: 'danger',
  completed: 'success',
};

export interface PyBotStatusPillProps {
  readonly view: PyBotPillView;
  readonly onAction: (control: PyBotPillControl) => void;
}

/**
 * Floating PyBot status pill at the top of the Star Map viewport: badge (text + tone),
 * script name, latest detail/fault line, and a 44px Pause/Resume control when actionable.
 * Stops pointer events so taps never start a map pan.
 */
export function PyBotStatusPill({ view, onAction }: PyBotStatusPillProps) {
  const action = view.action;
  return (
    <div
      data-testid="pybot-status-pill"
      className="pointer-events-auto flex items-start gap-2 rounded-lg border border-border bg-card/95 px-2 py-1.5 shadow-lg"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <StatusBadge tone={TONE_BY_PILL[view.tone]}>AUTOPYLOT {view.badge}</StatusBadge>
        <span className="truncate text-xs font-medium text-foreground">{view.scriptName}</span>
        {view.progress ? (
          <span className="truncate text-xs text-foreground/80">{view.progress}</span>
        ) : null}
        <span className="line-clamp-2 text-xs text-muted-foreground">{view.detail}</span>
      </div>
      {action ? (
        <ActionButton
          type="button"
          variant={action.control === 'pause' ? 'secondary' : 'default'}
          onClick={() => onAction(action.control)}
          aria-label={`${action.label} AutoPylot`}
        >
          {action.label}
        </ActionButton>
      ) : null}
    </div>
  );
}

import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { AutobotPillTone, AutobotPillView } from '@/lib/autobotView';

const TONE_BY_MODE: Readonly<Record<AutobotPillTone, StatusTone>> = {
  active: 'success',
  hold: 'caution',
  paused: 'neutral',
};

export interface AutobotPillProps {
  readonly view: AutobotPillView;
  readonly onAction: (control: AutobotPillView['action']['control']) => void;
}

/**
 * The floating AutoBot status pill at the top of the Star Map viewport: mode, objective and
 * progress, the latest reason, and the one Pause/Resume button (a 44px target from ActionButton).
 * It stops its own pointer events so a tap on the button never starts a map pan.
 */
export function AutobotPill({ view, onAction }: AutobotPillProps) {
  return (
    <div
      data-testid="autobot-pill"
      className="pointer-events-auto flex items-start gap-2 rounded-lg border border-border bg-card/95 px-2 py-1.5 shadow-lg"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <StatusBadge tone={TONE_BY_MODE[view.tone]}>{view.title}</StatusBadge>
        <span className="truncate text-xs text-foreground">{view.detail}</span>
        <span className="line-clamp-2 text-xs text-muted-foreground">{view.reason}</span>
      </div>
      <ActionButton
        type="button"
        variant={view.action.control === 'pause' ? 'secondary' : 'default'}
        onClick={() => onAction(view.action.control)}
        aria-label={`${view.action.label} AutoBot`}
      >
        {view.action.label}
      </ActionButton>
    </div>
  );
}

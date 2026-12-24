import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { PyBotPillTone } from '@/lib/pybotView';
import type { AutoPylotHudModel, AutopylotHudView } from '@/lib/autopylotHud';
import { AutoPylotHudControls } from './AutoPylotHudControls';

const TONE_BY_HUD: Readonly<Record<PyBotPillTone, StatusTone>> = {
  neutral: 'neutral',
  active: 'success',
  paused: 'caution',
  fault: 'danger',
  completed: 'success',
};

/** Badge, script name, short charter progress and current step: the row's read-only half. */
export function AutoPylotHudStatus({ view }: { readonly view: AutopylotHudView }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
      <StatusBadge tone={TONE_BY_HUD[view.tone]} compact>
        {view.badge}
      </StatusBadge>
      <span className="max-w-48 truncate font-medium text-foreground">{view.scriptName}</span>
      {view.progress ? (
        <span className="min-w-0 truncate text-foreground/80">{view.progress}</span>
      ) : null}
      {view.step ? (
        <span className="min-w-0 truncate text-muted-foreground">{view.step}</span>
      ) : null}
    </div>
  );
}

/**
 * The AutoPylot HUD row, shown while a run is active on every screen. The status wraps onto a
 * second line on a phone; only its buttons are interactive. Renders nothing when `model` is absent.
 */
export function AutoPylotHudRow({ model }: { readonly model: AutoPylotHudModel | undefined }) {
  if (!model) return null;
  return (
    <section
      aria-label="AutoPylot"
      data-testid="autopylot-hud-row"
      className="flex w-full shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border bg-card px-3 py-1 text-label"
    >
      <AutoPylotHudStatus view={model.view} />
      <AutoPylotHudControls model={model} />
    </section>
  );
}

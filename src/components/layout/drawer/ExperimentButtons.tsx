import { ActionButton } from '@/components/elements/ActionButton';
import type { ExperimentOption } from '@/hooks/useViewportExperiments';

export interface ExperimentButtonsProps {
  readonly options: readonly ExperimentOption[];
  readonly onRun: (id: string) => void;
}

/** One-tap attempts to heal the bottom gap, tried while it is showing. */
export function ExperimentButtons({ options, onRun }: ExperimentButtonsProps) {
  return (
    <div className="space-y-2" data-testid="viewport-experiments">
      <p className="text-label text-muted-foreground">
        Experiments: with the gap showing, tap one. A fix reads <code>screen=0</code> in the gap
        field of the lines that follow. The red strip is a toggle; tap it again to turn it off.
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map(({ id, label, toggle, active }) => (
          <ActionButton
            key={id}
            variant={active ? 'secondary' : 'outline'}
            size="sm"
            aria-pressed={toggle ? active : undefined}
            onClick={() => {
              onRun(id);
            }}
          >
            {label}
          </ActionButton>
        ))}
      </div>
    </div>
  );
}

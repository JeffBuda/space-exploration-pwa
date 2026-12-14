import { Dices } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import type { MinigameDockProps, MinigameDockText } from './hostTypes';

export interface AssistDockProps extends MinigameDockProps {
  readonly text: MinigameDockText;
}

/** The dock under every game: the seeded d100 alternative to playing, and an abort where the game allows one. */
export function AssistDock({ text, onAcceptD100Roll, onAbort, assistThreshold }: AssistDockProps) {
  const roll = (
    <ActionButton variant="secondary" className="w-full" onClick={onAcceptD100Roll}>
      <Dices className="mr-2 h-4 w-4 shrink-0" />
      {text.roll(assistThreshold)}
    </ActionButton>
  );
  if (text.abort === undefined) return <div className="flex w-full flex-col gap-2">{roll}</div>;
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton
          variant="outline"
          className="w-full border-danger-border text-danger hover:bg-danger-bg hover:text-danger"
          onClick={onAbort}
        >
          {text.abort}
        </ActionButton>
      </DockBack>
      {roll}
    </ActionDockGrid>
  );
}

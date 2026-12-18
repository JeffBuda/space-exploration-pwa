import { useState } from 'react';
import { HelpDialog, type HelpTutorialAck } from '@/components/layout/HelpDialog';
import type { MinigameInstructionsDescriptor } from './hostTypes';

export interface MinigameTutorialDialogProps {
  readonly descriptor: MinigameInstructionsDescriptor;
  readonly tutorial: HelpTutorialAck;
}

/**
 * The tutorial over a game's briefing: it opens as the briefing shows, until the player marks the
 * game understood. Its copy is the briefing's own, so the modal and the page never disagree.
 */
export function MinigameTutorialDialog({ descriptor, tutorial }: MinigameTutorialDialogProps) {
  const [open, setOpen] = useState(!tutorial.understood);
  return (
    <HelpDialog open={open} onOpenChange={setOpen} title={descriptor.title} tutorial={tutorial}>
      <div className="flex flex-col gap-2 text-sm text-foreground">
        {descriptor.stakes ? <p className="font-medium text-warning">{descriptor.stakes}</p> : null}
        {descriptor.body.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {descriptor.controls ? (
          <p className="text-xs text-muted-foreground">{descriptor.controls}</p>
        ) : null}
      </div>
    </HelpDialog>
  );
}

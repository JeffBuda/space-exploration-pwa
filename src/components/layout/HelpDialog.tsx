import { useState, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { CheckField } from '@/components/elements/CheckField';
import { ModalSheet } from '@/components/elements/ModalSheet';

/** The tutorial check on a help dialog: whether the player has marked the screen understood. */
export interface HelpTutorialAck {
  readonly understood: boolean;
  readonly onUnderstoodChange: (understood: boolean) => void;
}

export interface HelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Adds the "I understand this screen" check. OK saves a changed check; absent means a plain OK. */
  tutorial?: HelpTutorialAck;
  children: ReactNode;
}

interface HelpDialogActionsProps {
  tutorial?: HelpTutorialAck;
  onClose: () => void;
}

/** The check and OK. Its state starts from the saved value each time the dialog opens. */
function HelpDialogActions({ tutorial, onClose }: HelpDialogActionsProps) {
  const [understood, setUnderstood] = useState(tutorial?.understood ?? false);
  const confirm = () => {
    if (tutorial && understood !== tutorial.understood) tutorial.onUnderstoodChange(understood);
    onClose();
  };
  return (
    <div className="flex flex-col items-center gap-3">
      {tutorial ? (
        <CheckField
          checked={understood}
          onChange={setUnderstood}
          label="I understand this screen"
        />
      ) : null}
      <ActionButton variant="outline" className="min-w-[120px] px-6" onClick={confirm}>
        OK
      </ActionButton>
    </div>
  );
}

/**
 * HelpDialog — the centred help modal shared by the HUD Help pill and the minigame tutorial. Its
 * body is supplied by the caller; the footer is the OK button, plus the tutorial check when given.
 */
export function HelpDialog({ open, onOpenChange, title, tutorial, children }: HelpDialogProps) {
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="centered"
      footerActions={false}
      title={title}
    >
      <div className="flex flex-col space-y-3">
        {children}
        <HelpDialogActions tutorial={tutorial} onClose={() => onOpenChange(false)} />
      </div>
    </ModalSheet>
  );
}

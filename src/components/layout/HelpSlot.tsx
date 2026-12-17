import { useState } from 'react';
import { HelpBar, type HelpBarAlert } from '@/components/elements/HelpBar';
import { ObjectiveStrip, type ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';
import { ModalSheet } from '@/components/elements/ModalSheet';

export interface HelpSlotProps {
  /** The Next strip. Omit to hide it (install gate, or switched off in the Game menu). */
  nextStrip?: ObjectiveStripProps;
  /** High-priority notice that takes over the slot until dismissed. */
  helpAlert?: HelpBarAlert;
  /** True while the drawer covers the screen. */
  covered?: boolean;
}

function ObjectiveDetailModal({
  open,
  onOpenChange,
  title,
  description,
  explanation,
  missionConnection,
  primaryLabel,
  onPrimaryAction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  explanation?: string;
  missionConnection?: string;
  primaryLabel?: string;
  onPrimaryAction: () => void;
}) {
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      primaryActionLabel={primaryLabel ?? 'Go'}
      onPrimaryAction={onPrimaryAction}
      secondaryActionLabel="Close"
    >
      <div className="min-w-0 space-y-2 text-sm text-muted-foreground">
        {explanation ? <p>{explanation}</p> : null}
        {missionConnection ? (
          <p className="font-semibold">Why it matters: {missionConnection}</p>
        ) : null}
      </div>
    </ModalSheet>
  );
}

/** The strip above the action dock: an urgent notice when there is one, else the Next step. */
export function HelpSlot({ nextStrip, helpAlert, covered }: HelpSlotProps) {
  const [explaining, setExplaining] = useState(false);
  if (helpAlert) return <HelpBar alert={helpAlert} />;
  return (
    <>
      {nextStrip ? (
        <ObjectiveStrip {...nextStrip} inert={covered} onExplain={() => setExplaining(true)} />
      ) : null}
      {nextStrip && explaining ? (
        <ObjectiveDetailModal
          open={explaining}
          onOpenChange={setExplaining}
          title={nextStrip.title}
          description={nextStrip.detail}
          explanation={nextStrip.explanation}
          missionConnection={nextStrip.missionConnection}
          primaryLabel={nextStrip.primaryLabel}
          onPrimaryAction={() => {
            nextStrip.onPress?.();
            setExplaining(false);
          }}
        />
      ) : null}
    </>
  );
}

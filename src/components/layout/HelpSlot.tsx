import { HelpBar, type HelpBarAlert } from '@/components/elements/HelpBar';
import { ObjectiveStrip, type ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';

export interface HelpSlotProps {
  /** The Next strip. Omit to hide it (install gate, or switched off in the Game menu). */
  nextStrip?: ObjectiveStripProps;
  /** High-priority notice that takes over the slot until dismissed. */
  helpAlert?: HelpBarAlert;
  /** True while the drawer covers the screen. */
  covered?: boolean;
}

/** The strip above the action dock: an urgent notice when there is one, else the Next step. */
export function HelpSlot({ nextStrip, helpAlert, covered }: HelpSlotProps) {
  if (helpAlert) return <HelpBar alert={helpAlert} />;
  return nextStrip ? <ObjectiveStrip {...nextStrip} inert={covered} /> : null;
}

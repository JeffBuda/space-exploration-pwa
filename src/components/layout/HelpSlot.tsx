import { HelpBar, type HelpBarAlert } from '@/components/elements/HelpBar';

export interface HelpSlotProps {
  /** High-priority notice that takes over the slot until dismissed. */
  helpAlert?: HelpBarAlert;
}

/** The strip above the action dock: an urgent notice when there is one, nothing otherwise. */
export function HelpSlot({ helpAlert }: HelpSlotProps) {
  return helpAlert ? <HelpBar alert={helpAlert} /> : null;
}

import { useState } from 'react';

export interface ScreenHelpOpen {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
}

/**
 * The Help dialog's open state for one screen. A dialog belongs to the screen it was opened on, so
 * a screen change closes it. `dueId` names the screen whose tutorial wants its help open now (null
 * when none does). A screen opens once, when it becomes due: OK without ticking the check does not
 * reopen it until the player comes back to that screen. This state lives above the HUD, so the
 * soft keyboard unmounting the HUD does not reset it.
 */
export function useScreenHelpOpen(screenId: string, dueId: string | null): ScreenHelpOpen {
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [dueSeen, setDueSeen] = useState<string | null>(null);
  if (dueId !== dueSeen) {
    setDueSeen(dueId);
    if (dueId !== null) setOpenFor(dueId);
  }
  return {
    open: openFor === screenId,
    setOpen: (open) => setOpenFor(open ? screenId : null),
  };
}

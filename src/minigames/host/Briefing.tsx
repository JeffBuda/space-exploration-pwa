import type { ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';

export interface MinigameBriefingProps {
  readonly startLabel: string;
  readonly onStart: () => void;
  /** The rules and the controls, as short paragraphs. */
  readonly children: ReactNode;
}

/** The overlay every briefed game opens on: what to do, then one button that starts the clock. */
export function MinigameBriefing({ startLabel, onStart, children }: MinigameBriefingProps) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 p-4 text-center backdrop-blur-sm">
      {children}
      <ActionButton onClick={onStart}>{startLabel}</ActionButton>
    </div>
  );
}

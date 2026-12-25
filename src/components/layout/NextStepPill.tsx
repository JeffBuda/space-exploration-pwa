import { useState } from 'react';
import { Compass } from 'lucide-react';
import { HudPillButton } from '@/components/elements/HudPillButton';
import { NextStepModal, type NextStepProps } from './NextStepModal';

export type { NextStepProps };

/**
 * NextStepPill — the HUD `Next?` pill. Tapping it opens a modal that names the single most
 * useful next step, says why it matters and, when the step has somewhere to go, goes there.
 */
export function NextStepPill({ step }: { step: NextStepProps }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <HudPillButton
        icon={Compass}
        label="Next?"
        labelClassName="max-[359px]:sr-only"
        data-testid="hud-next-button"
        aria-label={`Next step: ${step.title}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <NextStepModal open={open} onOpenChange={setOpen} step={step} />
    </>
  );
}

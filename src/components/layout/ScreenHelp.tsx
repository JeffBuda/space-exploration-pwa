import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';
import type { ScreenHelpContent } from '@/lib/screenHelpContent';

export interface ScreenHelpButtonProps {
  /** The resolved guidance for the current screen, from the screen-help registry. */
  content: ScreenHelpContent;
  /** Modal header: the screen title the player already sees in the HUD. */
  title?: string;
}

/** One "Where you can go next" line, with its leading label emphasised. */
function NextStepLine({ step }: { step: string }) {
  const split = step.indexOf(': ');
  if (split === -1) return <li>{step}</li>;
  return (
    <li>
      <strong className="font-semibold text-foreground">{step.slice(0, split + 1)}</strong>{' '}
      {step.slice(split + 2)}
    </li>
  );
}

/**
 * ScreenHelpButton — the HUD `Help` pill. The pill itself matches the sibling
 * HUD chips (compact muted pill with an icon); the button around it keeps a
 * full 44px touch target. Tapping it opens a centered dialog with the guidance
 * registered for the current screen (the copy is short enough to fit above
 * the fold, so a centered dialog beats a bottom sheet here); it dismisses via its close
 * button, its Close action, the backdrop, or Escape.
 */
export function ScreenHelpButton({ content, title }: ScreenHelpButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ActionButton
        variant="ghost"
        size="sm"
        data-testid="hud-help-button"
        aria-label="Help"
        aria-haspopup="dialog"
        className="-my-2 min-w-[44px] shrink-0 px-1"
        onClick={() => setOpen(true)}
      >
        <span className="flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-label font-medium whitespace-nowrap text-foreground">
          <CircleHelp aria-hidden="true" className="h-3.5 w-3.5" />
          Help
        </span>
      </ActionButton>
      <ModalSheet
        open={open}
        onOpenChange={setOpen}
        variant="centered"
        footerActions={false}
        title={title ?? content.title}
      >
        <div className="flex flex-col space-y-3">
          <p className="text-sm text-foreground">{content.summary}</p>
          <section aria-label="Where you can go next" className="space-y-1.5">
            <h3 className="text-xs font-semibold text-secondary-foreground">
              Where you can go next
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {content.nextSteps.map((step) => (
                <NextStepLine key={step} step={step} />
              ))}
            </ul>
          </section>
          <ActionButton
            variant="outline"
            className="min-w-[120px] self-center px-6"
            onClick={() => setOpen(false)}
            aria-label="Close help"
          >
            Close
          </ActionButton>
        </div>
      </ModalSheet>
    </>
  );
}

import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { HelpDialog } from '@/components/layout/HelpDialog';
import { AUTOPYLOT_HELP_SECTIONS, AUTOPYLOT_QUIT_CONFIRMATION } from '@/lib/autopylotHelp';
import type { AutoPylotHudModel } from '@/lib/autopylotHud';

/** One button that pauses or resumes, then Quit with its OK / Cancel confirmation. */
export function AutoPylotHudControls({ model }: { readonly model: AutoPylotHudModel }) {
  const { view } = model;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {view.canResume ? (
        <ActionButton variant="default" aria-label="Resume AutoPylot" onClick={model.onResume}>
          Resume
        </ActionButton>
      ) : (
        <ActionButton
          variant="secondary"
          aria-label="Pause AutoPylot"
          disabled={!view.canPause}
          onClick={model.onPause}
        >
          Pause
        </ActionButton>
      )}
      <ConfirmAction
        label="Quit"
        ariaLabel="Quit AutoPylot"
        variant="outline"
        tone="danger"
        title={AUTOPYLOT_QUIT_CONFIRMATION.title}
        description={AUTOPYLOT_QUIT_CONFIRMATION.description}
        confirmLabel="OK"
        onConfirm={model.onQuit}
      />
      <AutoPylotHelpButton onOpenPyBotTab={model.onOpenPyBotTab} />
    </div>
  );
}

/** The ? button: opens the AutoPylot help dialog, which can open the PyBot tab. */
export function AutoPylotHelpButton({ onOpenPyBotTab }: { readonly onOpenPyBotTab?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ActionButton
        variant="outline"
        iconOnly
        aria-label="AutoPylot help"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <CircleHelp aria-hidden className="size-5" />
      </ActionButton>
      <AutoPylotHelpDialog open={open} onOpenChange={setOpen} onOpenPyBotTab={onOpenPyBotTab} />
    </>
  );
}

interface AutoPylotHelpDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onOpenPyBotTab?: () => void;
}

function AutoPylotHelpDialog({ open, onOpenChange, onOpenPyBotTab }: AutoPylotHelpDialogProps) {
  return (
    <HelpDialog open={open} onOpenChange={onOpenChange} title="AutoPylot">
      <div className="space-y-3 text-sm">
        {AUTOPYLOT_HELP_SECTIONS.map((section) => (
          <section key={section.heading}>
            <h3 className="font-semibold text-foreground">{section.heading}</h3>
            <p className="text-muted-foreground">{section.body}</p>
          </section>
        ))}
        {onOpenPyBotTab ? (
          <ActionButton
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              onOpenPyBotTab();
            }}
          >
            Open PyBot tab
          </ActionButton>
        ) : null}
      </div>
    </HelpDialog>
  );
}

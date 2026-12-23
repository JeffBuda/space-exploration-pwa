import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { PANE_HELP, type PaneHelp, type PaneId } from '../help/paneHelp';
import type { IdeElement } from './element';

function HelpSection({
  heading,
  text,
}: {
  readonly heading: string;
  readonly text: string;
}): IdeElement {
  return (
    <section className="flex flex-col gap-0.5">
      <h3 className="text-xs font-semibold text-secondary-foreground">{heading}</h3>
      <p className="text-sm text-foreground">{text}</p>
    </section>
  );
}

function HelpBody({ help }: { readonly help: PaneHelp }): IdeElement {
  return (
    <div className="flex max-h-[60dvh] flex-col gap-3 overflow-y-auto pr-1">
      <HelpSection heading="What it is" text={help.what} />
      <HelpSection heading="How to use it" text={help.how} />
      <HelpSection heading="Why it helps" text={help.why} />
    </div>
  );
}

/** The question-mark button in a pane header; it opens that pane's explanation. */
export function PaneHelpButton({ paneId }: { readonly paneId: PaneId }): IdeElement {
  const [open, setOpen] = useState(false);
  const help = PANE_HELP[paneId];
  return (
    <>
      <ActionButton
        variant="ghost"
        size="sm"
        iconOnly
        aria-label={`About ${help.title}`}
        aria-haspopup="dialog"
        className="h-7 min-h-0 w-7 min-w-0 rounded-full bg-muted text-xs font-bold"
        onClick={() => {
          setOpen(true);
        }}
      >
        ?
      </ActionButton>
      {open ? (
        <ModalSheet
          title={help.title}
          primaryActionLabel="Got it"
          onPrimaryAction={() => {
            setOpen(false);
          }}
          secondaryActionLabel="Close"
          onSecondaryAction={() => {
            setOpen(false);
          }}
          onOpenChange={setOpen}
        >
          <HelpBody help={help} />
        </ModalSheet>
      ) : null}
    </>
  );
}

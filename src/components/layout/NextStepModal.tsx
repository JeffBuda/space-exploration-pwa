import { ModalSheet } from '@/components/elements/ModalSheet';

/** The single most useful next step, as the `Next?` pill and its modal describe it. */
export interface NextStepProps {
  /** What to do, e.g. "Scan Cantor b". */
  title: string;
  /** Why, e.g. "New: Fe, Ni". */
  detail: string;
  /** Present when the step has somewhere to go; absent leaves the modal as a note. */
  onPress?: () => void;
  /** Fuller explanation shown in the modal. */
  explanation?: string;
  /** Why this step matters for Mission completion or a successful end game. */
  missionConnection?: string;
  /** Label for the modal's primary (go) action. */
  primaryLabel?: string;
}

interface NextStepModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  step: NextStepProps;
}

/** What the next step is, why it matters, and (when it has somewhere to go) a button that goes there. */
export function NextStepModal({ open, onOpenChange, step }: NextStepModalProps) {
  const close = () => onOpenChange(false);
  const { onPress } = step;
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      title={step.title}
      description={step.detail}
      primaryActionLabel={onPress ? (step.primaryLabel ?? 'Go') : ''}
      onPrimaryAction={() => {
        onPress?.();
        close();
      }}
      secondaryActionLabel={onPress ? 'Not now' : 'Got it'}
      onSecondaryAction={close}
    >
      <div className="min-w-0 space-y-2 text-sm text-muted-foreground">
        {step.explanation ? <p>{step.explanation}</p> : null}
        {step.missionConnection ? (
          <p className="font-semibold">Why it matters: {step.missionConnection}</p>
        ) : null}
      </div>
    </ModalSheet>
  );
}

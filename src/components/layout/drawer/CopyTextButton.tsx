import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { copyTextSyncSafe } from '@/lib/logStorage';

export interface CopyTextButtonProps {
  readonly label: string;
  /** Read at tap time, so a long log is only joined when it is actually copied. */
  readonly getText: () => string;
  readonly disabled?: boolean;
  /** Extra classes on the button (e.g. a `min-h-[44px]` touch-target floor). */
  readonly className?: string;
}

/** Copies text from the tap itself (iOS-safe) and says "Copied!" for a moment. */
export function CopyTextButton({
  label,
  getText,
  disabled = false,
  className,
}: CopyTextButtonProps) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback((): void => {
    copyTextSyncSafe(getText());
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, 1500);
  }, [getText]);
  return (
    <ActionButton
      variant="secondary"
      size="sm"
      className={className}
      disabled={disabled}
      onClick={handleCopy}
    >
      {copied ? 'Copied!' : label}
    </ActionButton>
  );
}

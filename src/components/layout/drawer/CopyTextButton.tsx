import { Check, Copy } from 'lucide-react';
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
  /** Icon-only rendering (copy glyph, `label` as the accessible name) for dense filter rows. */
  readonly iconOnly?: boolean;
}

/** Copies text from the tap itself (iOS-safe) and confirms for a moment. */
export function CopyTextButton({
  label,
  getText,
  disabled = false,
  className,
  iconOnly = false,
}: CopyTextButtonProps) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback((): void => {
    copyTextSyncSafe(getText());
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, 1500);
  }, [getText]);
  if (iconOnly) {
    return (
      <ActionButton
        variant="secondary"
        iconOnly
        className={className}
        disabled={disabled}
        aria-label={label}
        onClick={handleCopy}
      >
        {copied ? (
          <Check className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Copy className="h-5 w-5" aria-hidden="true" />
        )}
      </ActionButton>
    );
  }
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

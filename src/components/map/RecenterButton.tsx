import { LocateFixed } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';

export function RecenterButton({
  onClick,
  floating = false,
}: {
  onClick: () => void;
  floating?: boolean;
}) {
  return (
    <ActionButton
      variant="outline"
      size="icon"
      aria-label="Re-center Ship"
      className={floating ? FLOATING_SURFACE_CLASS : undefined}
      onClick={onClick}
    >
      <LocateFixed aria-hidden className="size-5" />
    </ActionButton>
  );
}

import { LocateFixed } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';

export function RecenterButton({ onClick }: { onClick: () => void }) {
  return (
    <ActionButton variant="outline" size="icon" aria-label="Re-center Ship" onClick={onClick}>
      <LocateFixed aria-hidden className="size-5" />
    </ActionButton>
  );
}

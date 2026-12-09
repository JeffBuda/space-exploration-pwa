import { cn } from '@/lib/utils';
import { ActionButton } from '@/components/elements/ActionButton';

export function RecenterButton({ onClick }: { onClick: () => void }) {
  return (
    <ActionButton
      variant="secondary"
      onClick={onClick}
      className={cn(
        'absolute right-3 bottom-3 z-20 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground shadow-lg transition-opacity active:opacity-80',
        'xl:right-2 xl:bottom-2 xl:rounded-lg xl:px-2.5 xl:shadow-md xl:hover:border-primary/60 xl:hover:bg-secondary/80 xl:focus-visible:ring-2 xl:focus-visible:ring-ring xl:focus-visible:outline-hidden'
      )}
    >
      Re-center Ship
    </ActionButton>
  );
}

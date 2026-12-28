import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { usePwaUpdate } from '@/hooks/usePwaUpdate';
import type { PwaUpdateStore } from '@/lib/pwaUpdateStore';
import { cn } from '@/lib/utils';

export interface PwaUpdateBannerProps {
  onReload: () => void;
  onDismiss: () => void;
  /** Reload was tapped: the button says so and waits, instead of looking like nothing happened. */
  applying?: boolean;
}

/**
 * Non-modal "new version ready" banner. It never blocks the game (timers keep running);
 * the player picks when to reload, and the saved run in IndexedDB survives the reload.
 */
export function PwaUpdateBanner({ onReload, onDismiss, applying = false }: PwaUpdateBannerProps) {
  return (
    <div
      role="status"
      data-testid="pwa-update-banner"
      className="fixed inset-x-3 z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-lg"
      style={{ top: 'calc(var(--sat) + 0.5rem)' }}
    >
      <StatusBadge tone="success">Update</StatusBadge>
      <p className="min-w-0 flex-1 text-xs text-foreground">
        A new version is ready. Reloading keeps your saved run.
      </p>
      <ActionButton variant="default" size="sm" disabled={applying} onClick={onReload}>
        {applying ? 'Updating…' : 'Reload'}
      </ActionButton>
      <ActionButton size="sm" variant="ghost" onClick={onDismiss}>
        Later
      </ActionButton>
    </div>
  );
}

/** Shows the banner only while a service worker update is waiting. */
export function PwaUpdatePrompt({ store }: { store?: PwaUpdateStore }) {
  const { updateReady, applying, applyUpdate, dismiss } = usePwaUpdate(store);
  if (!updateReady) return null;
  return <PwaUpdateBanner onReload={applyUpdate} onDismiss={dismiss} applying={applying} />;
}

export interface UpdateStatusLineProps {
  /** Names the line for a screen reader, since a page can hold more than one. */
  readonly label: string;
  /** What to say now; empty keeps the line silent but in place, so the next change is announced. */
  readonly message: string;
}

/** One line of update status text that screen readers announce when it changes. */
export function UpdateStatusLine({ label, message }: UpdateStatusLineProps) {
  return (
    <p
      role="status"
      aria-label={label}
      className={cn('text-label text-muted-foreground', !message && 'sr-only')}
    >
      {message}
    </p>
  );
}

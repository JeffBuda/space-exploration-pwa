import { ActionButton } from '@/components/elements/ActionButton';
import type { IdeElement } from './element';

interface NoticeBarProps {
  readonly notices: readonly string[];
  readonly onDismiss: () => void;
}

export function NoticeBar({ notices, onDismiss }: NoticeBarProps): IdeElement | null {
  if (notices.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
      <p role="status" className="text-sm">
        {notices.join(' ')}
      </p>
      <ActionButton variant="ghost" size="sm" onClick={onDismiss}>
        Dismiss
      </ActionButton>
    </div>
  );
}

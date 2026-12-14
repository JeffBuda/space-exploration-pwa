import { Fragment, type MouseEvent } from 'react';
import { Map } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { CopilotMessage, ConfirmationStatus } from '@/lib/copilotSession';
import type { CopilotCard } from '@/lib/copilotTypes';
import { cn } from '@/lib/utils';

/** Render `**bold**` spans from the StarBot's plain-text replies. */
function Emphasis({ text }: { text: string }) {
  return (
    <>
      {text.split('**').map((part, index) => (
        <Fragment key={index}>{index % 2 === 1 ? <strong>{part}</strong> : part}</Fragment>
      ))}
    </>
  );
}

function TelemetryCard({ card }: { card: CopilotCard }) {
  return (
    <section
      aria-label={`${card.title} telemetry`}
      className="mt-2 rounded-md border border-border bg-background/60 p-2"
    >
      <p className="mb-1 text-xs font-semibold text-primary">{card.title}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-label">
        {card.rows.map((row) => (
          <Fragment key={row.label}>
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="font-medium text-foreground">{row.value}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  );
}

const STATUS_BADGES: Readonly<
  Partial<Record<ConfirmationStatus, { label: string; tone: StatusTone }>>
> = {
  confirmed: { label: 'Confirmed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  replaced: { label: 'Replaced', tone: 'neutral' },
  blocked: { label: 'Blocked', tone: 'caution' },
};

function ProposalActions({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="mt-2 flex gap-2">
      <ActionButton
        variant="default"
        size="sm"
        className="min-h-[44px] min-w-[88px]"
        onClick={onConfirm}
      >
        Confirm
      </ActionButton>
      <ActionButton
        size="sm"
        variant="outline"
        className="min-h-[44px] min-w-[88px]"
        onClick={onCancel}
      >
        Cancel
      </ActionButton>
    </div>
  );
}

/** Swallow `mousedown` so tapping a chip never blurs the chat input (see ChatTab). */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** Tappable phrases under a help reply: sending one runs it like typed text. */
function QuickPrompts({
  prompts,
  onQuickPrompt,
}: {
  prompts: readonly string[];
  onQuickPrompt: (text: string) => void;
}) {
  return (
    <div aria-label="Quick prompts" className="mt-2 flex flex-wrap gap-2">
      {prompts.map((prompt) => (
        <ActionButton
          key={prompt}
          size="sm"
          variant="outline"
          className="min-h-[44px] shrink-0"
          onMouseDown={keepFocus}
          onClick={() => onQuickPrompt(prompt)}
        >
          {prompt}
        </ActionButton>
      ))}
    </div>
  );
}

interface ChatBubbleProps {
  message: CopilotMessage;
  /** True while this message's proposal awaits Confirm / Cancel. */
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onViewOnMap: () => void;
  /** Sends a quick-prompt chip as if typed. Absent in standalone renders. */
  onQuickPrompt?: (text: string) => void;
}

/** One chat bubble: the player's text, or a StarBot reply with its card, buttons and chips. */
export function ChatBubble({
  message,
  pending,
  onConfirm,
  onCancel,
  onViewOnMap,
  onQuickPrompt,
}: ChatBubbleProps) {
  const isUser = message.role === 'user';
  const badge = STATUS_BADGES[message.confirmation];
  return (
    <div
      data-testid={isUser ? 'chat-bubble-user' : 'chat-bubble-copilot'}
      className={cn(
        'max-w-[88%] rounded-lg border p-2 text-sm whitespace-pre-line',
        isUser
          ? 'ml-auto border-primary/40 bg-primary/15 text-foreground'
          : 'mr-auto border-border bg-card text-foreground'
      )}
    >
      <Emphasis text={message.text} />
      {message.card ? <TelemetryCard card={message.card} /> : null}
      {message.quickPrompts !== undefined && onQuickPrompt !== undefined ? (
        <QuickPrompts prompts={message.quickPrompts} onQuickPrompt={onQuickPrompt} />
      ) : null}
      {pending ? <ProposalActions onConfirm={onConfirm} onCancel={onCancel} /> : null}
      {message.viewOnMap ? (
        <ActionButton
          size="sm"
          variant="outline"
          className="mt-2 min-h-[44px]"
          onClick={onViewOnMap}
        >
          <Map className="mr-1 h-4 w-4" aria-hidden="true" />
          View on Map
        </ActionButton>
      ) : null}
      {badge && !pending ? (
        <StatusBadge tone={badge.tone} compact className="mt-1 ml-1">
          {badge.label}
        </StatusBadge>
      ) : null}
    </div>
  );
}

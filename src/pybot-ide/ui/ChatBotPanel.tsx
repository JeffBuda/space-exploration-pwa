import { ActionButton } from '@/components/elements/ActionButton';
import { SearchField } from '@/components/elements/InputControls';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { CopilotMessage, CopilotSession } from '@/lib/copilotSession';
import type { IdeElement } from './element';

interface ChatBotPanelProps {
  readonly chat: CopilotSession;
  readonly draft: string;
  readonly gamePhase: string;
  readonly onDraftChange: (draft: string) => void;
  readonly onSend: () => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function ChatBubble({ message }: { readonly message: CopilotMessage }): IdeElement {
  const isUser = message.role === 'user';
  return (
    <li
      className={
        isUser
          ? 'self-end rounded-md bg-primary/15 px-2 py-1 text-xs text-foreground'
          : 'self-start rounded-md bg-muted/60 px-2 py-1 text-xs text-foreground'
      }
    >
      <p className="whitespace-pre-wrap">{message.text}</p>
      {message.card === undefined ? null : (
        <dl className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 border-t border-border/60 pt-1 text-[11px]">
          {message.card.rows.map((row) => (
            <div key={`${row.label}:${row.value}`} className="contents">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="font-mono">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

function PendingBar({
  summary,
  onConfirm,
  onCancel,
}: {
  readonly summary: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}): IdeElement {
  return (
    <div
      role="group"
      aria-label="Pending confirmation"
      className="flex flex-wrap items-center justify-between gap-2 rounded border border-warning/50 bg-warning/10 p-2 text-xs"
    >
      <span className="font-medium">{summary}</span>
      <div className="flex items-center gap-1.5">
        <ActionButton variant="default" size="sm" onClick={onConfirm}>
          Confirm
        </ActionButton>
        <ActionButton variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </ActionButton>
      </div>
    </div>
  );
}

function ChatTranscript({
  messages,
}: {
  readonly messages: readonly CopilotMessage[];
}): IdeElement {
  return (
    <div
      role="log"
      aria-label="Chat transcript"
      className="max-h-36 min-h-16 overflow-auto rounded bg-muted/20 p-2"
    >
      {messages.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Run StarBot commands against the integrated engine (e.g. status, probes, market).
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {messages.map((message) => (
            <ChatBubble key={message.id} message={message} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ChatInputRow({
  draft,
  onDraftChange,
  onSend,
}: {
  readonly draft: string;
  readonly onDraftChange: (draft: string) => void;
  readonly onSend: () => void;
}): IdeElement {
  return (
    <div className="flex items-center gap-1.5">
      <SearchField
        value={draft}
        onChange={onDraftChange}
        clearable={false}
        type="text"
        ariaLabel="StarBot command"
        placeholder="StarBot command (status, probes, market…)"
        className="flex-1"
        inputProps={{
          onKeyDown: (event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onSend();
            }
          },
        }}
      />
      <ActionButton variant="secondary" size="sm" onClick={onSend}>
        Send
      </ActionButton>
    </div>
  );
}

export function ChatBotPanel({
  chat,
  draft,
  gamePhase,
  onDraftChange,
  onSend,
  onConfirm,
  onCancel,
}: ChatBotPanelProps): IdeElement {
  return (
    <section
      aria-label="StarBot Chat"
      className="flex flex-col gap-2 rounded-md border border-border p-2 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold">StarBot Chat</h2>
        <StatusBadge tone="neutral" compact>
          {gamePhase}
        </StatusBadge>
      </div>
      <ChatTranscript messages={chat.messages} />
      {chat.pending === null ? null : (
        <PendingBar summary={chat.pending.summary} onConfirm={onConfirm} onCancel={onCancel} />
      )}
      <ChatInputRow draft={draft} onDraftChange={onDraftChange} onSend={onSend} />
    </section>
  );
}

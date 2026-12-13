/**
 * Commands offered by the chat input's suggestion strip — the web-side stand-in for the
 * iOS keyboard accessory bar, which web content cannot populate. Pure UI text: every
 * suggestion is still parsed and confirmed by the normal Co-Pilot session, so offering a
 * phrase here can never actuate anything the free-text parser would not.
 *
 * A suggestion containing a `<placeholder>` is a *completion*: tapping it inserts the text
 * and pre-selects the placeholder for typing over. Any other suggestion is complete, so
 * tapping it sends immediately.
 */
export interface CopilotSuggestion {
  readonly text: string;
  /** True when `text` needs an argument filled in before it can be sent. */
  readonly completion: boolean;
}

/** One-tap starters for an empty draft: read-only reports plus the advice question. */
const STARTERS: readonly string[] = ['status', 'where', 'cargo', 'what should I do next', 'help'];

/** While a proposal awaits confirmation, yes/no are the only useful one-tap commands. */
const CONFIRM_REPLIES: readonly string[] = ['yes', 'no'];

/**
 * Canonical phrases (the same wording `help` lists) offered as the draft grows. A phrase is
 * suggested only while it still extends what has been typed, so the strip disappears — and
 * hands its height back to the chat feed — as soon as the player is typing a free argument
 * such as a system name.
 */
const COMPLETIONS: readonly string[] = [
  'select <system>',
  'sell 3 <element>',
  'deselect <system>',
  'save route',
  'clear route',
  'tell me about <system>',
  'status',
  'where',
  'cargo',
  'probes',
  'energy',
  'codex',
  'goals',
  'warp',
  'abort',
  'scan',
  'orbit <body>',
  'land',
  'takeoff',
  'mine <element>',
  "what's here",
  'what can I mine here',
  'what should I do next',
  'port',
  'market',
  'buy 3 <element>',
  'buy 2 recon probes',
  'buy 2 survey probes',
  'list contracts',
  'show my contracts',
  'sort contracts by payout',
  'accept contract 1',
  'complete delivery',
  'probe recon NE',
  'probe survey NE',
  'copy chat log',
  'export --file',
  'undo',
  'undock',
  'wait for energy',
  'help',
  'help navigation',
  'help mining',
  'help market',
  'help probes',
  'help contracts',
  'help all',
];

const MAX_SUGGESTIONS = 8;

function toSuggestion(text: string): CopilotSuggestion {
  return { text, completion: text.includes('<') };
}

/** Suggestions for the current draft; empty when nothing prefix-matches. */
export function copilotSuggestions(
  draft: string,
  options: { readonly pending: boolean }
): readonly CopilotSuggestion[] {
  const prefix = draft.trim().toLowerCase();
  if (options.pending) {
    return CONFIRM_REPLIES.filter((reply) => reply.startsWith(prefix) && reply !== prefix).map(
      toSuggestion
    );
  }
  if (prefix === '') return STARTERS.map(toSuggestion);
  return COMPLETIONS.filter((text) => {
    const lowered = text.toLowerCase();
    return lowered.startsWith(prefix) && lowered !== prefix;
  })
    .sort((a, b) => a.length - b.length)
    .slice(0, MAX_SUGGESTIONS)
    .map(toSuggestion);
}

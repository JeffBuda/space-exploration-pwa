import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';
import { useReducer } from 'react';
import { ChatTab } from '@/components/layout/drawer/ChatTab';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { useCopilotSession } from '@/hooks/useCopilotSession';
import type { CopilotMessage } from '@/lib/copilotSession';
import { gameReducer } from '@/game/gameReducer';
import { useDemoVoiceOutput } from './useDemoVoiceOutput';

const meta: Meta<typeof ChatTab> = {
  title: '02-Bottom-Drawer/ChatTab',
  component: ChatTab,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof ChatTab>;

/** A half-height drawer panel at 390px wide, like the open StarBot tab. */
function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex h-[420px] w-full max-w-[390px] flex-col border border-border bg-background">
      {children}
    </div>
  );
}

/** Opens the de-emphasized text fallback when the browser supports Web Speech (voice-first default). */
async function openKeyboardFallback(canvasElement: HTMLElement): Promise<void> {
  const toggle = within(canvasElement).queryByRole('button', { name: 'Type instead' });
  if (toggle) await userEvent.click(toggle);
}

interface FakeResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): { transcript: string };
  readonly 0: { transcript: string };
}

/** Fake Web Speech recognition: emits one interim result as soon as it starts. */
class FakeSpeechRecognition {
  lang = '';
  interimResults = false;
  continuous = true;
  maxAlternatives = 0;
  onstart: (() => void) | null = null;
  onresult:
    | ((event: {
        resultIndex: number;
        results: { length: number; item(index: number): FakeResult; 0: FakeResult };
      }) => void)
    | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;

  start(): void {
    this.onstart?.();
    const alternative = { transcript: 'what should I do' };
    const result: FakeResult = {
      isFinal: false,
      length: 1,
      item: () => alternative,
      0: alternative,
    };
    this.onresult?.({ resultIndex: 0, results: { length: 1, item: () => result, 0: result } });
  }
  stop(): void {
    this.onend?.();
  }
  abort(): void {}
}

// Storybook-only: deterministically offer the fake recognition so every ChatTab
// story renders the voice-first composer, whatever the storybook browser supports.
if (typeof window !== 'undefined') {
  (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = FakeSpeechRecognition;
}

function message(
  id: number,
  role: CopilotMessage['role'],
  text: string,
  extra: Partial<CopilotMessage> = {}
): CopilotMessage {
  return {
    id,
    role,
    text,
    timestampMs: 1_700_000_000_000 + id * 1000,
    gamePhase: 'STAR_SYSTEM_HUB',
    locationId: 'sol',
    confirmation: 'none',
    ...extra,
  };
}

export const Empty: Story = {
  name: 'Empty session',
  parameters: {
    docs: {
      description: {
        story:
          'Voice-first composer: where the browser supports Web Speech the big primary ' +
          'button is `Tap to Speak` and the text field stays unmounted behind `Type`, so ' +
          'voice use never pops the soft keyboard. The strip above the composer offers ' +
          'one-tap starters (`status`, `where`, `cargo`, `what should I do next`, `help`). ' +
          'In a browser without Web Speech the text bar shows directly, with a note saying ' +
          'voice is unavailable. Expanding `Type` shows the 16px field whose placeholder ' +
          '(`Type a command… try "help"`) is the zero-height hint.',
      },
    },
  },
  render: () => (
    <Panel>
      <ChatTab />
    </Panel>
  ),
};

export const VoiceListening: Story = {
  name: 'Voice: listening with live interim transcript',
  parameters: {
    docs: {
      description: {
        story:
          'A fake `SpeechRecognition` emits an interim result on start: the button flips to ' +
          '`Listening… Tap to Stop` (pressed state announced), and the polite live region ' +
          'above the bar shows the interim words as they are heard. The final transcript ' +
          'would submit through the same `onSend` as typed text, confirmation gates included.',
      },
    },
  },
  render: () => (
    <Panel>
      <ChatTab messages={[message(0, 'copilot', 'Ship status: …')]} />
    </Panel>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Tap to speak to StarBot' }));
    await expect(canvas.getByRole('button', { name: 'Stop listening' })).toBeInTheDocument();
    await expect(canvas.getByRole('status')).toHaveTextContent('Listening… “what should I do”');
  },
};

export const KeyboardFallbackExpanded: Story = {
  name: 'Voice: keyboard fallback expanded',
  parameters: {
    docs: {
      description: {
        story:
          'Tapping `Type instead` expands the de-emphasized text composer and focuses the ' +
          'field; the `Voice` toggle switches back to the mic bar. Unsupported browsers and ' +
          'denied microphone permission land here automatically, with an explanatory note.',
      },
    },
  },
  render: () => (
    <Panel>
      <ChatTab messages={[message(0, 'copilot', 'Ship status: …')]} />
    </Panel>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openKeyboardFallback(canvasElement);
    await expect(canvas.getByRole('textbox', { name: 'Message to StarBot' })).toBeInTheDocument();
  },
};

export const PendingConfirmation: Story = {
  name: 'Pending confirmation',
  parameters: {
    docs: {
      description: {
        story:
          'While a proposal awaits confirmation the strip collapses to `yes` / `no` (above ' +
          'either composer) and, in the expanded text bar, the placeholder switches to ' +
          '`Say "yes" to confirm…`. Speaking “yes” submits through the same gate.',
      },
    },
  },
  render: () => (
    <Panel>
      <ChatTab
        messages={[
          message(0, 'user', 'Hey there! Could you please select the Kepler-186 system for me?'),
          message(
            1,
            'copilot',
            'I understood: **Plot route to Kepler-186 — 2 hops, 14 EN**. Proceed?',
            { confirmation: 'pending' }
          ),
        ]}
        pendingMessageId={1}
      />
    </Panel>
  ),
};

/** Types the prefix "sel": the strip swaps the starters for verb completions. */
export const TypingCompletion: Story = {
  name: 'Suggestion strip: typing a verb prefix',
  parameters: {
    docs: {
      description: {
        story:
          'As soon as the player types, the placeholder disappears and the strip offers ' +
          'completions for the canonical phrases (`select <system>`, `sell 3 <element>`). ' +
          'Typing free text such as a system name matches nothing and the strip unmounts, ' +
          'handing its height back to the feed.',
      },
    },
  },
  render: () => (
    <Panel>
      <ChatTab messages={[message(0, 'user', 'status'), message(1, 'copilot', 'Ship status: …')]} />
    </Panel>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openKeyboardFallback(canvasElement);
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message to StarBot' }), 'sel');
    await expect(canvas.getByRole('button', { name: 'select <system>' })).toBeInTheDocument();
  },
};

/** Tapping a `<placeholder>` completion inserts it and pre-selects the argument. */
export const InsertedCompletion: Story = {
  name: 'Suggestion strip: completion inserted',
  parameters: {
    docs: {
      description: {
        story:
          'Tapping `select <system>` inserts the phrase without sending it and pre-selects ' +
          '`<system>`, so the next keystrokes replace the argument in place. The strip tap ' +
          'never blurs the input, so an open iOS keyboard stays open.',
      },
    },
  },
  render: () => (
    <Panel>
      <ChatTab messages={[message(0, 'user', 'status'), message(1, 'copilot', 'Ship status: …')]} />
    </Panel>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openKeyboardFallback(canvasElement);
    const input = canvas.getByRole('textbox', { name: 'Message to StarBot' });
    await userEvent.type(input, 'sel');
    await userEvent.click(canvas.getByRole('button', { name: 'select <system>' }));
    await expect(input).toHaveValue('select <system>');
    if (input instanceof HTMLInputElement) {
      await expect(input.selectionStart).toBe('select '.length);
      await expect(input.selectionEnd).toBe('select <system>'.length);
    }
  },
};

export const RouteReply: Story = {
  name: 'Route reply',
  render: () => (
    <Panel>
      <ChatTab
        messages={[
          message(0, 'user', 'select kepler'),
          message(
            1,
            'copilot',
            'I understood: **Plot route to Kepler-186 — 2 hops, 14 EN**. Proceed?',
            {
              confirmation: 'confirmed',
            }
          ),
          message(2, 'user', 'yes'),
          message(
            3,
            'copilot',
            'Route plotted to Kepler-186.\n1. Sol → Hawking · 3.1 LY · 7 EN · 3m\n2. Hawking → Kepler-186 · 3.0 LY · 7 EN · 3m\nTotal: 2 hops · 6.1 LY · 14 EN · 6m\nYou have 80 EN — enough.'
          ),
        ]}
      />
    </Panel>
  ),
};

export const TelemetryCard: Story = {
  name: 'Telemetry card reply',
  render: () => (
    <Panel>
      <ChatTab
        messages={[
          message(0, 'user', 'tell me about kepler'),
          message(1, 'copilot', 'Telemetry for Kepler-186:', {
            card: {
              title: 'Kepler-186',
              rows: [
                { label: 'Spaceport', value: 'Yes' },
                { label: 'Frontier', value: 'No' },
                { label: 'Bodies', value: '5' },
                { label: 'From here', value: '2 hops, 14 EN · 6.1 LY' },
              ],
            },
          }),
        ]}
      />
    </Panel>
  ),
};

function startState(): GameState {
  return { ...createInitialGameState('story-seed'), gamePhase: 'STAR_SYSTEM_HUB' };
}

/** Live demo: the real parser, confirmation gate and reducer drive the chat. */
function LiveCoPilot() {
  const [state, dispatch] = useReducer(gameReducer, undefined, startState);
  const chat = useCopilotSession(state, dispatch);
  return (
    <Panel>
      <ChatTab {...chat} />
    </Panel>
  );
}

export const Live: Story = {
  name: 'Live (real engine)',
  render: () => <LiveCoPilot />,
};

/** Live: `help` answers phase-scoped with tappable chips; one tap drills down. */
export const HelpQuickPrompts: Story = {
  name: 'Help quick prompts (live)',
  render: () => <LiveCoPilot />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openKeyboardFallback(canvasElement);
    const input = canvas.getByRole('textbox', { name: 'Message to StarBot' });
    await userEvent.type(input, 'help{Enter}');
    await expect(canvas.getByRole('button', { name: 'help navigation' })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'help navigation' }));
    await expect(canvas.getByText(/Navigation:/)).toBeInTheDocument();
  },
};

function SpeakerComposer({ enabled, speaking }: { enabled?: boolean; speaking?: boolean }) {
  const voiceOutput = useDemoVoiceOutput({ enabled, speaking });
  return (
    <Panel>
      <ChatTab
        messages={[message(0, 'copilot', 'Ship status: all systems nominal.')]}
        voiceOutput={voiceOutput}
      />
    </Panel>
  );
}

export const SpokenRepliesSwitch: Story = {
  name: 'Spoken replies: speaker switch',
  parameters: {
    docs: {
      description: {
        story:
          'The speaker button beside `Type` turns spoken replies on and off: outlined while ' +
          'StarBot is silent, filled and pressed while it reads each reply aloud. The same ' +
          'switch sits in the text composer. Voice, rate and pitch live in Game ▸ StarBot Options.',
      },
    },
  },
  render: () => <SpeakerComposer />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const speaker = canvas.getByRole('button', { name: 'Speak StarBot replies' });
    await expect(speaker).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(speaker);
    await expect(speaker).toHaveAttribute('aria-pressed', 'true');
  },
};

export const SpokenRepliesSpeaking: Story = {
  name: 'Spoken replies: speaking, with Stop',
  parameters: {
    docs: {
      description: {
        story:
          'While a reply is being read aloud a `Stop` button joins the switch, so a long answer ' +
          'can be cut short without turning spoken replies off.',
      },
    },
  },
  render: () => <SpeakerComposer enabled speaking />,
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('button', { name: 'Stop speaking' })
    ).toBeInTheDocument();
  },
};

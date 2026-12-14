import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';
import { useReducer } from 'react';
import { ChatTab } from '@/components/layout/drawer/ChatTab';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { useCopilotSession } from '@/hooks/useCopilotSession';
import type { CopilotMessage } from '@/lib/copilotSession';
import { gameReducer } from '@/game/gameReducer';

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
          'Empty draft: the placeholder (`Type a command… try "help"`) is the zero-height hint, ' +
          'and the strip above the input offers one-tap starters (`status`, `where`, `cargo`, ' +
          '`what should I do next`, `help`).',
      },
    },
  },
  render: () => (
    <Panel>
      <ChatTab />
    </Panel>
  ),
};

export const PendingConfirmation: Story = {
  name: 'Pending confirmation',
  parameters: {
    docs: {
      description: {
        story:
          'While a proposal awaits confirmation the strip collapses to `yes` / `no` and the ' +
          'placeholder switches to `Say "yes" to confirm…`.',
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

export const ViewOnMapReply: Story = {
  name: 'Route reply with [View on Map]',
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
            'Route plotted to Kepler-186.\n1. Sol → Hawking · 3.1 LY · 7 EN · 3m\n2. Hawking → Kepler-186 · 3.0 LY · 7 EN · 3m\nTotal: 2 hops · 6.1 LY · 14 EN · 6m\nYou have 80 EN — enough.',
            { viewOnMap: true }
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
            viewOnMap: true,
            card: {
              title: 'Kepler-186',
              rows: [
                { label: 'Safety', value: 'Safe' },
                { label: 'Spaceport', value: 'Yes' },
                { label: 'Frontier', value: 'No' },
                { label: 'Bodies', value: '5' },
                { label: 'Spectral hints', value: 'Fe, C, H' },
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
      <ChatTab {...chat} onViewOnMap={() => {}} />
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
    const input = canvas.getByRole('textbox', { name: 'Message to StarBot' });
    await userEvent.type(input, 'help{Enter}');
    await expect(canvas.getByRole('button', { name: 'help navigation' })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'help navigation' }));
    await expect(canvas.getByText(/Navigation:/)).toBeInTheDocument();
  },
};

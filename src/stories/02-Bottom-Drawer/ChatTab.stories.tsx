import type { Meta, StoryObj } from '@storybook/react';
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
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone14' } },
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
  render: () => (
    <Panel>
      <ChatTab />
    </Panel>
  ),
};

export const PendingConfirmation: Story = {
  name: 'Pending confirmation',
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

import type { Meta, StoryObj } from '@storybook/react';
import { ActionButton } from '@/components/elements/ActionButton';
import { FullscreenStage } from '@/components/layout/FullscreenStage';
import { Screen } from '@/components/layout/Screen';

const meta: Meta<typeof FullscreenStage> = {
  title: '01-Screens/FullscreenStage',
  component: FullscreenStage,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**FullscreenStage**: the body of a chromeless screen. A phone-width column centered across the viewport, the content centered in the height above an optional dock, and no text selection, touch callout or double-tap zoom, so rapid taps stay taps. Every minigame stage (Instructions, Playing, Results) renders in it.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof FullscreenStage>;

function Block({ label }: { readonly label: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-6 text-center text-card-foreground">
      {label}
    </div>
  );
}

export const Playing: Story = {
  render: () => (
    <Screen chrome="none">
      <FullscreenStage>
        <Block label="Play surface, centered in the viewport" />
      </FullscreenStage>
    </Screen>
  ),
};

export const WithDock: Story = {
  render: () => (
    <Screen chrome="none">
      <FullscreenStage
        dock={
          <ActionButton variant="default" className="min-h-[48px] w-full">
            Continue
          </ActionButton>
        }
      >
        <Block label="Instructions or Results, centered above the dock" />
      </FullscreenStage>
    </Screen>
  ),
};

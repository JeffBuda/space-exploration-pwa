import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';
import { StarbotOptionsTab } from '@/components/layout/drawer/StarbotOptionsTab';
import { useDemoVoiceOutput } from './useDemoVoiceOutput';

const meta: Meta<typeof StarbotOptionsTab> = {
  title: '02-Bottom-Drawer/StarbotOptionsTab',
  component: StarbotOptionsTab,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof StarbotOptionsTab>;

/** The Game tab's StarBot Options sub-tab at 390px wide, like the open phone drawer. */
function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto h-[640px] w-full max-w-[390px] overflow-y-auto border border-border bg-background">
      {children}
    </div>
  );
}

function Demo({ enabled = false }: { enabled?: boolean }) {
  const voice = useDemoVoiceOutput({ enabled });
  return (
    <Panel>
      <StarbotOptionsTab voice={voice} />
    </Panel>
  );
}

export const VoiceRepliesOff: Story = {
  name: 'Voice replies off',
  parameters: {
    docs: {
      description: {
        story:
          'The default: StarBot stays silent. The voice, rate and pitch can still be chosen ' +
          'and tried with `Test voice` before turning the switch on.',
      },
    },
  },
  render: () => <Demo />,
};

export const VoiceRepliesOn: Story = {
  name: 'Voice replies on',
  render: () => <Demo enabled />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('switch', { name: 'Speak StarBot replies' })).toBeChecked();
  },
};

export const ChooseVoiceRateAndPitch: Story = {
  name: 'Choose a voice, rate and pitch',
  parameters: {
    docs: {
      description: {
        story:
          'The voice list leads with Automatic, named for the voice the device would pick, ' +
          'then every English voice best first. The step buttons nudge rate and pitch by 0.05.',
      },
    },
  },
  render: () => <Demo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'StarBot voice' }),
      'demo:daniel'
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Increase Rate' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Decrease Pitch' }));
    await expect(canvas.getByRole('combobox', { name: 'StarBot voice' })).toHaveValue(
      'demo:daniel'
    );
    await expect(canvas.getByRole('slider', { name: 'Rate' })).toHaveValue('1.05');
    await expect(canvas.getByRole('slider', { name: 'Pitch' })).toHaveValue('0.95');
  },
};

function UnsupportedDemo() {
  const voice = useDemoVoiceOutput({ supported: false });
  return (
    <Panel>
      <StarbotOptionsTab voice={voice} />
    </Panel>
  );
}

export const SpeechUnavailable: Story = {
  name: 'Browser cannot speak',
  render: () => <UnsupportedDemo />,
};

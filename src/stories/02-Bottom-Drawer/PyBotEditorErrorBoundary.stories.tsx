import type { Meta, StoryObj } from '@storybook/react';
import { PyBotEditorErrorFallback } from '@/components/layout/drawer/PyBotEditorErrorBoundary';

const meta: Meta<typeof PyBotEditorErrorFallback> = {
  title: '02-Bottom-Drawer/PyBotEditorErrorFallback',
  component: PyBotEditorErrorFallback,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    viewport: { defaultViewport: 'iphone15' },
  },
};

export default meta;
type Story = StoryObj<typeof PyBotEditorErrorFallback>;

export const EditorCrashRecovery: Story = {
  args: {
    label: 'Python Code Editor',
    message: 'Failed to initialize CodeMirror view',
    onRetry: () => console.log('Retry editor'),
  },
  parameters: {
    docs: {
      description: {
        story:
          '**PyBotEditorErrorFallback**: shown inline inside the AutoPylot drawer tab when the Python code editor throws, allowing the player to retry the editor without interrupting the rest of the game.',
      },
    },
  },
};

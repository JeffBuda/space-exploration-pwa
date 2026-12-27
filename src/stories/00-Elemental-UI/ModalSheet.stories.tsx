import type { Meta, StoryObj } from '@storybook/react';
import { AlertTriangle } from 'lucide-react';
import { ModalSheet } from '@/components/elements/ModalSheet';

const meta: Meta<typeof ModalSheet> = {
  title: '00-Elemental-UI/ModalSheet',
  component: ModalSheet,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**ModalSheet**: Elemental modal/sheet using shadcn/ui Dialog (@radix-ui/react-dialog). Open/closed states, scrollable body content, primary/secondary footer actions, and non-modal vs. explicit-dismiss behavior. No native alert/confirm/prompt dialogs. Neutral Primary Action / Secondary Action labels per Section 1.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ModalSheet>;

export const _01_StandardModal: Story = {
  name: '01_StandardModal',
  render: () => (
    <div className="w-full space-y-4 p-4">
      <p className="text-sm text-secondary-foreground/60">Body content area.</p>
      <div className="h-48 rounded-lg border bg-card p-4">
        <p className="text-[10px] text-muted-foreground">Block 1</p>
        <p className="text-[10px] text-muted-foreground">Block 2</p>
        <p className="text-[10px] text-muted-foreground">Block 3</p>
        <p className="text-[10px] text-muted-foreground">Block 4</p>
        <p className="text-[10px] text-muted-foreground">Block 5</p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className="flex min-h-[44px] flex-1 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          <span>Primary Action</span>
        </button>
        <button
          type="button"
          className="flex min-h-[44px] flex-1 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-secondary-foreground"
        >
          <span>Secondary Action</span>
        </button>
      </div>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ModalSheet** standard modal: open/closed via Dialog, scrollable body (h-48 with overflow-y-auto), primary/secondary footer actions. Neutral labels.',
      },
    },
  },
};

export const _02_ExplicitDismiss: Story = {
  name: '02_ExplicitDismiss',
  render: () => (
    <ModalSheet
      open
      explicitDismiss
      title="Confirm"
      description="This dialog requires an explicit action to close."
      primaryActionLabel="Confirm"
      onPrimaryAction={() => {}}
      secondaryActionLabel="Cancel"
      onSecondaryAction={() => {}}
      className="w-full"
    >
      <p className="text-[10px] text-muted-foreground">Confirm or cancel before closing.</p>
    </ModalSheet>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ModalSheet** explicit-dismiss mode: requires primary/secondary actions to close; no default close affordance. Used for destructive confirmations.',
      },
    },
  },
};

export const _03_Alert: Story = {
  name: '03_Alert',
  render: () => (
    <ModalSheet
      open
      title="Warning"
      description="This action cannot be undone."
      primaryActionLabel="Continue"
      onPrimaryAction={() => {}}
      secondaryActionLabel="Keep Safe"
      onSecondaryAction={() => {}}
    >
      <div className="flex items-center gap-2 rounded-lg border bg-card p-3">
        <AlertTriangle aria-hidden className="h-4 w-4 text-warning" />
        <span className="text-[10px] text-muted-foreground">
          This action is destructive and irreversible.
        </span>
      </div>
    </ModalSheet>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ModalSheet** alert-style usage: destructive action confirmation with primary/secondary footer actions.',
      },
    },
  },
};

export const _04_Takeover: Story = {
  name: '04_Takeover',
  render: () => (
    <ModalSheet
      open
      variant="takeover"
      title="New element discovered"
      description="Iron joins your Codex."
      primaryActionLabel="Keep mining"
      onPrimaryAction={() => {}}
      secondaryActionLabel="View Codex"
      onSecondaryAction={() => {}}
    >
      <p className="text-center text-body text-muted-foreground">Reveal content goes here.</p>
    </ModalSheet>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ModalSheet** `variant="takeover"`: fills the screen and centres its content, for a reveal moment such as a first discovery.',
      },
    },
  },
};

export const _05_Centered: Story = {
  name: '05_Centered',
  render: () => (
    <ModalSheet
      open
      variant="centered"
      title="Welcome Back!"
      description="Away for 1h 5m"
      primaryActionLabel="Resume"
      onPrimaryAction={() => {}}
      secondaryActionLabel="Mine Sol b"
      onSecondaryAction={() => {}}
    >
      <p className="text-body text-muted-foreground">Report content goes here.</p>
    </ModalSheet>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ModalSheet** `variant="centered"`: floats mid-screen with a phone gutter, sized to the iOS dynamic viewport (`dvh`), for a report that must stay clear of the browser toolbars.',
      },
    },
  },
};

export const _06_Adaptive: Story = {
  name: '06_Adaptive',
  render: () => (
    <ModalSheet
      open
      variant="adaptive"
      explicitDismiss
      title="Remove the colony on Hertz IV?"
      primaryActionLabel="Remove colony"
      onPrimaryAction={() => {}}
      secondaryActionLabel="Keep it"
      onSecondaryAction={() => {}}
    >
      <p className="text-body text-muted-foreground">Confirmation details go here.</p>
    </ModalSheet>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ModalSheet** `variant="adaptive"`: docks to the bottom edge on a phone (thumb reach, home-indicator padding) and floats centered from the `sm` breakpoint up. Used by the colony confirmations.',
      },
    },
  },
};

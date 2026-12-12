import type { Meta, StoryObj } from '@storybook/react';
import { AlertTriangle } from 'lucide-react';
import { ModalSheet } from '@/components/elements/ModalSheet';

const meta: Meta<typeof ModalSheet> = {
  title: '00-Elemental-UI/ModalSheet',
  component: ModalSheet,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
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

export const _06_Sheet: Story = {
  name: '06_Sheet',
  render: () => (
    <ModalSheet
      open
      variant="sheet"
      title="Departure report"
      description="Fuel spent and distance covered."
      primaryActionLabel="Continue"
      onPrimaryAction={() => {}}
      secondaryActionLabel="Review route"
      onSecondaryAction={() => {}}
    >
      <p className="text-body text-muted-foreground">Report content goes here.</p>
    </ModalSheet>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ModalSheet** `variant="sheet"`: docks to the bottom edge, full width, for a report the player dismisses before flying on.',
      },
    },
  },
};

export const _07_LongContent: Story = {
  name: '07_LongContent',
  render: () => (
    <ModalSheet
      open
      title="Trajectory correction required before departure from this system"
      description="The plotted course passes within interference range of two separate hazard zones, and the navigator requests confirmation before burning drive time on the final approach segment."
      primaryActionLabel="Confirm departure"
      onPrimaryAction={() => {}}
      secondaryActionLabel="Stay and replot"
      onSecondaryAction={() => {}}
    >
      <p className="text-body text-muted-foreground">
        First hazard band crosses the lane at the midpoint waypoint, where sensor ghosts have been
        reported on three consecutive transits by independent traffic.
      </p>
      <p className="text-body text-muted-foreground">
        Second hazard band sits close to the destination approach corridor and narrows the safe
        window considerably if the burn starts late.
      </p>
      <p className="text-body text-muted-foreground">
        Confirming departure accepts both risks as plotted; staying to replot keeps the current
        reserves untouched and opens the route planner again.
      </p>
      <p className="text-body text-muted-foreground">
        The navigator also notes that the marginal course passes a fuel cache of uncertain
        ownership, which the ship would approach with minimal reserves if the first hazard band
        forced the plotted detour.
      </p>
      <p className="text-body text-muted-foreground">
        Traffic control has broadcast two corridor advisories since the plot was filed, neither of
        which changes the geometry of either hazard band, but both narrow the window in which a
        correction burn remains affordable.
      </p>
      <p className="text-body text-muted-foreground">
        A delayed departure shifts the arrival slot into the crossing path of scheduled freight, and
        the harbor master has already warned that priority will pass to any vessel holding a
        confirmed slot before the next window opens.
      </p>
    </ModalSheet>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9; BT-7 stress story): a long title, description, and body that exceed the dialog height. The sheet itself stays inside the viewport and scrolls internally; the primary action stays reachable by scrolling within it.',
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

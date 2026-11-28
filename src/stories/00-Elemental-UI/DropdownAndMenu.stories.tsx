import type { Meta, StoryObj } from '@storybook/react';
import { DropdownAndMenu } from '@/components/elements/DropdownAndMenu';

const meta: Meta<typeof DropdownAndMenu> = {
  title: '00-Elemental-UI/DropdownAndMenu',
  component: DropdownAndMenu,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**DropdownAndMenu**: Elemental dropdown select + overflow menu. Combines shadcn/ui Select (@radix-ui/react-select — single-select, scrollable viewport) with shadcn/ui DropdownMenu (@radix-ui/react-dropdown-menu — items, destructive confirmation, multi-tap reveal). Covers select open/selected/scrollable states, menu items, destructive item confirmation, and multi-tap reveal trigger. No native dialogs used.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof DropdownAndMenu>;

export const _01_SelectAndMenu: Story = {
  name: '01_SelectAndMenu',
  render: () => (
    <div className="space-y-4 p-4">
      <h3 className="text-sm font-semibold text-foreground">Single-Select Dropdown</h3>
      <DropdownAndMenu
        placeholder="Choose an option"
        onSelect={() => {}}
        menuItems={[
          { label: 'Option A', onSelect: () => {} },
          { label: 'Option B', onSelect: () => {} },
          { label: 'Option C', onSelect: () => {} },
        ]}
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Single-select dropdown (shadcn/ui Select) with scrollable viewport. Menu items with neutral Option A/B/C labels. Dropdown trigger shows ChevronDown icon.',
      },
    },
  },
};

export const _02_ActionMenu: Story = {
  name: '02_ActionMenu',
  render: () => (
    <div className="space-y-4 p-4">
      <h3 className="text-sm font-semibold text-foreground">Action / Overflow Menu</h3>
      <DropdownAndMenu
        placeholder="Select"
        onSelect={() => {}}
        menuItems={[
          { label: 'Option A', onSelect: () => {} },
          { label: 'Option B', onSelect: () => {} },
          { label: 'Destructive Action', onSelect: () => {}, destructive: true },
          { label: 'Cancel', onSelect: () => {} },
        ]}
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Action/overflow menu with destructive item confirmation step. Destructive item is visually distinguished; selecting it triggers in-component UI state (no native confirm dialog).',
      },
    },
  },
};

export const _03_MultiTapReveal: Story = {
  name: '03_MultiTapReveal',
  render: () => (
    <div className="space-y-4 p-4">
      <h3 className="text-sm font-semibold text-foreground">Multi-Tap Reveal Trigger</h3>
      <p className="text-[10px] text-muted-foreground">
        Tap the overflow trigger 4x to reveal hidden options. No native dialogs.
      </p>
      <DropdownAndMenu
        placeholder="Select"
        onSelect={() => {}}
        menuItems={[
          { label: 'Visible Option A', onSelect: () => {} },
          { label: 'Visible Option B', onSelect: () => {} },
        ]}
        revealItems={[
          { label: 'Hidden Option 1', onSelect: () => {} },
          { label: 'Hidden Option 2 (Tap twice)', onSelect: () => {} },
        ]}
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Multi-tap reveal trigger: tapping the overflow menu trigger 4 times reveals additional hidden menu items. Demonstrates in-component state without native alert/confirm dialogs.',
      },
    },
  },
};

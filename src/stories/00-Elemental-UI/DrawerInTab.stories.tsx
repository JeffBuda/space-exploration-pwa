import type { Meta, StoryObj } from '@storybook/react';
import { DrawerInTab } from '@/components/elements/DrawerInTab';

const meta: Meta<typeof DrawerInTab> = {
  title: '00-Elemental-UI/DrawerInTab',
  component: DrawerInTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**DrawerInTab**: Elemental pattern composing shadcn/ui Tabs with a Vaul-backed Drawer triggered from inside an active tab panel. Switching tabs cleanly closes any open nested drawer (Radix Tabs unmounts inactive content). Closing the inner drawer preserves the active tab state. Neutral Tab A / Tab B / Tab C labels per Section 1.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof DrawerInTab>;

const demoDrawerContent = (tab: { value: string; label: string; disabled?: boolean }) => (
  <div className="space-y-2">
    <div className="space-y-2 rounded-lg border bg-card p-3">
      <p className="text-[10px] text-secondary-foreground/60">
        Detail content for <span className="font-medium text-foreground">{tab.label}</span>
      </p>
      <div className="flex items-center justify-between py-2">
        <span>Property A</span>
        <span className="font-mono text-sm text-secondary-foreground">Value A</span>
      </div>
      <div className="flex items-center justify-between py-2">
        <span>Property B</span>
        <span className="font-mono text-sm text-secondary-foreground">Value B</span>
      </div>
    </div>
  </div>
);

export const _01_NestedDrawerInTab: Story = {
  name: '01_NestedDrawerInTab',
  render: () => (
    <DrawerInTab
      tabs={[
        { value: 'tab-a', label: 'Tab A' },
        { value: 'tab-b', label: 'Tab B' },
        { value: 'tab-c', label: 'Tab C' },
      ]}
      drawerContent={demoDrawerContent}
      drawerTitle="Detail Sheet"
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Three tabs (Tab A, Tab B, Tab C), each hosting a "View Details" button that opens a Vaul drawer. Switching tabs unmounts the previous tab content, closing its drawer automatically — no orphaned drawers.',
      },
    },
  },
};

export const _02_TabSwitchClosesDrawer: Story = {
  name: '02_TabSwitchClosesDrawer',
  render: () => (
    <DrawerInTab
      tabs={[
        { value: 'tab-a', label: 'Tab A' },
        { value: 'tab-b', label: 'Tab B' },
        { value: 'tab-c', label: 'Tab C' },
      ]}
      drawerContent={demoDrawerContent}
      drawerTitle="Detail Sheet"
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Demonstrates that switching tabs closes any open drawer. The nested drawer lives inside the active tab content (unmounted when inactive).',
      },
    },
  },
};

export const _03_TwoTabLayout: Story = {
  name: '03_TwoTabLayout',
  render: () => (
    <DrawerInTab
      tabs={[
        { value: 'tab-a', label: 'Tab A' },
        { value: 'tab-b', label: 'Tab B' },
      ]}
      drawerContent={demoDrawerContent}
      drawerTitle="Detail Sheet"
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Two-tab layout with nested drawer. Equal-width triggers, same drawer-per-tab pattern.',
      },
    },
  },
};

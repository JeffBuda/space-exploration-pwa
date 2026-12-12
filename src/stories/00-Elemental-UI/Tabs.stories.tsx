import type { Meta, StoryObj } from '@storybook/react';
import { ElementalTabs } from '@/components/elements/Tabs';

const meta: Meta<typeof ElementalTabs> = {
  title: '00-Elemental-UI/Tabs',
  component: ElementalTabs,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**Tabs**: Elemental tab navigation using shadcn/ui Tabs (@radix-ui/react-tabs). 44px minimum touch triggers on a 390px viewport. Covers 2-tab and 4-tab layouts, active indicator state, disabled tab state, and scrollable or equal-width tab bars. Neutral Tab A / Tab B labels per Section 1.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ElementalTabs>;

export const _01_TwoTabs: Story = {
  name: '01_TwoTabs',
  render: () => (
    <div className="p-4">
      <ElementalTabs
        tabs={[
          { value: 'tab-a', label: 'Tab A' },
          { value: 'tab-b', label: 'Tab B' },
        ]}
        defaultValue="tab-a"
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Two-tab layout with active indicator state. 44px min-height touch targets. Scrollable tab bar when viewport narrows to 390px.',
      },
    },
  },
};

export const _02_FourTabs: Story = {
  name: '02_FourTabs',
  render: () => (
    <div className="p-4">
      <ElementalTabs
        tabs={[
          { value: 'tab-a', label: 'Tab A' },
          { value: 'tab-b', label: 'Tab B' },
          { value: 'tab-c', label: 'Tab C' },
          { value: 'tab-d', label: 'Tab D' },
        ]}
        defaultValue="tab-a"
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Four-tab layout: active indicator state and scrolling behavior on narrow 390px viewport.',
      },
    },
  },
};

export const _03_DisabledTab: Story = {
  name: '03_DisabledTab',
  render: () => (
    <div className="p-4">
      <ElementalTabs
        tabs={[
          { value: 'tab-a', label: 'Tab A' },
          { value: 'tab-b', label: 'Tab B' },
          { value: 'tab-c', label: 'Tab C', disabled: true },
          { value: 'tab-d', label: 'Tab D' },
        ]}
        defaultValue="tab-a"
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Disabled tab state: Tab C is non-interactive (pointer-events-none) and visually dimmed. Demonstrates disabled tab in a 4-tab bar.',
      },
    },
  },
};

export const _05_LongLabels: Story = {
  name: '05_LongLabels',
  render: () => (
    <div className="p-4">
      <ElementalTabs
        tabs={[
          { value: 'route', label: 'Route Planner & Course' },
          { value: 'cargo', label: 'Cargo Manifest' },
          { value: 'charts', label: 'Star Charts & Lane Map' },
          { value: 'comms', label: 'Station Comms Log' },
        ]}
        defaultValue="route"
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9; BT-7 stress story): long tab labels whose total width exceeds the phone viewport. The tab bar is an intentional horizontal scroll region; the document itself must not overflow sideways.',
      },
    },
  },
};

export const _04_EqualWidthTabs: Story = {
  name: '04_EqualWidthTabs',
  render: () => (
    <div className="p-4">
      <ElementalTabs
        tabs={[
          { value: 'tab-a', label: 'Tab A' },
          { value: 'tab-b', label: 'Tab B' },
          { value: 'tab-c', label: 'Tab C' },
        ]}
        defaultValue="tab-a"
        equalWidth
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Equal-width tab bar: tabs stretch to fill the 390px width evenly. Ideal for 2-4 tab layouts requiring balanced spacing.',
      },
    },
  },
};

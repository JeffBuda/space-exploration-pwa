import type { Meta, StoryObj } from '@storybook/react';
import { MapDock } from '@/components/map/MapDock';
import { noop } from '@/lib/noop';
import {
  STAGE_COURSE,
  STAGE_DUE_DELIVERIES,
  STAGE_HUB_DOCK,
  STAGE_NO_COURSE,
} from '../01-Screens/mapStageData';

const ROUTE = {
  summary: STAGE_COURSE,
  hasCourse: true,
  warpAvailable: true,
  currentEnergy: 86,
  maxEnergy: 100,
  needsScan: false,
  onScanSystem: noop,
  onSaveCourse: noop,
  onClearRoute: noop,
  onEngageWarp: noop,
};

const meta: Meta<typeof MapDock> = {
  title: '02-Core-Shell-And-Map/MapDock',
  component: MapDock,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'What the player can do from the map at a hub: run the course once one is charted (a Clear icon and Begin Transit at deep zoom, the full bar above it), and once zoomed in to see orbits, dock and hand in the deliveries that are due (one Deliver cue, only while something is due). With nothing to offer the dock renders nothing. Probes launch from the Hold tab. A picked star or body has its own selection sheet. The one primary CTA is that sheet’s, else Scan System, else Begin Transit.',
      },
    },
  },
  args: { route: ROUTE, tier: 'deep', hub: STAGE_HUB_DOCK },
};

export default meta;
type Story = StoryObj<typeof MapDock>;

export const _01_CourseReady: Story = { name: '01_CourseReady' };

export const _02_UnscannedSystem: Story = {
  name: '02_UnscannedSystem',
  args: { route: { ...ROUTE, needsScan: true } },
};

export const _03_NoCourse: Story = {
  name: '03_NoCourse',
  args: { route: { ...ROUTE, summary: STAGE_NO_COURSE, hasCourse: false } },
};

export const _04_NoSpaceport: Story = {
  name: '04_NoSpaceport',
  args: { hub: { ...STAGE_HUB_DOCK, onOpenSpaceport: undefined } },
};

export const _05_ZoomedOut: Story = {
  name: '05_ZoomedOut',
  args: { tier: 'nav' },
};

export const _06_SelectionHoldsThePrimary: Story = {
  name: '06_SelectionHoldsThePrimary',
  args: { selectionHasAction: true },
  parameters: {
    docs: {
      description: {
        story:
          'A star or body is picked and its selection sheet holds the one primary (Chart course, Scan, Go to), so Begin Transit steps back to secondary.',
      },
    },
  },
};

export const _07_DeliveryDue: Story = {
  name: '07_DeliveryDue',
  args: { hub: { ...STAGE_HUB_DOCK, dueDeliveries: STAGE_DUE_DELIVERIES } },
};

export const _08_DeliveryDueNoSpaceport: Story = {
  name: '08_DeliveryDueNoSpaceport',
  args: {
    hub: { ...STAGE_HUB_DOCK, onOpenSpaceport: undefined, dueDeliveries: STAGE_DUE_DELIVERIES },
  },
};

export const _09_NoCourseNothingElse: Story = {
  name: '09_NoCourseNothingElse',
  args: {
    route: { ...ROUTE, summary: STAGE_NO_COURSE, hasCourse: false },
    hub: { ...STAGE_HUB_DOCK, onOpenSpaceport: undefined },
    tier: 'nav',
  },
};

export const _10_CourseAtSystemZoom: Story = {
  name: '10_CourseAtSystemZoom',
  args: { tier: 'system' },
};

import type { Meta, StoryObj } from '@storybook/react';
import { MapDock } from '@/components/map/MapDock';
import { noop } from '@/lib/noop';
import { STAGE_COURSE, STAGE_NO_COURSE } from '../01-Screens/mapStageData';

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
          'What the player can do from the map at a hub: look at the system, dock and run the course. The lateral actions are secondary; the one primary CTA belongs to the course (Scan System, else Begin Transit).',
      },
    },
  },
  args: { route: ROUTE, onInspectSystem: noop, onOpenSpaceport: noop },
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
  args: { onOpenSpaceport: undefined },
};

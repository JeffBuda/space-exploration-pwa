import type { Meta, StoryObj } from '@storybook/react';
import { RouteActionDock, type RouteActionDockProps } from '@/components/map/RouteActionDock';
import type { RouteSummary } from '@/engine/mapTypes';
import { noop } from '@/lib/noop';

/**
 * The Star Map dock's course call-to-action stack. The course bar (Set course, Clear, Begin
 * Transit) exists only while the chart holds a course; with none there is no bar and no disabled
 * buttons. The state machine decides whether Begin Transit exists (a star system hub or
 * spaceport) and the course decides whether it is enabled: it needs a first leg the ship can
 * afford. At deep zoom the bar collapses to one row, Begin Transit plus a Clear icon.
 */
const NO_COURSE: RouteSummary = {
  legs: [],
  totalDistanceLY: 0,
  totalEnergyCost: 0,
  totalDurationSeconds: 0,
  canAfford: true,
  energyShortfall: 0,
};

const COURSE: RouteSummary = {
  legs: [
    {
      legIndex: 0,
      fromNodeId: 'sol',
      toNodeId: 'alpha',
      toNodeName: 'Alpha',
      distanceLY: 3,
      energyCost: 4,
      durationSeconds: 180,
    },
  ],
  totalDistanceLY: 3,
  totalEnergyCost: 4,
  totalDurationSeconds: 180,
  canAfford: true,
  energyShortfall: 0,
};

const UNAFFORDABLE: RouteSummary = { ...COURSE, canAfford: false, energyShortfall: 3 };

const BASE: RouteActionDockProps = {
  summary: NO_COURSE,
  hasCourse: false,
  warpAvailable: true,
  currentEnergy: 50,
  maxEnergy: 100,
  needsScan: false,
  onScanSystem: noop,
  onSaveCourse: noop,
  onClearRoute: noop,
  onEngageWarp: noop,
};

interface DockState {
  readonly name: string;
  readonly rule: string;
  readonly props: Partial<RouteActionDockProps>;
}

const NO_COURSE_AT_HUB: DockState = {
  name: '01_NoCourseAtHub',
  rule: 'Hub, no course: no course bar, and no disabled buttons; the dock renders nothing.',
  props: {},
};

const COURSE_READY_AT_HUB: DockState = {
  name: '02_CourseReadyAtHub',
  rule: 'Hub with an affordable course: Set course and Clear are enabled; Begin Transit is the primary CTA.',
  props: { summary: COURSE, hasCourse: true },
};

const COURSE_UNAFFORDABLE: DockState = {
  name: '03_CourseUnaffordable',
  rule: 'Course costs more energy than the ship has: Begin Transit is disabled and the shortfall is named.',
  props: { summary: UNAFFORDABLE, hasCourse: true },
};

const COURSE_IN_ORBIT: DockState = {
  name: '04_CourseInOrbit',
  rule: 'Warp not allowed (orbit, a loop sheet): Set course and Clear are enabled; Begin Transit is not offered.',
  props: { summary: COURSE, hasCourse: true, warpAvailable: false },
};

const NO_COURSE_IN_ORBIT: DockState = {
  name: '05_NoCourseInOrbit',
  rule: 'Orbit, no course: no course bar; the dock renders nothing.',
  props: { warpAvailable: false },
};

const UNDERWAY_PLANNING: DockState = {
  name: '06_UnderwayPlanning',
  rule: 'Underway: Set course and Clear edit the saved course for the next stops; the leg in flight stays locked on the map. Begin Transit is not offered.',
  props: { summary: COURSE, hasCourse: true, warpAvailable: false },
};

const UNSCANNED_NO_COURSE: DockState = {
  name: '07_UnscannedNoCourse',
  rule: 'Unscanned system, no course: Scan System is the only CTA.',
  props: { needsScan: true },
};

const UNSCANNED_COURSE_READY: DockState = {
  name: '08_UnscannedCourseReady',
  rule: 'Unscanned system with a course: Scan System is primary; Begin Transit drops to secondary.',
  props: { needsScan: true, summary: COURSE, hasCourse: true },
};

const UNSCANNED_LOW_ENERGY: DockState = {
  name: '09_UnscannedLowEnergy',
  rule: 'Scan costs more energy than the ship has: Scan System is disabled and the reason is shown.',
  props: { needsScan: true, currentEnergy: 2 },
};

const UNRESOLVED_COURSE: DockState = {
  name: '10_CourseWithUnresolvedLegs',
  rule: 'A stored course whose legs are not on the known map: Set course and Clear stay enabled so it can always be cleared; Begin Transit is disabled.',
  props: { hasCourse: true },
};

const DEEP_ZOOM_COURSE: DockState = {
  name: '11_DeepZoomCourse',
  rule: 'Deep zoom with a course: one row, a Clear icon button and Begin Transit as the primary CTA; Set course is not offered.',
  props: { summary: COURSE, hasCourse: true, compact: true },
};

const DEEP_ZOOM_UNAFFORDABLE: DockState = {
  name: '12_DeepZoomUnaffordable',
  rule: 'Deep zoom, course too costly: the shortfall hint sits above the same one row; Begin Transit is disabled.',
  props: { summary: UNAFFORDABLE, hasCourse: true, compact: true },
};

const ALL_STATES: readonly DockState[] = [
  NO_COURSE_AT_HUB,
  COURSE_READY_AT_HUB,
  COURSE_UNAFFORDABLE,
  COURSE_IN_ORBIT,
  NO_COURSE_IN_ORBIT,
  UNDERWAY_PLANNING,
  UNSCANNED_NO_COURSE,
  UNSCANNED_COURSE_READY,
  UNSCANNED_LOW_ENERGY,
  UNRESOLVED_COURSE,
  DEEP_ZOOM_COURSE,
  DEEP_ZOOM_UNAFFORDABLE,
];

function StateGallery() {
  return (
    <div className="flex flex-col gap-4 bg-background p-2">
      {ALL_STATES.map((state) => (
        <figure key={state.name} className="flex flex-col gap-1">
          <figcaption className="px-2 text-xs text-muted-foreground">
            <strong className="text-foreground">{state.name}</strong> {state.rule}
          </figcaption>
          <div className="min-h-2 border-y border-dashed border-border/50 py-1">
            <RouteActionDock {...BASE} {...state.props} />
          </div>
        </figure>
      ))}
    </div>
  );
}

const meta: Meta<typeof RouteActionDock> = {
  title: '02-Core-Shell-And-Map/RouteActionDock',
  component: RouteActionDock,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The course action stack under the Star Map at a hub. The course bar exists only while the chart holds a course; Begin Transit’s presence comes from the state machine (`canEngageWarp`) and its enablement from the course. Set course stores the chart as the saved course; Begin Transit executes the chart. At deep zoom the bar is one row: a Clear icon and Begin Transit.',
      },
    },
  },
  args: BASE,
};

export default meta;
type Story = StoryObj<typeof RouteActionDock>;

const asStory = (state: DockState): Story => ({ name: state.name, args: state.props });

export const _01_NoCourseAtHub: Story = asStory(NO_COURSE_AT_HUB);
export const _02_CourseReadyAtHub: Story = asStory(COURSE_READY_AT_HUB);
export const _03_CourseUnaffordable: Story = asStory(COURSE_UNAFFORDABLE);
export const _04_CourseInOrbit: Story = asStory(COURSE_IN_ORBIT);
export const _05_NoCourseInOrbit: Story = asStory(NO_COURSE_IN_ORBIT);
export const _06_UnderwayPlanning: Story = asStory(UNDERWAY_PLANNING);
export const _07_UnscannedNoCourse: Story = asStory(UNSCANNED_NO_COURSE);
export const _08_UnscannedCourseReady: Story = asStory(UNSCANNED_COURSE_READY);
export const _09_UnscannedLowEnergy: Story = asStory(UNSCANNED_LOW_ENERGY);
export const _10_CourseWithUnresolvedLegs: Story = asStory(UNRESOLVED_COURSE);
export const _11_DeepZoomCourse: Story = asStory(DEEP_ZOOM_COURSE);
export const _12_DeepZoomUnaffordable: Story = asStory(DEEP_ZOOM_UNAFFORDABLE);

export const _00_AllStates: Story = {
  name: '00_AllStates',
  render: () => <StateGallery />,
  parameters: { layout: 'padded' },
};

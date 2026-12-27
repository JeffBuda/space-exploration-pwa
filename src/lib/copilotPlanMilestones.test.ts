import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { doneLabel, milestoneOf, plannedLabel } from './copilotPlanMilestones';

const FE = 26;
const hub = buildCopilotState();

describe('milestoneOf', () => {
  it('sees nothing gained in a step that only moved toward something', () => {
    expect(milestoneOf(hub, { ...hub, gamePhase: 'ORBITING_BODY' })).toBeNull();
  });

  it('sees a new element, with the body it came from', () => {
    const after = { ...hub, discoveredElementIds: [FE], selectedBodyId: 'sol-earth' };
    expect(milestoneOf(hub, after)).toEqual({
      kind: 'element',
      symbols: ['Fe'],
      bodyId: 'sol-earth',
    });
  });

  it('sees an arrival, but not a ship still in flight', () => {
    const arrived = { ...hub, currentLocationId: 'kepler-186' };
    expect(milestoneOf(hub, arrived)).toEqual({ kind: 'arrival', nodeId: 'kepler-186' });
    expect(milestoneOf(hub, { ...arrived, gamePhase: 'IN_TRANSIT' })).toBeNull();
  });

  it('sees a scanned world and a scanned system', () => {
    expect(milestoneOf(hub, { ...hub, scannedBodyIds: ['sol-luna'] })).toEqual({
      kind: 'body-scan',
      bodyId: 'sol-luna',
    });
    expect(
      milestoneOf(hub, { ...hub, scannedSystemIds: [...hub.scannedSystemIds, 'tesla'] })
    ).toEqual({ kind: 'system-scan', systemId: 'tesla' });
  });

  it('names the most valuable gain when one step gains several', () => {
    const after = { ...hub, discoveredElementIds: [FE], scannedBodyIds: ['sol-luna'] };
    expect(milestoneOf(hub, after)?.kind).toBe('element');
  });
});

describe('labels name only what the player knows', () => {
  const mined = { kind: 'element', symbols: ['Fe'], bodyId: 'sol-earth' } as const;

  it('names an element only once its world is scanned or the element is discovered', () => {
    expect(plannedLabel(mined, hub)).toBe('Mine something new');
    expect(plannedLabel(mined, { ...hub, scannedBodyIds: ['sol-earth'] })).toBe('Mine Iron (Fe)');
    expect(doneLabel(mined, hub)).toBe('Mined something new');
    expect(doneLabel(mined, { ...hub, discoveredElementIds: [FE] })).toBe('Mined Iron (Fe)');
  });

  it('names a system only once it is charted', () => {
    expect(plannedLabel({ kind: 'arrival', nodeId: 'kepler-186' }, hub)).toBe('Fly to Kepler-186');
    expect(plannedLabel({ kind: 'arrival', nodeId: 'ghost' }, hub)).toBe('Fly to a new system');
    expect(doneLabel({ kind: 'arrival', nodeId: 'tesla' }, hub)).toBe('Flew to Tesla');
    expect(plannedLabel({ kind: 'system-scan', systemId: 'ghost' }, hub)).toBe('Scan a new system');
    expect(doneLabel({ kind: 'system-scan', systemId: 'tesla' }, hub)).toBe('Scanned Tesla');
  });

  it('names a world of this system, but not one the player has not seen', () => {
    expect(plannedLabel({ kind: 'body-scan', bodyId: 'sol-luna' }, hub)).toBe('Scan Luna');
    expect(plannedLabel({ kind: 'body-scan', bodyId: 'kepler-b' }, hub)).toBe(
      'Scan a nearby world'
    );
    expect(doneLabel({ kind: 'body-scan', bodyId: 'sol-earth' }, hub)).toBe('Scanned Earth');
  });
});

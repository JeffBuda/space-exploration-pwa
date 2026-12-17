import { describe, expect, it } from 'vitest';
import { advanceProbesBySeconds, launchProbe } from '@/engine/probeEngine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { isReadOnlyCommand, takesProbeReference } from './copilotReadOnly';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';
import type { CopilotCommand } from './copilotTypes';

const FIXED_DRAW = (): number => 0.5;

/** Sol in the fixture sector, with one probe per launch, all from Sol. */
function launched(launches: readonly (readonly [ProbeTierId, ProbeDirection])[], seconds = 0) {
  const owned = { recon: 0, survey: 0 };
  for (const [tier] of launches) owned[tier] += 1;
  const base = buildCopilotState({ probes: owned });
  const flying = launches.reduce(
    (state, [tier, direction]) => launchProbe(state, tier, direction),
    base
  );
  return seconds > 0 ? advanceProbesBySeconds(flying, seconds) : flying;
}

/** One Recon probe heading east: Sol to Kepler-186 (3 LY, 60 s), then on to Tesla (4 LY, 80 s). */
function oneRecon(seconds = 0): GameState {
  return launched([['recon', 'E']], seconds);
}

/** The reply text of one line, in a fresh session. */
function replyTo(input: string, state: GameState): string {
  const step: CopilotStep = submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, 1, FIXED_DRAW);
  return step.session.messages
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');
}

/** The command a line parses to, and the card rows its plan shows. */
function planOf(input: string, state: GameState) {
  const command = parseCopilotCommand(input, state)?.command;
  if (!command) throw new Error(`no command for "${input}"`);
  return planCopilotCommand(command, state);
}

function rowsOf(input: string, state: GameState) {
  return planOf(input, state).reply.card?.rows ?? [];
}

function valueOf(input: string, state: GameState, label: string): string | undefined {
  return rowsOf(input, state).find((row) => row.label === label)?.value;
}

describe('probe summary', () => {
  it('reports that no probe is owned or flying', () => {
    const state = buildCopilotState();
    expect(rowsOf('probe status', state)).toEqual([
      { label: 'Owned', value: 'Recon Probe × 0, Survey Probe × 0' },
    ]);
    expect(replyTo('show my probes', state)).toContain('Buy more in the spaceport market');
  });

  it('numbers one flying probe', () => {
    const state = oneRecon();
    expect(rowsOf('probes', state)).toEqual([
      { label: 'Owned', value: 'Recon Probe × 0, Survey Probe × 0' },
      { label: 'Probe 1', value: 'Recon Probe E, flying to Kepler-186 (1m)' },
    ]);
  });

  it('numbers several probes in flight order, and names the last one that lost contact', () => {
    const state = {
      ...launched([
        ['recon', 'E'],
        ['survey', 'E'],
      ]),
      latestRetiredProbeNotice: {
        id: 'retired-old',
        tierId: 'recon' as const,
        direction: 'N' as const,
        systemsRevealedCount: 2,
        lastSystemId: 'kepler-186',
        lastSystemName: 'Kepler-186',
        reason: 'dead_end' as const,
      },
    };
    const rows = rowsOf('probe status', state);
    expect(rows.map((row) => row.label)).toEqual(['Owned', 'Probe 1', 'Probe 2', 'Lost contact']);
    expect(rows[2]?.value).toBe('Survey Probe E, flying to Kepler-186 (1m 30s)');
    expect(rows[3]?.value).toBe(
      'Recon Probe (N) lost contact at Kepler-186 after mapping 2 systems.'
    );
    expect(replyTo('probe status', state)).toContain('Ask about one by number');
  });
});

describe('probe questions parse to read-only commands', () => {
  const cases: readonly [string, CopilotCommand['kind'], number | null, string | null][] = [
    ['Status of probe 2', 'probe_detail', 2, 'status'],
    ["What's the status of this probe?", 'probe_detail', null, 'status'],
    ['Probe 1 status', 'probe_detail', 1, 'status'],
    ['What has probe 2 found?', 'probe_detail', 2, 'findings'],
    ['Hi, what did probe 1 find?', 'probe_detail', 1, 'findings'],
    ['Where has probe 2 been?', 'probe_detail', 2, 'route'],
    ['Where did this probe go?', 'probe_detail', null, 'route'],
    ['How much fuel does probe 2 have left?', 'probe_detail', 2, 'range'],
    ['How much range is left on probe 1?', 'probe_detail', 1, 'range'],
    ['How much fuel is left in this probe?', 'probe_detail', null, 'range'],
    ['Probe status', 'probes', null, null],
    ['Probe report', 'probes', null, null],
    ['Status of my probes', 'probes', null, null],
  ];

  it.each(cases)('reads "%s" as %s', (input, kind, index, aspect) => {
    const command = parseCopilotCommand(input, oneRecon())?.command;
    expect(command?.kind).toBe(kind);
    if (kind === 'probe_detail') {
      expect(command).toEqual({ kind, index, aspect });
    }
    expect(isReadOnlyCommand(command as CopilotCommand)).toBe(true);
  });

  it('keeps a launch a launch', () => {
    const state = buildCopilotState({ probes: { recon: 1, survey: 0 } });
    expect(parseCopilotCommand('probe recon NE', state)?.command?.kind).toBe('probe');
  });

  it('marks a probe reference so a stray element name in it does not refuse the question', () => {
    expect(takesProbeReference({ kind: 'probe_detail', index: 1, aspect: 'status' })).toBe(true);
    expect(takesProbeReference({ kind: 'info', systemId: 'sol' })).toBe(false);
  });
});

describe('probe reports', () => {
  it('shows the status of a fresh probe, with the operation time untracked', () => {
    expect(rowsOf('status of probe 1', oneRecon())).toEqual([
      { label: 'Status', value: 'In flight' },
      { label: 'Probe', value: 'Recon Probe, heading E' },
      { label: 'Last system', value: 'Sol' },
      { label: 'Current task', value: 'Flying to Kepler-186, arrives in 1m' },
      { label: 'Range left', value: '40 of 40 LY' },
      { label: 'Operation time', value: 'Not tracked by the game' },
    ]);
  });

  it('shows the range left mid-leg, counting the part of the leg already flown', () => {
    expect(valueOf('how much fuel does probe 1 have left?', oneRecon(30), 'Range left')).toBe(
      '38.5 of 40 LY'
    );
  });

  it('shows the range of a survey probe against its own maximum', () => {
    const survey = launched([['survey', 'E']]);
    expect(valueOf('how much fuel does probe 1 have left?', survey, 'Range left')).toBe(
      '60 of 60 LY'
    );
  });

  it('says a probe has no fuel gauge, and gives range in light-years only', () => {
    const text = planOf('how much fuel does probe 1 have left?', oneRecon()).reply.text;
    expect(text).toBe(
      'Probe 1 has 40 of 40 LY of range left. Probes have no fuel gauge: range is the light-years of hyperlane they can still cover.'
    );
  });

  it('lists only the systems the probe reached, never a system it has not reached', () => {
    // 70 s: the probe has reached Kepler-186 and is 10 s into the leg to Tesla.
    const state = oneRecon(70);
    const text = planOf('what has probe 1 found?', state).reply.text;
    expect(text).toContain('Probe 1 has reached 1 system: Kepler-186.');
    expect(text).not.toContain('Tesla');
    expect(text).not.toContain('Ghost');
    expect(text).toContain('Lanes it charted are not recorded per probe.');
    expect(valueOf('what has probe 1 found?', state, 'Systems reached')).toBe('1');
  });

  it('matches the stored route and the stored count', () => {
    const state = oneRecon(70);
    const [probe] = state.activeProbes;
    expect(probe?.visitedNodeIds).toEqual(['sol', 'kepler-186']);
    expect(probe?.discoveredCount).toBe(1);
    expect(valueOf('where has probe 1 been?', state, 'Route')).toBe('Sol → Kepler-186');
    expect(valueOf('status of probe 1', state, 'Last system')).toBe('Kepler-186');
    expect(valueOf('status of probe 1', state, 'Current task')).toBe(
      'Flying to Tesla, arrives in 1m 10s'
    );
  });

  it('says a probe that has not yet reached a system has found nothing', () => {
    expect(planOf('what has probe 1 found?', oneRecon()).reply.text).toBe(
      'Probe 1 has not reached a system yet. Flying to Kepler-186, arrives in 1m.'
    );
  });

  it('says a survey probe does not record what its scans revealed', () => {
    const state = launched([['survey', 'E']], 100);
    expect(planOf('what has probe 1 found?', state).reply.text).toContain(
      'Lanes it charted and the systems its scans revealed are not recorded per probe.'
    );
  });

  it('tells a route for a probe that has not moved yet', () => {
    expect(planOf('where has probe 1 been?', oneRecon()).reply.text).toBe(
      'Probe 1 has been to Sol. It is flying to Kepler-186.'
    );
  });

  it('uses the one probe in flight for "this probe"', () => {
    expect(planOf('where has this probe been?', oneRecon()).reply.text).toBe(
      'Probe 1 has been to Sol. It is flying to Kepler-186.'
    );
  });

  it('reports the status of the probe named by number when several fly', () => {
    const state = launched([
      ['recon', 'E'],
      ['survey', 'E'],
    ]);
    expect(valueOf('status of probe 2', state, 'Probe')).toBe('Survey Probe, heading E');
  });
});

describe('probe selection', () => {
  const two = launched([
    ['recon', 'E'],
    ['survey', 'E'],
  ]);

  it('asks which probe when "this probe" could be either of two', () => {
    const reply = replyTo('where has this probe been?', two);
    expect(reply).toContain('Which probe?');
    expect(reply).toContain('Probes in flight: 1 (Recon Probe E), 2 (Survey Probe E)');
  });

  it('says so when no probe is flying', () => {
    expect(replyTo('where has this probe been?', buildCopilotState())).toContain(
      'No probe is flying right now.'
    );
  });

  it('says so when the number names no probe in flight', () => {
    expect(replyTo('what has probe 3 found?', two)).toBe(
      'There is no probe 3 in flight. Probes in flight: 1 (Recon Probe E), 2 (Survey Probe E).'
    );
  });

  it('does not read probe 0 as the last probe in flight', () => {
    expect(replyTo('what has probe 0 found?', two)).toBe(
      'There is no probe 0 in flight. Probes in flight: 1 (Recon Probe E), 2 (Survey Probe E).'
    );
  });

  it('says so for a numbered question when no probe is flying', () => {
    expect(replyTo('status of probe 1', buildCopilotState())).toContain(
      'No probe is flying right now.'
    );
  });

  it('answers a numbered planner command that names no flying probe', () => {
    const plan = planCopilotCommand({ kind: 'probe_detail', index: 5, aspect: 'status' }, two);
    expect(plan.reply.text).toBe(
      'There is no probe 5 in flight. Probes in flight: 1 (Recon Probe E), 2 (Survey Probe E).'
    );
  });
});

describe('probe questions stay read-only', () => {
  it('never opens a pending proposal or changes state', () => {
    const state = oneRecon(70);
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'what has probe 1 found?',
      state,
      1,
      FIXED_DRAW
    );
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
  });

  it('keeps an unanswerable probe question from proposing a change', () => {
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'where has probe 9 been?',
      oneRecon(),
      1,
      FIXED_DRAW
    );
    expect(step.session.pending).toBeNull();
  });
});

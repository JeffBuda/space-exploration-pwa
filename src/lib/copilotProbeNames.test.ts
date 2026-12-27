import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ActiveProbe, LostProbe } from '@/engine/probe.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { probeFleetState } from '@/test/probeFleetFixture';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { resolveProbeQuestion } from './copilotProbeParser';
import { parseCopilotCommand } from './shipCopilotParser';

const FIXED_DRAW = (): number => 0.5;

function planOf(input: string, state: GameState) {
  const command = parseCopilotCommand(input, state)?.command;
  if (!command) throw new Error(`no command for "${input}"`);
  return planCopilotCommand(command, state);
}

function textOf(input: string, state: GameState): string {
  return planOf(input, state).reply.text;
}

function rowsOf(input: string, state: GameState) {
  return planOf(input, state).reply.card?.rows ?? [];
}

function withLost(state: GameState, lostProbes: readonly LostProbe[]): GameState {
  return { ...state, lostProbes };
}

function lostOf(state: GameState): LostProbe {
  const [lost] = state.lostProbes ?? [];
  if (!lost) throw new Error('fixture has no lost probe');
  return lost;
}

function flyingOf(state: GameState): ActiveProbe {
  const [probe] = state.activeProbes;
  if (!probe) throw new Error('fixture has no flying probe');
  return probe;
}

function renamed(lost: LostProbe, seqId: number, name: string): LostProbe {
  return { ...lost, id: `probe-${String(seqId)}-recon_mk1-E`, seqId, name };
}

describe('naming a probe', () => {
  const state = probeFleetState();

  it.each([
    'where is amundsen-1',
    'where is Amundsen 1',
    'where is amundsen one',
    'where is amundsen dash one',
    'where is probe amundsen-1',
    "where's amundsen-1?",
    'find amundsen-1',
    'locate amundsen-1',
    'track amundsen-1',
  ])('reads "%s" as the flying probe', (input) => {
    expect(parseCopilotCommand(input, state)?.command).toEqual({
      kind: 'probe_detail',
      index: null,
      probeName: 'amundsen-1',
      aspect: 'where',
    });
  });

  it('takes a bare explorer name when exactly one probe has it', () => {
    expect(textOf('where is amundsen', state)).toContain('Amundsen-1 left Sol');
  });

  it('asks which one when a bare name fits several probes, lost ones included', () => {
    const lost = lostOf(state);
    const twice = withLost(state, [lost, renamed(lost, 5, 'Aldrin-2')]);
    expect(textOf('where is aldrin', twice)).toBe(
      'Which Aldrin? Aldrin-1 (lost contact), Aldrin-2 (lost contact). Say its full name, for example "status of Aldrin-1".'
    );
    expect(textOf('where is aldrin two', twice)).toContain('Aldrin-2 lost contact');
  });

  it('says so when no probe has the name, and lists the probes there are', () => {
    expect(textOf('where is cook 3', state)).toBe(
      'No probe is called Cook-3. Your probes: Amundsen-1 (flying), Aldrin-1 (lost contact).'
    );
    const bare = buildCopilotState();
    expect(textOf('where is cook 3', bare)).toBe('No probe is called Cook-3.');
  });

  it("leaves a bare word that is no probe's name to the other parsers", () => {
    expect(resolveProbeQuestion('where is white', state)).toBeNull();
    expect(resolveProbeQuestion('status of cook', state)).toBeNull();
  });

  it('still reads a bare probe word with no such probe as an id', () => {
    expect(textOf('status of probe cook', state)).toContain('There is no probe "cook" in flight');
  });

  it('keeps probe numbers and probe ids working', () => {
    expect(textOf('where is probe 1', state)).toContain('Amundsen-1 left Sol');
    expect(textOf('where is probe probe-2-recon_mk1-E', state)).toContain('Amundsen-1 left Sol');
    expect(textOf('where is probe probe-1-recon_mk1-E', state)).toContain('Aldrin-1 lost contact');
  });

  it('lists the names when "this probe" could be either flying probe', () => {
    const two = { ...state, activeProbes: [flyingOf(state), { ...flyingOf(state), id: 'p2' }] };
    expect(textOf('where is this probe', two)).toContain(
      'Which probe? Probes in flight: 1 (Amundsen-1'
    );
  });
});

describe('where a probe is', () => {
  const state = probeFleetState();

  it('says where a flying probe is heading and when it arrives', () => {
    expect(rowsOf('where is amundsen-1', state)).toEqual([
      { label: 'Status', value: 'In flight' },
      { label: 'Last system', value: 'Sol' },
      { label: 'Next stop', value: 'Kepler-186 in 1m' },
      { label: 'Heading', value: 'E' },
      { label: 'Range left', value: '40 of 40 LY' },
    ]);
  });

  it('never names a next stop the player has not revealed', () => {
    const fogged = { ...state, revealedNodeIds: ['sol'] };
    expect(textOf('where is amundsen-1', fogged)).toBe(
      'Amundsen-1 left Sol heading E and reaches uncharted space in 1m.'
    );
  });

  it('says a faulted probe is stuck where it is', () => {
    const probe = {
      ...flyingOf(state),
      status: 'faulted' as const,
      fault: { kind: 'NameError', message: 'x', line: 2, col: 1, stack: [], memoryKeys: [] },
    };
    expect(textOf('where is amundsen-1', { ...state, activeProbes: [probe] })).toBe(
      'Amundsen-1 is faulted at Sol.'
    );
  });

  it('says where a lost probe lost contact and that it is off the map', () => {
    expect(textOf('where is aldrin-1', state)).toBe(
      'Aldrin-1 lost contact at Ghost (no lane left to fly). It no longer shows on the map.'
    );
  });
});

describe('the classic probe cards and the fog of war', () => {
  const fogged = { ...probeFleetState(), revealedNodeIds: ['sol'] };

  it('calls an unrevealed next stop uncharted space on the status and route cards', () => {
    expect(rowsOf('status of probe 1', fogged)).toContainEqual({
      label: 'Current task',
      value: 'Flying to uncharted space, arrives in 1m',
    });
    expect(textOf('where has probe 1 been', fogged)).toBe(
      'Probe 1 has been to Sol. It is flying to uncharted space.'
    );
    expect(rowsOf('probes', fogged)).toContainEqual({
      label: 'Amundsen-1 (probe 1)',
      value: 'Recon Probe Mk I E, flying to uncharted space (1m)',
    });
  });
});

describe('a probe log and launch facts', () => {
  const state = probeFleetState();

  it('shows the newest log lines with their game time and level', () => {
    const rows = rowsOf('logs of aldrin-1', state);
    expect(rows[0]).toEqual({
      label: 'T+3m',
      value: 'warn: Lost contact at Ghost: no lane left to fly.',
    });
    expect(textOf('aldrin 1 logs', state)).toContain('Aldrin-1 has 5 log lines. Newest: T+3m');
  });

  it('trims a long log to the newest lines', () => {
    const lines = Array.from({ length: 11 }, (_, index) => ({
      atSeconds: index * 10,
      level: 'info' as const,
      message: `line ${String(index)}`,
    }));
    const probe = { ...flyingOf(state), logs: lines };
    const text = textOf('logs of amundsen-1', { ...state, activeProbes: [probe] });
    expect(text).toContain('has 11 log lines (showing the newest 8). Newest: T+1m 40s line 10');
  });

  it('says a probe with no log lines has none', () => {
    const probe = { ...flyingOf(state), logs: [] };
    expect(textOf('logs of amundsen-1', { ...state, activeProbes: [probe] })).toBe(
      'Amundsen-1 has no log lines yet.'
    );
  });

  it('gives class, launch point and heading', () => {
    expect(textOf('launch facts of aldrin-1', state)).toBe(
      'Aldrin-1 is a Recon Probe Mk I, launched from Sol at T+0s, heading E.'
    );
    expect(textOf('where was amundsen one launched from', state)).toContain('launched from Sol');
  });

  it('says plainly when the launch time was never recorded', () => {
    const probe = { ...flyingOf(state), launchedAtSeconds: undefined };
    expect(textOf('launch facts of amundsen-1', { ...state, activeProbes: [probe] })).toBe(
      'Amundsen-1 is a Recon Probe Mk I, launched from Sol, heading E.'
    );
  });
});

describe('what a probe found, by name', () => {
  const state = probeFleetState();
  const found = { bodyIds: ['sol-earth', 'sol-luna'], elementIds: [26, 29] };

  it('names the systems, bodies and elements a lost probe found', () => {
    const lost = { ...lostOf(state), findings: found, bodiesScannedCount: 2 };
    const text = textOf('what has aldrin-1 found', withLost(state, [lost]));
    expect(text).toBe(
      'Aldrin-1 found 3 systems, 2 bodies, 1 element. Systems: Kepler-186, Tesla, Ghost. Bodies: Earth, Luna. Elements: Iron (Fe), Copper (Cu).'
    );
  });

  it('names what a flying probe found so far', () => {
    const probe = { ...flyingOf(state), findings: found, discoveredCount: 0 };
    const text = textOf('what has amundsen-1 found', { ...state, activeProbes: [probe] });
    expect(text).toContain('Bodies: Earth, Luna. Elements: Iron (Fe), Copper (Cu).');
  });

  it('cuts a long list of names', () => {
    const many = Array.from({ length: 12 }, (_, index) => index + 1);
    const lost = { ...lostOf(state), findings: { bodyIds: [], elementIds: many } };
    expect(textOf('what has aldrin-1 found', withLost(state, [lost]))).toContain(
      'Fluorine (F), Neon (Ne) and 2 more.'
    );
  });

  it('says a probe with a record but no findings has found nothing yet', () => {
    expect(
      textOf(
        'what has aldrin-1 found',
        withLost(state, [
          { ...lostOf(state), findings: { bodyIds: [], elementIds: [] }, visitedNodeIds: ['sol'] },
        ])
      )
    ).toBe('Aldrin-1 has not found anything yet.');
  });

  it('says honestly that a lost probe from an older save kept only counts', () => {
    const lost = { ...lostOf(state), findings: undefined };
    expect(textOf('what has aldrin-1 found', withLost(state, [lost]))).toBe(
      'Aldrin-1 found 3 systems, 0 bodies, 1 element. Which bodies and elements it found was not recorded before this save.'
    );
  });

  it('keeps the older answer for a flying probe launched before findings were kept', () => {
    const probe = { ...flyingOf(state), name: undefined, findings: undefined, discoveredCount: 1 };
    const text = textOf('what has probe 1 found', {
      ...state,
      activeProbes: [{ ...probe, visitedNodeIds: ['sol', 'kepler-186'] }],
    });
    expect(text).toContain('Probe 1 has reached 1 system: Kepler-186.');
    expect(text).toContain('not recorded per probe');
  });
});

describe('a lost probe answers every question', () => {
  const state = probeFleetState();

  it('reports its status, range, fault, route and catalog', () => {
    expect(textOf('status of aldrin-1', state)).toContain('Aldrin-1 has lost contact');
    expect(textOf('how much range does aldrin-1 have left', state)).toContain('no range left');
    expect(textOf('does aldrin-1 have a fault', state)).toContain('keeps no fault record');
    expect(textOf('where has aldrin-1 been', state)).toBe(
      'Aldrin-1 went Sol → Kepler-186 → Tesla → Ghost before it lost contact.'
    );
    expect(textOf('catalog of aldrin-1', state)).toBe(
      'Aldrin-1 cataloged 3 systems, 0 bodies, 1 element.'
    );
  });

  it('names a flying probe in its status once it has a name', () => {
    expect(textOf('status of amundsen-1', state)).toContain(
      'Probe 1 is in flight (Amundsen-1, probe-2-recon_mk1-E)'
    );
  });
});

describe('listing probes', () => {
  const state = probeFleetState();

  it('lists the probes by state', () => {
    expect(textOf('list lost probes', state)).toBe('1 probe lost contact: Aldrin-1.');
    expect(textOf('how many probes are flying', state)).toBe('1 probe in flight: Amundsen-1.');
    expect(textOf('which probes are lost', state)).toContain('Aldrin-1');
    expect(textOf('how many probes have i lost', state)).toContain('1 probe lost contact');
    expect(textOf('list all probes', state)).toBe('2 probes launched: Amundsen-1, Aldrin-1.');
  });

  it('counts the faulted ones apart from the flying ones', () => {
    const probe = {
      ...flyingOf(state),
      status: 'faulted' as const,
      fault: { kind: 'NameError', message: 'x', line: 2, col: 1, stack: [], memoryKeys: [] },
    };
    const faulted = { ...state, activeProbes: [probe] };
    expect(textOf('list faulted probes', faulted)).toBe('1 probe faulted: Amundsen-1.');
    expect(textOf('list active probes', faulted)).toBe('1 probe out: Amundsen-1.');
    expect(textOf('list flying probes', faulted)).toBe('No probe is in flight right now.');
  });

  it('says so when no probe is in the state asked for', () => {
    const bare = buildCopilotState();
    expect(textOf('list lost probes', bare)).toBe('No probe has lost contact.');
    expect(textOf('list active probes', bare)).toBe('No probe is out right now.');
    expect(textOf('list all probes', bare)).toBe('You have not launched a probe yet.');
    expect(textOf('list faulted probes', bare)).toBe('No probe is faulted.');
  });

  it('cuts a long list and says how many more there are', () => {
    const lost = lostOf(state);
    const crowd = Array.from({ length: 14 }, (_, index) =>
      renamed(lost, 10 + index, `Cook-${String(index + 1)}`)
    );
    const text = textOf('list lost probes', withLost(state, crowd));
    expect(text).toContain('14 probes lost contact: Cook-14, Cook-13');
    expect(text).toContain('and 2 more.');
    expect(rowsOf('list lost probes', withLost(state, crowd))).toHaveLength(12);
  });

  it('keeps a plain probe list and probe count as the summary', () => {
    expect(parseCopilotCommand('list probes', state)?.command?.kind).toBe('probes');
    expect(parseCopilotCommand('how many probes do i have', state)?.command?.kind).toBe('probes');
  });
});

describe('which probes found an element', () => {
  const state = probeFleetState();

  it('names the probes that cataloged it, flying or lost', () => {
    expect(textOf('which probes found iron', state)).toBe('1 probe cataloged Iron: Aldrin-1.');
    const both = {
      ...state,
      activeProbes: [{ ...flyingOf(state), findings: { bodyIds: [], elementIds: [26] } }],
    };
    expect(textOf('who found iron', both)).toBe('2 probes cataloged Iron: Amundsen-1, Aldrin-1.');
  });

  it('says so when no probe found it', () => {
    expect(textOf('which probes found gold', state)).toBe('No probe has cataloged Gold yet.');
  });

  it('ignores a probe from an older save with no record of findings', () => {
    const lost = { ...lostOf(state), findings: undefined };
    expect(textOf('which probes found iron', withLost(state, [lost]))).toBe(
      'No probe has cataloged Iron yet.'
    );
  });
});

describe('probe questions only read', () => {
  const state = probeFleetState();
  const lines = [
    'where is amundsen-1',
    'logs of aldrin-1',
    'launch facts of aldrin-1',
    'list lost probes',
    'which probes found iron',
  ];

  it.each(lines)('answers "%s" at once, proposing nothing', (line) => {
    const step = submitCopilotInput(EMPTY_COPILOT_SESSION, line, state, 1, FIXED_DRAW);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(planOf(line, state).actions).toEqual([]);
  });
});

describe('launching names the probe', () => {
  const armed = buildCopilotState({ probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 } });

  it('names the probe in the confirmation and in the answer to it', () => {
    const asked = submitCopilotInput(EMPTY_COPILOT_SESSION, 'probe recon E', armed, 1, FIXED_DRAW);
    expect(asked.session.pending?.summary).toBe('Launch Aldrin-1 (Recon Probe Mk I) toward E');
    const done = submitCopilotInput(asked.session, 'yes', armed, 2, FIXED_DRAW);
    const reply = done.session.messages.at(-1)?.text ?? '';
    expect(reply).toContain('Launched Aldrin-1 (Recon Probe Mk I) toward E.');
  });

  it('continues the explorer list from the launch number', () => {
    const fourth = { ...armed, nextNpcSeqId: 4 };
    expect(planOf('probe recon E', fourth).summary).toBe(
      'Launch Armstrong-1 (Recon Probe Mk I) toward E'
    );
  });
});

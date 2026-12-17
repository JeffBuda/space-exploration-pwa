import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import { buildKnownMapView } from '@/lib/knownMap';
import { navQuickPrompts } from './copilotNavPlanner';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

/** Run one line through the real session; returns the next state, session and last reply. */
function say(session: CopilotSession, state: GameState, line: string) {
  const step = submitCopilotInput(session, line, state, 0, () => 0);
  const next = step.actions.reduce((current, action) => gameReducer(current, action), state);
  const reply = step.session.messages.at(-1);
  return { session: step.session, state: next, text: reply?.text ?? '', reply };
}

const reply = (state: GameState, line: string) => say(EMPTY_COPILOT_SESSION, state, line).text;

describe('nav overview', () => {
  it('shows where you are, an empty course and the numbered next hops', () => {
    expect(reply(buildCopilotState(), 'nav')).toBe(
      [
        'NAV · you are in Sol.',
        'Course: empty. It starts at Sol.',
        'Next from Sol:',
        '1. Kepler-186 · 3 LY · 1 EN · 3m · clear',
      ].join('\n')
    );
  });

  it('shows the course, its totals and what Energy allows', () => {
    const text = reply(buildCopilotState({ activeRoute: ['kepler-186'] }), 'open nav panel');
    expect(text).toContain('Course: Sol → Kepler-186 · 1 hop · 3 LY · 1 EN · 3m');
    expect(text).toContain('You have 100 EN — enough.');
    expect(text).toContain('Next from Kepler-186:\n1. Tesla · 4 LY');
  });

  it('answers the same for every way of opening it, without changing anything', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    const lines = ['nav', 'open nav', 'star map', "let's plan a new route", 'chart a course'];
    for (const line of lines) {
      const step = say(EMPTY_COPILOT_SESSION, state, line);
      expect(step.text, line).toContain('Course: Sol → Kepler-186');
      expect(step.state.activeRoute, line).toEqual(['kepler-186']);
    }
  });
});

describe('next hops and lanes keep the fog of war', () => {
  it('never names a system or lane the player has not charted', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186', 'tesla'] });
    for (const line of ['nav', 'next', 'lanes', 'systems', 'lanes of Tesla', 'planets in Sol']) {
      expect(reply(state, line), line).not.toContain('Ghost');
    }
  });

  it('says why there are no hops from a course end that is not scanned yet', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186', 'tesla'] });
    expect(reply(state, 'next')).toBe(
      'No lanes are charted from Tesla yet. Scan it when you arrive to chart them.'
    );
  });

  it('lists every charted lane once with its distance, marking the ones on the course', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(reply(state, 'lanes')).toBe(
      [
        'Charted lanes (2):',
        'Kepler-186 — Sol · 3 LY · clear · on course',
        'Kepler-186 — Tesla · 4 LY',
      ].join('\n')
    );
  });

  it('lists only the lanes of one system, nearest first', () => {
    const text = reply(buildCopilotState(), 'lanes of Kepler-186');
    expect(text).toBe(
      [
        'Lanes at Kepler-186 (2):',
        'Kepler-186 — Sol · 3 LY · clear',
        'Kepler-186 — Tesla · 4 LY',
      ].join('\n')
    );
    expect(reply(buildCopilotState(), 'lanes from Tesla')).toContain('Lanes at Tesla (1):');
  });

  it('lists the planets and moons of a charted system with their parent and scan state', () => {
    const step = say(EMPTY_COPILOT_SESSION, buildCopilotState(), 'planets in Sol');
    expect(step.text).toContain('Sol has 2 bodies');
    expect(step.reply?.card?.rows).toEqual([
      { label: 'Planets', value: 'Earth (unscanned)' },
      { label: 'Moons', value: 'Luna (of Earth, unscanned)' },
    ]);
    expect(reply(buildCopilotState(), 'moons of Sol')).toContain('Sol has 2 bodies');
  });
});

describe('the text lists match the known map on a generated sector', () => {
  it('lists exactly the charted systems and lanes, and no hidden system, as the map grows', () => {
    let state = createInitialGameState('sol-prime-001');
    for (let step = 0; step < 8; step += 1) {
      const known = buildKnownMapView(state);
      const hidden = Object.values(state.universeNodes)
        .filter((node) => !(node.id in known.nodes))
        .map((node) => node.name);
      const lanes = reply(state, 'lanes');
      const systems = reply(state, 'systems');
      expect(
        known.edges.length === 0 || lanes.includes(`Charted lanes (${known.edges.length}):`)
      ).toBe(true);
      expect(Object.values(known.nodes).every((node) => systems.includes(node.name))).toBe(true);
      for (const name of hidden) {
        for (const text of [lanes, systems, reply(state, 'nav')]) {
          expect(text, name).not.toContain(name);
        }
      }
      const move = navQuickPrompts(state).find(
        (chip) => chip.startsWith('add ') || chip === 'scan'
      );
      if (move === undefined) break;
      state = say(EMPTY_COPILOT_SESSION, state, move).state;
    }
  });
});

describe('building a course hop by hop', () => {
  it('appends the numbered hop and prints the next list from the new course end', () => {
    const first = say(EMPTY_COPILOT_SESSION, buildCopilotState(), 'add 1');
    expect(first.state.activeRoute).toEqual(['kepler-186']);
    expect(first.text).toContain('Route plotted to Kepler-186.');
    expect(first.text).toContain('Next from Kepler-186:\n1. Tesla · 4 LY');
    const second = say(first.session, first.state, 'add 1');
    expect(second.state.activeRoute).toEqual(['kepler-186', 'tesla']);
  });

  it('refuses a number that is not on the list', () => {
    const step = say(EMPTY_COPILOT_SESSION, buildCopilotState(), 'add 7');
    expect(step.state.activeRoute).toEqual([]);
    expect(step.text).toContain('no #7');
  });

  it('starts a new course by clearing the old one at once and listing where to start', () => {
    const step = say(
      EMPTY_COPILOT_SESSION,
      buildCopilotState({ activeRoute: ['kepler-186'] }),
      'new course'
    );
    expect(step.state.activeRoute).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(step.text).toContain('Course cleared.');
    expect(step.text).toContain('Next from Sol:');
  });

  it('with nothing plotted, a new course only lists the first stops', () => {
    const step = say(EMPTY_COPILOT_SESSION, buildCopilotState(), 'start a new route');
    expect(step.session.pending).toBeNull();
    expect(step.text).toContain('Pick your first stop.');
  });

  it('refuses to plan on a screen that locks the route, but still lists', () => {
    const locked = buildCopilotState({ gamePhase: 'INSTALL_GATE' });
    expect(reply(locked, 'new course')).toContain('locked');
    expect(reply(locked, 'nav')).toContain('Next from Sol:');
    expect(navQuickPrompts(locked)).toEqual([]);
  });

  it('never runs a new course from a question, a negation or a condition', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    for (const line of [
      'should I start a new course?',
      "don't start a new course",
      'if I start a new course',
    ]) {
      expect(say(EMPTY_COPILOT_SESSION, state, line).state.activeRoute, line).toEqual([
        'kepler-186',
      ]);
    }
  });
});

describe('quick prompts', () => {
  it('offer the hops to add, then the warp, undo and new course once a course exists', () => {
    expect(navQuickPrompts(buildCopilotState())).toEqual(['add Kepler-186']);
    expect(navQuickPrompts(buildCopilotState({ activeRoute: ['kepler-186'] }))).toEqual([
      'add Tesla',
      'warp',
      'undo',
      'new course',
    ]);
  });

  it('offer the scan when the ship is at an unscanned system with no lanes charted', () => {
    const state = buildCopilotState({ scannedSystemIds: [] });
    expect(navQuickPrompts(state)).toContain('scan');
  });

  it('leave out warp when the first hop costs more Energy than the ship has', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'], currentEnergy: 0 });
    expect(navQuickPrompts(state)).not.toContain('warp');
  });

  it('ride on the reply of every course command', () => {
    const state = buildCopilotState();
    for (const line of ['nav', 'next', 'lanes', 'lanes of Sol', 'route', 'add 1', 'new course']) {
      expect(say(EMPTY_COPILOT_SESSION, state, line).reply?.quickPrompts, line).toBeDefined();
    }
  });

  it('are all valid lines on a real generated map, step by step', () => {
    let state = createInitialGameState('sol-prime-001');
    for (let step = 0; step < 8; step += 1) {
      for (const chip of navQuickPrompts(state)) {
        const command = parseCopilotCommand(chip, state)?.command;
        expect(command, `${chip} at step ${step}`).toBeTruthy();
        if (command) {
          const plan = planCopilotCommand(command, state);
          expect(plan.blocked, `${chip} at step ${step}`).toBeNull();
          expect(plan.actions.length, `${chip} at step ${step}`).toBeGreaterThan(0);
        }
      }
      const first = navQuickPrompts(state).find(
        (chip) => chip.startsWith('add ') || chip === 'scan'
      );
      if (first === undefined) break;
      state = say(EMPTY_COPILOT_SESSION, state, first).state;
    }
  });
});

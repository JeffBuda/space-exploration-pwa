import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { replay } from '@/engine/minigames/replay';
import { createFakeFrames } from '@/test/fakeFrames';
import { capitalEncounterConfigFor } from '../config';
import { CAPITAL_ENCOUNTER_SIM } from '../sim';
import { CAPITAL_ENCOUNTER_UI } from './capitalEncounterUi';

const KEY = 'container::capital::1';
const FRAME_MS = 17;
const config = capitalEncounterConfigFor(KEY);

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <CAPITAL_ENCOUNTER_UI.Container
      kind="CAPITAL_ENCOUNTER"
      runKey={KEY}
      dispatch={dispatch}
      frames={frames}
      bodyName=""
    />
  );
  const clock = { now: 0 };
  const play = (count: number) => {
    act(() => {
      for (let i = 0; i <= count; i += 1) {
        clock.now += FRAME_MS;
        frames.emit(clock.now);
      }
    });
  };
  return { dispatch, play };
}

const fire = () => screen.getByRole('button', { name: 'FIRE' });

describe('Capital Encounter on the host', () => {
  it('shows the enemy, the turn and the reactor before the first frame', () => {
    setup();
    expect(screen.getByText(`Turn 1 / ${String(config.turnCap)}`)).toBeInTheDocument();
    expect(screen.getByText('Reactor')).toBeInTheDocument();
    expect(fire()).toBeEnabled();
  });

  it('moves a dial and aims at a system', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Lower Shields' }));
    expect(screen.getByText('9 / 10 EN')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Beam/ }));
    expect(screen.getByRole('button', { name: /^Beam/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: /^Hull/ }));
    expect(screen.getByRole('button', { name: /^Hull/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('moves every dial up and down within the reactor', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Lower Beam' }));
    await userEvent.click(screen.getByRole('button', { name: 'Lower Missiles' }));
    expect(screen.getByText('8 / 10 EN')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Raise Missiles' }));
    await userEvent.click(screen.getByRole('button', { name: 'Raise Beam' }));
    expect(screen.getByText('10 / 10 EN')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Raise Shields' })).toBeDisabled();
  });

  it('charges the toggles to the reactor before the dials', async () => {
    setup();
    const pd = screen.getByRole('button', { name: /^Point defense/ });
    const jump = screen.getByRole('button', { name: /^Jump 0\/2/ });
    expect(screen.getByRole('button', { name: /^Repair/ })).toBeDisabled();
    await userEvent.click(pd);
    await userEvent.click(jump);
    expect(pd).toHaveAttribute('aria-pressed', 'true');
    expect(jump).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('10 / 10 EN')).toBeInTheDocument();
    await userEvent.click(pd);
    expect(pd).toHaveAttribute('aria-pressed', 'false');
  });

  it('resolves one turn per fire, however fast the taps come', async () => {
    const { play } = setup();
    await userEvent.dblClick(fire());
    play(10);
    expect(screen.getByText(/^Turn 1: you dealt/)).toBeInTheDocument();
    expect(screen.getByText(`Turn 2 / ${String(config.turnCap)}`)).toBeInTheDocument();
  });

  it('fights to the end and submits a log that replays to a verdict', async () => {
    const { dispatch, play } = setup();
    for (let turn = 0; turn < config.turnCap && dispatch.mock.calls.length === 0; turn += 1) {
      await userEvent.click(fire());
      play(10);
    }
    expect(dispatch).toHaveBeenCalledTimes(1);
    const [action] = dispatch.mock.calls[0];
    if (action.type !== 'MINIGAME_SUBMIT') throw new Error(`unexpected action ${action.type}`);
    const { log } = action.payload;
    expect(log.events.length).toBeLessThanOrEqual(config.turnCap);
    const verdict = replay(CAPITAL_ENCOUNTER_SIM, config, log);
    expect(verdict.finalMode).not.toBe('ORDERS');
  });
});

function Briefing() {
  const instructions = CAPITAL_ENCOUNTER_UI.useInstructionsFor({
    runKey: KEY,
    bodyName: '',
    stakes: '',
  });
  return (
    <p>{`${instructions.title}: ${instructions.stakes ?? ''} ${instructions.body.join(' ')}`}</p>
  );
}

describe('Capital Encounter on the shared screens', () => {
  it('words the briefing and the Flip a Quark label from the run', () => {
    render(<Briefing />);
    expect(screen.getByText(/^Capital Encounter: Win: \d+ credits/)).toBeInTheDocument();
    expect(CAPITAL_ENCOUNTER_UI.rollText()).toBe('Flip a Quark (71+ wins)');
    expect(CAPITAL_ENCOUNTER_UI.rollText(50)).toBe('Flip a Quark (50+ wins)');
  });

  it('sums up a held loss for the results screen', () => {
    const lines = CAPITAL_ENCOUNTER_UI.summarizeHeld({
      result: { kind: 'CAPITAL_ENCOUNTER', context: '', won: false, finalMode: 'STRUCK' },
      outcome: { key: KEY },
    });
    expect(lines).toEqual([
      'Your weapons were silenced and you struck your colours.',
      'You lost all of your cargo.',
    ]);
  });
});

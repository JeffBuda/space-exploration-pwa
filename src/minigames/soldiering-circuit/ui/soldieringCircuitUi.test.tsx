import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { createFakeFrames } from '@/test/fakeFrames';
import { soldieringCircuitConfigFor } from '../config';
import { ALL_GATE_IDS } from '../constants';
import { SOLDIERING_CIRCUIT_BINDING } from '../def';
import type { GateId } from '../types';
import { SOLDIERING_CIRCUIT_UI } from './soldieringCircuitUi';

const FRAME_MS = 17;
const WINDOW_FRAMES = 1100;
const RUN_KEY = 'container::soldiering-circuit::1';
const CONFIG = soldieringCircuitConfigFor(RUN_KEY);

const gateButton = (gate: GateId) =>
  screen.getByRole('button', { name: new RegExp(`gate ${gate}:`, 'i') });

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <SOLDIERING_CIRCUIT_UI.Container
      kind="SOLDIERING_CIRCUIT"
      runKey={RUN_KEY}
      dispatch={dispatch}
      frames={frames}
      bodyName=""
      safety="Safe"
    />
  );
  let clock = 0;
  const play = (count: number) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) {
        clock += FRAME_MS;
        frames.emit(clock);
      }
    });
  return { dispatch, play };
}

describe('Soldiering on the host', () => {
  it('shows one junction button per gate of the generated circuit, before the first frame', () => {
    setup();
    const buttons = screen.getAllByRole('button', { name: /^gate g/i });
    expect(buttons).toHaveLength(CONFIG.activeGateIds.length);
    CONFIG.activeGateIds.forEach((gate) => {
      const bus = CONFIG.initialThrows[gate] === 1 ? 'BUS A' : 'BUS B';
      expect(gateButton(gate)).toHaveAccessibleName(new RegExp(bus));
    });
  });

  it('swings a junction once the clock runs', () => {
    const { play } = setup();
    const gate = CONFIG.activeGateIds[1];
    const before = CONFIG.initialThrows[gate] === 1 ? 'BUS A' : 'BUS B';
    play(2);
    fireEvent.click(gateButton(gate));
    play(4);
    expect(gateButton(gate)).not.toHaveAccessibleName(new RegExp(before));
  });

  it('locks the circuit when the player swings the junctions the way the oracle does', () => {
    const { play } = setup();
    const plan = SOLDIERING_CIRCUIT_BINDING.solve(RUN_KEY).events;
    play(2);
    plan.forEach(({ input: [index] }) => {
      fireEvent.click(gateButton(ALL_GATE_IDS[index]));
      play(2);
    });
    play(2);
    expect(screen.getByRole('status')).toHaveTextContent('Continuity locked');
    expect(screen.getByText('SINK')).toBeInTheDocument();
  });

  it('submits the log when the window closes with no swings', () => {
    const { dispatch, play } = setup();
    play(WINDOW_FRAMES);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'MINIGAME_SUBMIT' }));
  });

  it('supplies the shared stage shell its instructions and result summary', () => {
    const descriptor = SOLDIERING_CIRCUIT_UI.useInstructionsFor({
      runKey: RUN_KEY,
      bodyName: '',
      safety: 'Safe',
      stakes: '',
    });
    expect(descriptor.title).toBe('Soldiering Circuit');
    expect(descriptor.body.join(' ')).toMatch(/from SRC to SINK/);
    expect(descriptor.body.join(' ')).toMatch(/FAULT_GND/);
    expect(
      SOLDIERING_CIRCUIT_UI.summarizeHeld({
        result: { kind: 'SOLDIERING_CIRCUIT', context: '', won: true, finalMode: 'LOCKED' },
        outcome: { finalState: { gateThrows: CONFIG.initialThrows } },
      })
    ).toHaveLength(1);
    expect(
      SOLDIERING_CIRCUIT_UI.summarizeHeld({
        result: { kind: 'SOLDIERING_CIRCUIT', context: '', won: true, finalMode: 'ASSIST' },
        outcome: { assisted: true },
      })
    ).toEqual([]);
  });

  it('offers the d100 skip in its dock', () => {
    render(<SOLDIERING_CIRCUIT_UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Flip a Quark/ })).toBeInTheDocument();
  });
});

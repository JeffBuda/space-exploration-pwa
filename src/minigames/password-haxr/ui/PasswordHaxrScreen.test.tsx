import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PASSWORD_HAXR_SIM as sim } from '../sim';
import type { HaxrConfig, HaxrSimState } from '../types';
import { PasswordHaxrScreen } from './PasswordHaxrScreen';

const CONFIG: HaxrConfig = { code: [7, 0, 2, 10, 4, 17], timeLimitSeconds: 40 };
const START = sim.init(CONFIG);
const MID: HaxrSimState = [7, 0, 25, 24].reduce(
  (state, letter) => sim.step(CONFIG, state, { letter }),
  START
);

function show(state: HaxrSimState, stage: 'playing' | 'done', reduced = false) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: reduced && query.includes('reduce'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList
  );
  const onGuess = vi.fn();
  render(<PasswordHaxrScreen config={CONFIG} state={state} stage={stage} onGuess={onGuess} />);
  return { onGuess };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PasswordHaxrScreen', () => {
  it('lays out the QWERTY rows with inert ENTER and BACKSPACE keys, and reports a guess', () => {
    const { onGuess } = show(START, 'playing');
    const keypad = within(screen.getByRole('group', { name: 'Letter keypad' }));
    const names = keypad.getAllByRole('button').map((key) => key.getAttribute('aria-label'));
    expect(names).toEqual([
      ...'QWERTYUIOP'.split('').map((char) => `Guess ${char}`),
      ...'ASDFGHJKL'.split('').map((char) => `Guess ${char}`),
      'Enter',
      ...'ZXCVBNM'.split('').map((char) => `Guess ${char}`),
      'Backspace',
    ]);
    expect(keypad.getByRole('button', { name: 'Enter' })).toBeDisabled();
    expect(keypad.getByRole('button', { name: 'Backspace' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Guess Q' }));
    expect(onGuess).toHaveBeenCalledExactlyOnceWith(16);
    expect(screen.getByRole('button', { name: 'Guess Q' }).className).toContain('min-h-[44px]');
  });

  it('dims the letters ruled out in the active slot', () => {
    show(MID, 'playing');
    expect(screen.getByRole('button', { name: 'Z, ruled out' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Y, ruled out' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Guess A' })).toBeEnabled();
  });

  it('draws two groups of three slots with locked letters', () => {
    show(MID, 'playing');
    const slots = within(screen.getByRole('group', { name: 'Cipher code' }));
    expect(slots.getAllByRole('list')).toHaveLength(2);
    expect(slots.getAllByRole('listitem')).toHaveLength(6);
    expect(slots.getByText('Slot 1 of 6: H locked')).toBeInTheDocument();
  });

  it('shows no briefing overlay in play: the keypad is live and the TTL countdown reads', () => {
    show(START, 'playing');
    expect(screen.queryByRole('button', { name: 'Start Breach' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guess A' })).toBeEnabled();
    expect(screen.getByText('TTL 40.0s')).toBeInTheDocument();
  });

  it('turns the keypad off once the run is over', () => {
    show(MID, 'done');
    expect(screen.getByRole('button', { name: 'Guess A' })).toBeDisabled();
  });

  it('holds the glyphs of uncracked slots still under reduced motion', () => {
    show(START, 'playing', true);
    const glyphs = within(screen.getByRole('group', { name: 'Cipher code' }))
      .getAllByRole('listitem')
      .map((slot) => slot.querySelector('[aria-hidden="true"]')?.textContent);
    expect(glyphs).toEqual(['?', '?', '?', '?', '?', '?']);
  });

  it('announces the last guess in a polite status region', () => {
    show(MID, 'playing');
    expect(screen.getByRole('status')).toHaveTextContent('Y is not in slot 3. Try another letter.');
  });
});

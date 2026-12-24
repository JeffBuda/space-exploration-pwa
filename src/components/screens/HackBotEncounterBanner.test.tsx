import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { HackBotEncounterBanner } from './HackBotEncounterBanner';
import { expectNoNpcWord } from '@/test/noNpcCopy';

function bot(overrides: Partial<HackBotRecord>): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      route: ['sol-earth-port', 'alpha-ring-port'],
      phaseSeconds: 0,
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    }),
    ...overrides,
  };
}

function renderBanner(bots: readonly HackBotRecord[], affordable = true) {
  const onBreach = vi.fn();
  const view = render(
    <HackBotEncounterBanner
      bots={bots}
      breach={{ costCredits: 1000, affordable }}
      onBreach={onBreach}
    />
  );
  return { onBreach, view };
}

describe('HackBotEncounterBanner', () => {
  it('renders nothing when no freighter is docked here', () => {
    const { view } = renderBanner([]);
    expect(view.container).toBeEmptyDOMElement();
  });

  it('offers a breach with its credit cost to an unhacked freighter', async () => {
    const { onBreach } = renderBanner([bot({ id: 'a', hijacked: false })]);
    await userEvent.click(screen.getByRole('button', { name: 'Hack Bot (1000 cr)' }));
    expect(onBreach).toHaveBeenCalledWith('a');
  });

  it('disables the breach when the player cannot pay for it', () => {
    renderBanner([bot({ id: 'a', hijacked: false })], false);
    expect(screen.getByRole('button', { name: 'Hack Bot (1000 cr)' })).toBeDisabled();
  });

  it('says so after a failed breach and still offers another', () => {
    renderBanner([bot({ id: 'a', hijacked: false, breachAttempts: 1 })]);
    expect(screen.getByText(/The breach failed/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hack Bot (1000 cr)' })).toBeEnabled();
  });

  it('points a hacked freighter to Comms instead of breaching it again', () => {
    renderBanner([bot({ id: 'a', hijacked: true, status: 'FAULT' })]);
    expect(screen.getByText('FAULT')).toBeInTheDocument();
    expect(screen.getByText(/Edit it in Comms/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders no NPC wording in visible text', () => {
    renderBanner([bot({ id: 'a', hijacked: false })]);
    expectNoNpcWord(document.body.textContent);
  });
});

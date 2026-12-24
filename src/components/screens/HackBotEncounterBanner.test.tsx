import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { HackBotEncounterBanner } from './HackBotEncounterBanner';

function bot(overrides: Partial<HackBotRecord>): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      currentNodeId: 'sol-earth-port',
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    }),
    ...overrides,
  };
}

function renderBanner(bots: readonly HackBotRecord[], inTransit = false) {
  const handlers = { onStartBreach: vi.fn(), onOpenEditor: vi.fn() };
  const view = render(
    <HackBotEncounterBanner
      bots={bots}
      currentNodeId="sol-earth-port"
      inTransit={inTransit}
      {...handlers}
    />
  );
  return { ...handlers, view };
}

describe('HackBotEncounterBanner', () => {
  it('renders nothing while in transit, even for a co-located bot', () => {
    const { view } = renderBanner([bot({ id: 'a' })], true);
    expect(view.container).toBeEmptyDOMElement();
  });

  it('offers Breach Transponder to an unhacked co-located freighter', async () => {
    const { onStartBreach } = renderBanner([bot({ id: 'a', hijacked: false })]);
    await userEvent.click(screen.getByRole('button', { name: 'Breach Transponder' }));
    expect(onStartBreach).toHaveBeenCalledWith('a');
  });

  it('offers Open Hack Bot with the status to an already hacked co-located bot', async () => {
    const { onOpenEditor } = renderBanner([bot({ id: 'a', hijacked: true, status: 'FAULT' })]);
    expect(screen.getByText('FAULT')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Hack Bot' }));
    expect(onOpenEditor).toHaveBeenCalledWith('a');
  });

  it('ignores a freighter at another node', () => {
    const { view } = renderBanner([bot({ id: 'far', currentNodeId: 'alpha-ring-port' })]);
    expect(view.container).toBeEmptyDOMElement();
  });

  it('renders no NPC wording in visible text', () => {
    renderBanner([bot({ id: 'a', hijacked: false })]);
    expect(document.body.textContent).not.toMatch(/\bnpc\b/i);
  });
});

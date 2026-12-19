import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { FinancialLedgerEntry } from '@/engine/gameStateMachine.types';
import { FinancialLog } from './FinancialLog';

const entry = (overrides: Partial<FinancialLedgerEntry>): FinancialLedgerEntry => ({
  id: 'e',
  timestampElapsedSeconds: 3600,
  kind: 'OTHER',
  deltaCredits: 0,
  balanceAfter: 500,
  systemId: 'sol',
  description: '',
  ...overrides,
});

describe('FinancialLog: mining colony entries', () => {
  it('lists colony establishment and hourly profit-share payouts with their signed amounts', () => {
    const entries = [
      entry({
        id: 'est',
        kind: 'COLONY_ESTABLISH',
        deltaCredits: -500,
        balanceAfter: 500,
        description: 'Established mining colony on Earth (-500 CR)',
      }),
      entry({
        id: 'pay',
        kind: 'COLONY_PAYOUT',
        deltaCredits: 12,
        balanceAfter: 512,
        description: 'Profit share from Earth colony (+12 CR)',
      }),
    ];
    render(<FinancialLog entries={entries} />);
    expect(screen.getByText('COLONY ESTABLISH')).toBeInTheDocument();
    expect(screen.getByText('COLONY PAYOUT')).toBeInTheDocument();
    expect(screen.getByText(/-500 CR · Established mining colony/)).toBeInTheDocument();
    expect(screen.getByText(/\+12 CR · Profit share from Earth colony/)).toBeInTheDocument();
  });
});

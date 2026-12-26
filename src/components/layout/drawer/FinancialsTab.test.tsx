import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FINANCIALS } from '@/test/financialsView';
import { FinancialsTab } from './FinancialsTab';

describe('FinancialsTab', () => {
  it('lists assets, liabilities and the net worth they leave', () => {
    render(<FinancialsTab view={FINANCIALS} />);
    const assets = screen.getByRole('region', { name: 'Assets' });
    expect(within(assets).getByText('1,200 CR')).toBeInTheDocument();
    expect(within(assets).getByText('Total assets')).toBeInTheDocument();
    const liabilities = screen.getByRole('region', { name: 'Liabilities' });
    expect(within(liabilities).getByText('800 CR')).toBeInTheDocument();
    expect(within(liabilities).getByText('840 CR')).toBeInTheDocument();
    const net = screen.getByLabelText('Net worth');
    expect(within(net).getByText('660 CR')).toHaveClass('text-success');
  });

  it('caps the statement width on desktop so values stay next to their labels', () => {
    render(<FinancialsTab view={FINANCIALS} />);
    expect(screen.getByTestId('financials-tab')).toHaveClass('lg:max-w-md');
  });

  it('shows a negative net worth as a debt', () => {
    render(<FinancialsTab view={{ ...FINANCIALS, netWorthCredits: -90 }} />);
    expect(within(screen.getByLabelText('Net worth')).getByText('-90 CR')).toHaveClass(
      'text-danger'
    );
  });

  it('shows the next hour of bills and flags a short runway', () => {
    render(<FinancialsTab view={{ ...FINANCIALS, runwayHours: 1 }} />);
    const outlook = screen.getByRole('region', { name: 'Hourly outlook' });
    expect(within(outlook).getByText('17 CR')).toBeInTheDocument();
    expect(within(outlook).getByText('1h')).toHaveClass('text-warning');
  });

  it('says so when no data has been wired in', () => {
    render(<FinancialsTab />);
    expect(screen.getByText('No financial data yet')).toBeInTheDocument();
  });
});

describe('FinancialsTab mining colonies', () => {
  it('lists the established colonies folded away until opened', async () => {
    render(<FinancialsTab view={FINANCIALS} />);
    const toggle = screen.getByRole('button', { name: /Mining colonies \(2\)/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Established colonies' })).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const rows = within(screen.getByRole('list', { name: 'Established colonies' })).getAllByRole(
      'listitem'
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Earth');
    expect(rows[0]).toHaveTextContent('5% share');
    expect(rows[0]).toHaveTextContent('80 CR/hr');
    expect(rows[0]).toHaveTextContent('240 CR');
    expect(rows[1]).toHaveTextContent('Mars');
  });

  it('folds the list away again', async () => {
    render(<FinancialsTab view={FINANCIALS} />);
    const toggle = screen.getByRole('button', { name: /Mining colonies/ });
    await userEvent.click(toggle);
    await userEvent.click(toggle);
    expect(screen.queryByRole('list', { name: 'Established colonies' })).not.toBeInTheDocument();
  });

  it('shows no colonies section for a ship without one', () => {
    render(<FinancialsTab view={{ ...FINANCIALS, colonies: [] }} />);
    expect(screen.queryByRole('region', { name: 'Mining colonies' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mining colonies/ })).not.toBeInTheDocument();
  });
});

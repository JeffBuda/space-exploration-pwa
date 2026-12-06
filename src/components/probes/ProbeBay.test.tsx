import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProbeBay } from './ProbeBay';

const owned = { recon: 2, survey: 0 };

async function renderOpen(credits: number, onBuy = vi.fn()) {
  render(<ProbeBay credits={credits} owned={owned} onBuy={onBuy} />);
  await userEvent.click(screen.getByRole('button', { name: /^Probe Bay/ }));
  return onBuy;
}

describe('ProbeBay', () => {
  it('is collapsed to one row showing the owned total until opened', async () => {
    render(<ProbeBay credits={500} owned={owned} onBuy={vi.fn()} />);
    expect(screen.queryByTestId('probe-bay-row-recon')).not.toBeInTheDocument();
    expect(screen.getByText('Owned: 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Probe Bay/ }));
    expect(screen.getByTestId('probe-bay-row-recon')).toBeInTheDocument();
  });

  it('lists both tiers with cost, range and owned count', async () => {
    await renderOpen(500);
    const recon = screen.getByTestId('probe-bay-row-recon');
    expect(within(recon).getByText('Recon Probe')).toBeInTheDocument();
    expect(within(recon).getByText(/10 LY range/)).toBeInTheDocument();
    expect(within(recon).getByText('Owned: 2')).toBeInTheDocument();
    const survey = screen.getByTestId('probe-bay-row-survey');
    expect(within(survey).getByText(/15 LY range/)).toBeInTheDocument();
    expect(within(survey).getByText('Owned: 0')).toBeInTheDocument();
  });

  it('buys the tier whose button was tapped', async () => {
    const onBuy = await renderOpen(500);
    await userEvent.click(screen.getByRole('button', { name: 'Buy Survey Probe for 120 CR' }));
    expect(onBuy).toHaveBeenCalledWith('survey');
  });

  it('disables a tier the player cannot afford', async () => {
    await renderOpen(100);
    expect(screen.getByRole('button', { name: 'Buy Recon Probe for 45 CR' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Buy Survey Probe for 120 CR' })).toBeDisabled();
  });

  it('can buy with exactly enough credits', async () => {
    await renderOpen(45);
    expect(screen.getByRole('button', { name: 'Buy Recon Probe for 45 CR' })).toBeEnabled();
  });
});

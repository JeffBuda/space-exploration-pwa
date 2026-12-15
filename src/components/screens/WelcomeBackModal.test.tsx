import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WelcomeBackModal, type AwaySection } from './WelcomeBackModal';

const sections: AwaySection[] = [
  {
    id: 'summary',
    title: 'While you were away',
    rows: [
      { id: 'summary-energy', text: 'Energy +37 EN', detail: 'Now 80 / 100 EN' },
      {
        id: 'summary-credits',
        text: 'Expenses -48 CR',
        detail: 'Maintenance -48 CR · Balance 200 CR',
      },
      {
        id: 'summary-codex',
        text: 'Codex 12 / 118 discovered',
        detail: '106 elements remaining to find',
      },
      { id: 'summary-contracts', text: '1 contract expired', detail: '0 active contracts held' },
    ],
  },
  {
    id: 'finished',
    title: 'Finished',
    rows: [{ id: 'mined', text: 'Mined 960 × Iron', badge: '★ New' }],
  },
  { id: 'gained', title: 'Gained', rows: [{ id: 'energy', text: '+37 EN' }] },
  {
    id: 'waiting',
    title: 'Waiting',
    rows: [{ id: 'job', text: 'Deliver Amara Okafor', detail: 'Ready here · +228 CR' }],
  },
  {
    id: 'lost',
    title: 'Lost',
    rows: [{ id: 'x', text: 'Contract expired: 5 Fe', detail: 'Deposit forfeited -48 CR' }],
  },
];

const base = { open: true, onClose: vi.fn(), offlineDurationDHMS: '1h 5m', sections };

describe('WelcomeBackModal', () => {
  it('renders nothing while closed', () => {
    render(<WelcomeBackModal {...base} open={false} />);
    expect(screen.queryByText('Welcome Back!')).not.toBeInTheDocument();
  });

  it('shows the duration and the four sections with their rows', () => {
    render(<WelcomeBackModal {...base} />);
    expect(screen.getByText('Welcome Back!')).toBeInTheDocument();
    const away = screen.getByText('Away for 1h 5m');
    expect(away).toBeInTheDocument();
    // The time away is the headline: big tabular numbers, not the small description line.
    expect(away).toHaveClass('text-2xl', 'font-bold', 'tabular-nums');
    for (const title of ['While you were away', 'Finished', 'Gained', 'Waiting', 'Lost']) {
      expect(screen.getByRole('region', { name: title })).toBeInTheDocument();
    }
    const finished = within(screen.getByRole('region', { name: 'Finished' }));
    expect(finished.getByText('Mined 960 × Iron')).toBeInTheDocument();
    expect(finished.getByText('★ New')).toBeInTheDocument();
    expect(screen.getByText('Ready here · +228 CR')).toBeInTheDocument();
  });

  it('says so when nothing happened', () => {
    render(<WelcomeBackModal {...base} sections={[]} />);
    expect(screen.getByText('Nothing changed while you were away.')).toBeInTheDocument();
  });

  it('without a CTA, Resume is the only button and dismisses', async () => {
    const onClose = vi.fn();
    render(<WelcomeBackModal {...base} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('with a CTA, Resume is the primary button and the next move sits beside it', async () => {
    const onClose = vi.fn();
    const onPress = vi.fn();
    render(<WelcomeBackModal {...base} onClose={onClose} cta={{ label: 'Mine Sol b', onPress }} />);
    const footerButtons = screen
      .getAllByRole('button')
      .filter((button) => button.textContent !== 'Close')
      .map((button) => button.textContent);
    expect(footerButtons).toEqual(['Resume', 'Mine Sol b']);
    await userEvent.click(screen.getByRole('button', { name: 'Mine Sol b' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape dismisses like Resume', async () => {
    const onClose = vi.fn();
    render(<WelcomeBackModal {...base} onClose={onClose} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

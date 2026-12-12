import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MissionBriefScreen } from './MissionBriefScreen';

describe('MissionBriefScreen', () => {
  it('states the premise, the three-step loop and the check-in rhythm', () => {
    render(<MissionBriefScreen />);
    expect(screen.getByRole('heading', { name: 'Fill the periodic table.' })).toBeInTheDocument();
    expect(screen.getByText('118 elements')).toBeInTheDocument();
    const steps = within(screen.getByRole('list', { name: 'How to play' })).getAllByRole(
      'listitem'
    );
    expect(steps.map((s) => s.textContent)).toEqual([
      expect.stringContaining('Scan worlds'),
      expect.stringContaining('Mine & discover'),
      expect.stringContaining('Take contracts'),
    ]);
    expect(screen.getByText(/1–3 minute check-ins/)).toBeInTheDocument();
    expect(screen.getByText(/mining continues while you're away/)).toBeInTheDocument();
  });

  it('opens the storage warning from How? and closes it again', async () => {
    render(<MissionBriefScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'How?' }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText(/after 7 days/)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('dismisses the install tip without touching the brief', async () => {
    render(<MissionBriefScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss install tip' }));
    expect(screen.queryByText('Add to Home Screen')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'How?' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fill the periodic table.' })).toBeInTheDocument();
  });
});

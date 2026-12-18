import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SCREEN_HELP_CONTENT, TAB_HELP_CONTENT } from '@/lib/screenHelpContent';
import { ScreenHelpButton } from './ScreenHelp';

describe('ScreenHelpButton', () => {
  it('shows a Help pill with at least a 44px touch target', () => {
    render(<ScreenHelpButton content={SCREEN_HELP_CONTENT['spaceport-welcome']} />);
    const pill = screen.getByRole('button', { name: 'Help' });
    expect(pill).toHaveTextContent('Help');
    expect(pill.className).toContain('min-h-[44px]');
    expect(pill.className).toContain('min-w-[44px]');
  });

  it('opens contextual guidance titled by the current screen and closes on Close', async () => {
    render(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT['spaceport-welcome']}
        title="Spaceport Arrival"
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Spaceport Arrival' });
    expect(within(dialog).getByText(/Recharge here while you plan trade/)).toBeInTheDocument();
    expect(within(dialog).getByText('Where you can go next')).toBeInTheDocument();
    expect(within(dialog).getByText('Visit the Market:')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close help' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on Escape and on the dialog close button', async () => {
    render(<ScreenHelpButton content={SCREEN_HELP_CONTENT.fallback} title="Somewhere" />);
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the expanded drawer tab guidance instead of the screen guidance', async () => {
    render(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT['spaceport-welcome']}
        title="Spaceport Arrival"
        tabHelp={TAB_HELP_CONTENT.nav}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Map' });
    expect(within(dialog).getByText(/interactive chart of known star systems/)).toBeInTheDocument();
    expect(within(dialog).getByText('Build & Set Course:')).toBeInTheDocument();
    expect(
      within(dialog).queryByText(/Recharge here while you plan trade/)
    ).not.toBeInTheDocument();
  });

  it('keeps the guidance resolved at tap time while the dialog is open', async () => {
    const { rerender } = render(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT.fallback}
        title="Somewhere"
        tabHelp={TAB_HELP_CONTENT.nav}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    rerender(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT.fallback}
        title="Somewhere"
        tabHelp={TAB_HELP_CONTENT.cargo}
      />
    );
    expect(screen.getByRole('dialog', { name: 'Map' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close help' }));
    // The next tap resolves fresh against the now-expanded Hold tab.
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByRole('dialog', { name: 'Hold' })).toBeInTheDocument();
  });

  it('falls back to the entry title and generic copy when no screen title is given', async () => {
    render(<ScreenHelpButton content={SCREEN_HELP_CONTENT['in-transit']} />);
    // The pill does not open anything until tapped.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Star Travel' });
    expect(within(dialog).getByText(/warp transit between star systems/)).toBeInTheDocument();
  });
});

describe('ScreenHelpButton on the StarBot sub-tab', () => {
  it('lists every StarBot command example, grouped by intent, below the summary', async () => {
    render(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT.fallback}
        title="StarBot"
        tabHelp={TAB_HELP_CONTENT.chat}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'StarBot' });
    const examples = within(dialog).getByRole('region', { name: 'StarBot command examples' });
    expect(within(examples).getByRole('region', { name: 'Ship and chat' })).toBeInTheDocument();
    expect(within(examples).getByRole('region', { name: 'Conversation' })).toBeInTheDocument();
    expect(within(examples).getAllByText('what time is it').length).toBeGreaterThan(0);
    expect(within(examples).getAllByText('save transcript to file').length).toBeGreaterThan(0);
    expect(within(examples).getByText('(send status first)', { exact: false })).toBeInTheDocument();
  });

  it('scrolls the guidance and keeps the Close button outside the scrolling area', async () => {
    render(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT.fallback}
        title="StarBot"
        tabHelp={TAB_HELP_CONTENT.chat}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'StarBot' });
    const examples = within(dialog).getByRole('region', { name: 'StarBot command examples' });
    const scroller = examples.parentElement;
    expect(scroller?.className).toContain('overflow-y-auto');
    expect(scroller?.contains(within(dialog).getByRole('button', { name: 'Close help' }))).toBe(
      false
    );
  });

  it('shows no command examples on the other sub-tabs', async () => {
    render(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT.fallback}
        title="Map"
        tabHelp={TAB_HELP_CONTENT.nav}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Map' });
    expect(
      within(dialog).queryByRole('region', { name: 'StarBot command examples' })
    ).not.toBeInTheDocument();
  });
});

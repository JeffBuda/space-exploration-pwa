import { useState, type ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SCREEN_HELP_CONTENT, TAB_HELP_CONTENT } from '@/lib/screenHelpContent';
import { ScreenHelpButton } from './ScreenHelp';

type HarnessProps = Omit<ComponentProps<typeof ScreenHelpButton>, 'open' | 'onOpenChange'>;

/** Owns the open state the way a screen does, so each test can open and close the dialog. */
function Harness(props: HarnessProps) {
  const [open, setOpen] = useState(false);
  return <ScreenHelpButton {...props} open={open} onOpenChange={setOpen} />;
}

describe('ScreenHelpButton', () => {
  it('shows a Help pill with at least a 44px touch target', () => {
    render(<Harness content={SCREEN_HELP_CONTENT['spaceport-welcome']} />);
    const pill = screen.getByRole('button', { name: 'Help' });
    expect(pill).toHaveTextContent('Help');
    expect(pill.className).toContain('min-h-[44px]');
    expect(pill.className).toContain('min-w-[44px]');
  });

  it('opens contextual guidance titled by the current screen and closes on OK', async () => {
    render(
      <Harness content={SCREEN_HELP_CONTENT['spaceport-welcome']} title="Spaceport Arrival" />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Spaceport Arrival' });
    expect(within(dialog).getByText(/Recharge here while you plan trade/)).toBeInTheDocument();
    expect(within(dialog).getByText('Where you can go next')).toBeInTheDocument();
    expect(within(dialog).getByText('Visit the Market:')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lists what every map badge means on the Star Map screens, whatever is on the map', async () => {
    render(<Harness content={SCREEN_HELP_CONTENT['star-system-hub']} title="Star Map" />);
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const legend = within(screen.getByRole('dialog')).getByRole('region', {
      name: 'Map badges legend',
    });
    expect(within(legend).getByTestId('map-badge-key')).toHaveTextContent(
      /Delivery due.*Mining colony.*Hacked bot.*Freighter to breach/
    );
  });

  it('shows the same legend while underway, and none on other screens', async () => {
    const { unmount } = render(
      <Harness content={SCREEN_HELP_CONTENT['in-transit']} title="Star Travel" />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByTestId('map-badge-key')).toBeInTheDocument();
    unmount();
    render(<Harness content={SCREEN_HELP_CONTENT['spaceport-market']} title="Market" />);
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.queryByTestId('map-badge-key')).not.toBeInTheDocument();
  });

  it('no longer mentions the Edit and View switch on the Star Map', () => {
    const copy = SCREEN_HELP_CONTENT['star-system-hub'].nextSteps.join(' ');
    expect(copy).not.toMatch(/Edit|View/);
    expect(copy).toMatch(/Select:/);
  });

  it('shows no tutorial check when tutorial mode is off', async () => {
    render(<Harness content={SCREEN_HELP_CONTENT.fallback} title="Somewhere" />);
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('closes on Escape and on the dialog close button', async () => {
    render(<Harness content={SCREEN_HELP_CONTENT.fallback} title="Somewhere" />);
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the expanded drawer tab guidance instead of the screen guidance', async () => {
    render(
      <Harness
        content={SCREEN_HELP_CONTENT['spaceport-welcome']}
        title="Spaceport Arrival"
        tabHelp={TAB_HELP_CONTENT.achievements}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Milestones' });
    expect(within(dialog).getByText(/Your achievement ladder/)).toBeInTheDocument();
    expect(within(dialog).getByText('Track Progress:')).toBeInTheDocument();
    expect(
      within(dialog).queryByText(/Recharge here while you plan trade/)
    ).not.toBeInTheDocument();
  });

  it('keeps the guidance resolved at tap time while the dialog is open', async () => {
    const { rerender } = render(
      <Harness
        content={SCREEN_HELP_CONTENT.fallback}
        title="Somewhere"
        tabHelp={TAB_HELP_CONTENT.achievements}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    rerender(
      <Harness
        content={SCREEN_HELP_CONTENT.fallback}
        title="Somewhere"
        tabHelp={TAB_HELP_CONTENT.cargo}
      />
    );
    expect(screen.getByRole('dialog', { name: 'Milestones' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    // The next tap resolves fresh against the now-expanded Hold tab.
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByRole('dialog', { name: 'Hold' })).toBeInTheDocument();
  });

  it('falls back to the entry title and generic copy when no screen title is given', async () => {
    render(<Harness content={SCREEN_HELP_CONTENT['in-transit']} />);
    // The pill does not open anything until tapped.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Star Travel' });
    expect(within(dialog).getByText(/warp transit between star systems/)).toBeInTheDocument();
  });

  it('renders a controlled dialog: open follows the owner, and a close asks the owner', async () => {
    const onOpenChange = vi.fn();
    render(
      <ScreenHelpButton
        content={SCREEN_HELP_CONTENT.fallback}
        title="Somewhere"
        open
        onOpenChange={onOpenChange}
      />
    );
    expect(screen.getByRole('dialog', { name: 'Somewhere' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('ScreenHelpButton tutorial check', () => {
  it('shows the check on the screen guidance and saves it through OK', async () => {
    const onUnderstoodChange = vi.fn();
    render(
      <Harness
        content={SCREEN_HELP_CONTENT['spaceport-welcome']}
        title="Spaceport Arrival"
        tutorial={{ understood: false, onUnderstoodChange }}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'I understand this screen' }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onUnderstoodChange).toHaveBeenCalledWith(true);
  });

  it('hides the check on a drawer tab guidance, which is not a screen', async () => {
    render(
      <Harness
        content={SCREEN_HELP_CONTENT['spaceport-welcome']}
        title="Spaceport Arrival"
        tabHelp={TAB_HELP_CONTENT.achievements}
        tutorial={{ understood: false, onUnderstoodChange: vi.fn() }}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByRole('dialog', { name: 'Milestones' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});

describe('ScreenHelpButton on the StarBot sub-tab', () => {
  it('lists every StarBot command example, grouped by intent, below the summary', async () => {
    render(
      <Harness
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

  it('scrolls the guidance and keeps the OK button outside the scrolling area', async () => {
    render(
      <Harness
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
    expect(scroller?.contains(within(dialog).getByRole('button', { name: 'OK' }))).toBe(false);
  });

  it('shows no command examples on the other sub-tabs', async () => {
    render(
      <Harness
        content={SCREEN_HELP_CONTENT.fallback}
        title="Milestones"
        tabHelp={TAB_HELP_CONTENT.achievements}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = screen.getByRole('dialog', { name: 'Milestones' });
    expect(
      within(dialog).queryByRole('region', { name: 'StarBot command examples' })
    ).not.toBeInTheDocument();
  });
});

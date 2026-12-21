import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SOL_BODIES } from '@/lib/game';
import { deepFreeze } from '@/test/deepFreeze';
import { StarSystemScreen } from './StarSystemScreen';
import { StarSystemActionDock } from './StarSystemActionDock';

const bodies = deepFreeze(SOL_BODIES.map((b) => ({ ...b, scanned: false })));
const scannedBodies = deepFreeze(SOL_BODIES.map((b) => ({ ...b, scanned: true })));

describe('StarSystemScreen', () => {
  it('opens in Orbit View by default and offers an Orbit | List toggle', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
    expect(screen.getByTestId('orbit-view-loading')).toBeInTheDocument();
    expect(await screen.findByTestId('orbit-view')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Orbit' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'List' })).not.toBeChecked();
  });

  it('switches between Orbit View and the full List View', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={scannedBodies} />);
    expect(await screen.findByTestId('orbit-view')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.queryByTestId('orbit-view')).not.toBeInTheDocument();
    expect(screen.getAllByText('Safe').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unsafe').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('radio', { name: 'Orbit' }));
    expect(screen.getByTestId('orbit-view')).toBeInTheDocument();
    // Re-clicking the active option must not leave the screen without a view.
    await userEvent.click(screen.getByRole('radio', { name: 'Orbit' }));
    expect(screen.getByTestId('orbit-view')).toBeInTheDocument();
  });

  it('tapping a body in Orbit View reports the same body as the list row', async () => {
    const onSelectBody = vi.fn();
    render(<StarSystemScreen systemName="Sol" bodies={bodies} onSelectBody={onSelectBody} />);
    await userEvent.click(await screen.findByTestId(`orbit-body-${bodies[2].id}`));
    expect(onSelectBody).toHaveBeenLastCalledWith(bodies[2]);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    await userEvent.click(screen.getByText(bodies[2].name));
    expect(onSelectBody).toHaveBeenLastCalledWith(bodies[2]);
  });

  it('shows the system name and one card per body in List View, with no header safety badge', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.getByRole('heading', { name: 'Sol' })).toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
    for (const body of bodies) {
      expect(screen.getByText(body.name)).toBeInTheDocument();
    }
  });

  it('selecting a body card reports that body', async () => {
    const onSelectBody = vi.fn();
    render(<StarSystemScreen systemName="Sol" bodies={bodies} onSelectBody={onSelectBody} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    await userEvent.click(screen.getByText(bodies[0].name));
    expect(onSelectBody).toHaveBeenCalledWith(bodies[0]);
  });

  it('hides body Safe/Unsafe tags until each body is scanned', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
  });

  it('marks the selected body card as pressed', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} selectedBodyId={bodies[1].id} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    const pressed = screen.getAllByRole('button', { pressed: true });
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveTextContent(bodies[1].name);
  });
});

describe('StarSystemActionDock', () => {
  it('shows Back to Spaceport only when the system has one and wires its callback', async () => {
    const onOpenSpaceport = vi.fn();
    const { rerender } = render(
      <StarSystemActionDock hasSpaceport onOpenSpaceport={onOpenSpaceport} />
    );
    await userEvent.click(screen.getByRole('button', { name: /Spaceport/ }));
    expect(onOpenSpaceport).toHaveBeenCalledTimes(1);
    rerender(<StarSystemActionDock hasSpaceport={false} onOpenSpaceport={onOpenSpaceport} />);
    expect(screen.queryByRole('button', { name: /Spaceport/ })).not.toBeInTheDocument();
  });

  it('Back to Spaceport is the primary CTA while no body is selected', () => {
    render(<StarSystemActionDock hasSpaceport onOpenSpaceport={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Back to Spaceport/ }).className).toContain(
      'bg-primary'
    );
  });

  it('Go to <body> is the only primary CTA and shows the body info card', async () => {
    const onGoToBody = vi.fn();
    render(
      <StarSystemActionDock
        hasSpaceport
        selectedBody={scannedBodies[0]}
        onGoToBody={onGoToBody}
        onOpenSpaceport={vi.fn()}
      />
    );
    expect(screen.getByTestId('body-info-card')).toHaveTextContent(scannedBodies[0].name);
    const labels = screen.getAllByRole('button').map((b) => b.textContent?.trim());
    expect(labels.at(-1)).toBe(`Go to ${scannedBodies[0].name}`);
    expect(labels).not.toContain(`Scan ${scannedBodies[0].name}`);
    const primaries = screen
      .getAllByRole('button')
      .filter((b) => b.className.includes('bg-primary'));
    expect(primaries).toHaveLength(1);
    await userEvent.click(primaries[0]);
    expect(onGoToBody).toHaveBeenCalledWith(scannedBodies[0]);
  });

  it('an unscanned body offers Scan <body>; a scanned one offers Go to <body>', async () => {
    const onGoToBody = vi.fn();
    const unscanned = { ...scannedBodies[0], scanned: false };
    render(
      <StarSystemActionDock hasSpaceport={false} selectedBody={unscanned} onGoToBody={onGoToBody} />
    );
    expect(
      screen.queryByRole('button', { name: `Go to ${unscanned.name}` })
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `Scan ${unscanned.name}` }));
    expect(onGoToBody).toHaveBeenCalledWith(unscanned);
  });

  it('renders no buttons without a spaceport or a selected body', () => {
    render(<StarSystemActionDock hasSpaceport={false} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

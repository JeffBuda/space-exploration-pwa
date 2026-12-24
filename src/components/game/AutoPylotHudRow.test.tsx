import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { AutoPylotHudModel, AutopylotHudView } from '@/lib/autopylotHud';
import { AutoPylotHudRow } from './AutoPylotHudRow';

const RUNNING: AutopylotHudView = {
  badge: 'RUNNING',
  tone: 'active',
  scriptName: 'AutoBot Survey Charter',
  progress: 'Survey 1/3 sys · 1/10 hops',
  step: 'In warp transit',
  canPause: true,
  canResume: false,
};

function model(
  view: Partial<AutopylotHudView> = {},
  extra: Partial<AutoPylotHudModel> = {}
): AutoPylotHudModel {
  return {
    view: { ...RUNNING, ...view },
    onPause: vi.fn(),
    onResume: vi.fn(),
    onQuit: vi.fn(),
    onOpenPyBotTab: vi.fn(),
    ...extra,
  };
}

describe('AutoPylotHudRow', () => {
  it('renders nothing without a run', () => {
    const { container } = render(<AutoPylotHudRow model={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the badge, script, short progress and current step', () => {
    render(<AutoPylotHudRow model={model()} />);
    const row = screen.getByTestId('autopylot-hud-row');
    expect(within(row).getByText('RUNNING')).toBeInTheDocument();
    expect(within(row).getByText('AutoBot Survey Charter')).toBeInTheDocument();
    expect(within(row).getByText('Survey 1/3 sys · 1/10 hops')).toBeInTheDocument();
    expect(within(row).getByText('In warp transit')).toBeInTheDocument();
  });

  it('offers Pause while running and dispatches it', () => {
    const value = model();
    render(<AutoPylotHudRow model={value} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pause AutoPylot' }));
    expect(value.onPause).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Resume AutoPylot' })).toBeNull();
  });

  it('swaps Pause for Resume while paused', () => {
    const value = model({ badge: 'PAUSED', tone: 'paused', canPause: false, canResume: true });
    render(<AutoPylotHudRow model={value} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume AutoPylot' }));
    expect(value.onResume).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Pause AutoPylot' })).toBeNull();
  });

  it('keeps a disabled Pause on a finished charter, which still has Quit', () => {
    render(
      <AutoPylotHudRow
        model={model({ badge: 'DONE', tone: 'completed', canPause: false, canResume: false })}
      />
    );
    expect(screen.getByRole('button', { name: 'Pause AutoPylot' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Quit AutoPylot' })).toBeEnabled();
  });

  it('asks before quitting, with OK and Cancel, and quits only on OK', () => {
    const value = model();
    render(<AutoPylotHudRow model={value} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quit AutoPylot' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Quit AutoPylot?')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/credits, cargo, contracts, location and map are kept/)
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(value.onQuit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Quit AutoPylot' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'OK' }));
    expect(value.onQuit).toHaveBeenCalledOnce();
  });

  it('opens the help dialog with every section, and can open the PyBot tab from it', () => {
    const value = model();
    render(<AutoPylotHudRow model={value} />);
    fireEvent.click(screen.getByRole('button', { name: 'AutoPylot help' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Quit' })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Edit it' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Open PyBot tab' }));
    expect(value.onOpenPyBotTab).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('omits Open PyBot tab where the screen has no drawer', () => {
    render(<AutoPylotHudRow model={model({}, { onOpenPyBotTab: undefined })} />);
    fireEvent.click(screen.getByRole('button', { name: 'AutoPylot help' }));
    expect(screen.queryByRole('button', { name: 'Open PyBot tab' })).toBeNull();
  });

  it('makes only its three buttons interactive', () => {
    render(<AutoPylotHudRow model={model()} />);
    const row = screen.getByTestId('autopylot-hud-row');
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label'))
    ).toEqual(['Pause AutoPylot', 'Quit AutoPylot', 'AutoPylot help']);
  });
});

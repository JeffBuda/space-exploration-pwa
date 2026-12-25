import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ZoomControls } from './ZoomControls';
import { GAME_CONSTANTS } from '@/engine/constants';

// Mock GAME_CONSTANTS
vi.mock('@/engine/constants', () => ({
  TIME_SKIP_CONFIG: { comboBase: 1.35, decayMs: 800, maxTier: 20 },
  GAME_CONSTANTS: {
    MIN_MAP_ZOOM: 0.5,
    MAX_MAP_ZOOM: 3.0,
    MAP_ZOOM_STEP: 1.25,
  },
}));

describe('ZoomControls', () => {
  const mockOnZoom = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders zoom out button with minus icon', () => {
    render(<ZoomControls scale={1.0} onZoom={mockOnZoom} />);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument();
    expect(screen.getByText('−')).toBeInTheDocument();
  });

  it('shows one decimal normally and two once zoomed out below 0.1x', () => {
    const { rerender } = render(<ZoomControls scale={1.25} onZoom={mockOnZoom} />);
    expect(screen.getByText('1.3x')).toBeInTheDocument();
    rerender(<ZoomControls scale={0.01} onZoom={mockOnZoom} />);
    expect(screen.getByText('0.01x')).toBeInTheDocument();
  });

  it('shows four decimals below 0.01x so a vast chart never reads as 0.00x', () => {
    render(<ZoomControls scale={0.0006} minScale={0.0005} onZoom={mockOnZoom} />);
    expect(screen.getByText('0.0006x')).toBeInTheDocument();
  });

  it('keeps zoom out enabled below the default floor until the supplied minimum', () => {
    const { rerender } = render(
      <ZoomControls scale={0.002} minScale={0.0005} onZoom={mockOnZoom} />
    );
    expect(screen.getByRole('button', { name: 'Zoom out' })).not.toBeDisabled();
    rerender(<ZoomControls scale={0.0005} minScale={0.0005} onZoom={mockOnZoom} />);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  });

  it('renders zoom in button with plus icon', () => {
    render(<ZoomControls scale={1.0} onZoom={mockOnZoom} />);
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
    expect(screen.getByText('+')).toBeInTheDocument();
  });

  it('renders current scale value', () => {
    render(<ZoomControls scale={1.5} onZoom={mockOnZoom} />);
    expect(screen.getByText('1.5x')).toBeInTheDocument();
  });

  it('disables zoom out button at minimum zoom', () => {
    render(<ZoomControls scale={GAME_CONSTANTS.MIN_MAP_ZOOM} onZoom={mockOnZoom} />);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  });

  it('disables zoom in button at maximum zoom', () => {
    render(<ZoomControls scale={GAME_CONSTANTS.MAX_MAP_ZOOM} onZoom={mockOnZoom} />);
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
  });

  it('enables zoom out button above minimum zoom', () => {
    render(<ZoomControls scale={GAME_CONSTANTS.MIN_MAP_ZOOM + 0.1} onZoom={mockOnZoom} />);
    expect(screen.getByRole('button', { name: 'Zoom out' })).not.toBeDisabled();
  });

  it('enables zoom in button below maximum zoom', () => {
    render(<ZoomControls scale={GAME_CONSTANTS.MAX_MAP_ZOOM - 0.1} onZoom={mockOnZoom} />);
    expect(screen.getByRole('button', { name: 'Zoom in' })).not.toBeDisabled();
  });

  it('calls onZoom with the inverse zoom step when zoom out clicked', async () => {
    render(<ZoomControls scale={1.0} onZoom={mockOnZoom} />);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(mockOnZoom).toHaveBeenCalledWith(1 / 1.25);
  });

  it('calls onZoom with the zoom step when zoom in clicked', async () => {
    render(<ZoomControls scale={1.0} onZoom={mockOnZoom} />);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(mockOnZoom).toHaveBeenCalledWith(1.25);
  });

  it('does not call onZoom when disabled zoom out is clicked', async () => {
    render(<ZoomControls scale={GAME_CONSTANTS.MIN_MAP_ZOOM} onZoom={mockOnZoom} />);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(mockOnZoom).not.toHaveBeenCalled();
  });

  it('does not call onZoom when disabled zoom in is clicked', async () => {
    render(<ZoomControls scale={GAME_CONSTANTS.MAX_MAP_ZOOM} onZoom={mockOnZoom} />);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(mockOnZoom).not.toHaveBeenCalled();
  });

  it('applies correct styling classes', () => {
    const { container } = render(<ZoomControls scale={1.0} onZoom={mockOnZoom} />);
    const root = container.firstChild as HTMLElement;
    expect(root).not.toHaveClass('absolute');
    expect(root).toHaveClass('rounded-xl');
    expect(root).toHaveClass('border');
    expect(root).toHaveClass('bg-card');
  });

  it('uses ActionButton with outline variant and icon size', () => {
    render(<ZoomControls scale={1.0} onZoom={mockOnZoom} />);
    const buttons = screen.getAllByRole('button');
    buttons.forEach((button) => {
      expect(button).toHaveClass('min-h-[44px]');
      expect(button).toHaveClass('min-w-[44px]');
    });
  });

  it('formats scale to one decimal place', () => {
    const { rerender } = render(<ZoomControls scale={1.234} onZoom={mockOnZoom} />);
    expect(screen.getByText('1.2x')).toBeInTheDocument();
    rerender(<ZoomControls scale={2.0} onZoom={mockOnZoom} />);
    expect(screen.getByText('2.0x')).toBeInTheDocument();
  });
});

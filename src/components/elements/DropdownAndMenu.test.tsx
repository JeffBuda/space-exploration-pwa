import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DropdownAndMenu } from './DropdownAndMenu';

describe('DropdownAndMenu', () => {
  const mockOptions = [
    { value: 'a', label: 'Option A' },
    { value: 'b', label: 'Option B' },
    { value: 'c', label: 'Option C' },
  ];

  const mockMenuItems = [
    { label: 'Option A' },
    { label: 'Option B' },
    { label: 'Destructive Action', destructive: true },
    { label: 'Cancel' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders select control with placeholder', () => {
    render(<DropdownAndMenu placeholder="Select" options={mockOptions} />);
    expect(screen.getByLabelText('Select')).toBeInTheDocument();
  });

  it('renders overflow menu trigger', () => {
    render(<DropdownAndMenu menuItems={mockMenuItems} />);
    expect(screen.getByLabelText('Open actions')).toBeInTheDocument();
  });

  it('renders select with placeholder when no selection', () => {
    render(<DropdownAndMenu placeholder="Select" options={mockOptions} />);
    expect(screen.getByLabelText('Select')).toHaveTextContent('Select');
  });

  it('shows default options and menu items when not provided', () => {
    render(<DropdownAndMenu />);
    expect(screen.getByLabelText('Select')).toBeInTheDocument();
    expect(screen.getByLabelText('Open actions')).toBeInTheDocument();
  });

  it('disables select when disabled prop is true', () => {
    render(<DropdownAndMenu placeholder="Select" options={mockOptions} disabled />);
    expect(screen.getByLabelText('Select')).toBeDisabled();
  });

  it('renders overflow menu trigger with correct structure when disabled', () => {
    render(<DropdownAndMenu menuItems={mockMenuItems} disabled />);
    const trigger = screen.getByLabelText('Open actions');
    expect(trigger).toBeInTheDocument();
    expect(trigger).toHaveClass('min-h-[44px]');
    expect(trigger).toHaveClass('min-w-[44px]');
  });

  it('applies custom className', () => {
    const { container } = render(<DropdownAndMenu className="custom-dropdown" />);
    expect(container.firstChild).toHaveClass('custom-dropdown');
  });

  it('renders select with correct aria attributes', () => {
    render(<DropdownAndMenu placeholder="Select" options={mockOptions} />);
    const select = screen.getByLabelText('Select');
    expect(select).toHaveAttribute('aria-autocomplete', 'none');
    expect(select).toHaveAttribute('aria-expanded', 'false');
    expect(select).toHaveAttribute('role', 'combobox');
  });

  it('renders overflow menu trigger with chevron icon', () => {
    render(<DropdownAndMenu menuItems={mockMenuItems} />);
    const trigger = screen.getByLabelText('Open actions');
    expect(trigger).toBeInTheDocument();
    expect(trigger.querySelector('svg')).toBeInTheDocument();
  });

  it('shows reveal items indicator when revealItems provided', () => {
    const revealItems = [{ label: 'Revealed Option' }];
    render(<DropdownAndMenu menuItems={mockMenuItems} revealItems={revealItems} />);
    expect(screen.getByText('Hidden options revealed')).toBeInTheDocument();
  });

  it('renders with default values when no props provided', () => {
    render(<DropdownAndMenu />);
    expect(screen.getByLabelText('Select')).toBeInTheDocument();
    expect(screen.getByLabelText('Open actions')).toBeInTheDocument();
  });

  it('applies correct structure with flex flex-col gap-3', () => {
    const { container } = render(
      <DropdownAndMenu options={mockOptions} menuItems={mockMenuItems} />
    );
    expect(container.firstChild).toHaveClass('flex');
    expect(container.firstChild).toHaveClass('flex-col');
    expect(container.firstChild).toHaveClass('gap-3');
  });
});

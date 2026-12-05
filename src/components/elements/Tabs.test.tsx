import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ElementalTabs } from './Tabs';

const defaultTabs = [
  { value: 'tab1', label: 'Tab 1' },
  { value: 'tab2', label: 'Tab 2' },
  { value: 'tab3', label: 'Tab 3' },
];

describe('ElementalTabs', () => {
  it('renders all tab triggers with labels', () => {
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab1" />);
    expect(screen.getByRole('tab', { name: 'Tab 1' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tab 2' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tab 3' })).toBeInTheDocument();
  });

  it('renders tab panel content for active tab when defaultValue provided', () => {
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab1" />);
    // Active tab's content is rendered
    expect(screen.getByText('Content for Tab 1')).toBeInTheDocument();
    expect(screen.getByText('Swipe horizontally to scroll the tab bar.')).toBeInTheDocument();
  });

  it('sets defaultValue tab as active when provided', () => {
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab2" />);
    const tab1 = screen.getByRole('tab', { name: 'Tab 1' });
    expect(tab1).toHaveAttribute('aria-selected', 'false');
    const tab2 = screen.getByRole('tab', { name: 'Tab 2' });
    expect(tab2).toHaveAttribute('aria-selected', 'true');
    // Content for tab2 should be visible
    expect(screen.getByText('Content for Tab 2')).toBeInTheDocument();
  });

  it('calls onValueChange when tab is clicked', async () => {
    const onValueChange = vi.fn();
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab1" onValueChange={onValueChange} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Tab 2' }));
    expect(onValueChange).toHaveBeenCalledWith('tab2');
  });

  it('disables tab when disabled prop is true', () => {
    const tabsWithDisabled = [
      { value: 'tab1', label: 'Tab 1' },
      { value: 'tab2', label: 'Tab 2', disabled: true },
    ];
    render(<ElementalTabs tabs={tabsWithDisabled} defaultValue="tab1" />);
    const tab2 = screen.getByRole('tab', { name: 'Tab 2' });
    expect(tab2).toBeDisabled();
  });

  it('does not call onValueChange when disabled tab is clicked', async () => {
    const onValueChange = vi.fn();
    const tabsWithDisabled = [
      { value: 'tab1', label: 'Tab 1' },
      { value: 'tab2', label: 'Tab 2', disabled: true },
    ];
    render(
      <ElementalTabs tabs={tabsWithDisabled} defaultValue="tab1" onValueChange={onValueChange} />
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Tab 2' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('applies equalWidth layout when equalWidth=true', () => {
    const { container } = render(
      <ElementalTabs tabs={defaultTabs} defaultValue="tab1" equalWidth={true} />
    );
    const tabsList = container.querySelector('[role="tablist"]');
    expect(tabsList).toHaveClass('w-full');
  });

  it('applies scrollable layout when equalWidth=false (default)', () => {
    const { container } = render(<ElementalTabs tabs={defaultTabs} defaultValue="tab1" />);
    const tabsList = container.querySelector('[role="tablist"]');
    expect(tabsList).toHaveClass('max-w-fit');
  });

  it('applies custom className to Tabs root', () => {
    const { container } = render(
      <ElementalTabs tabs={defaultTabs} defaultValue="tab1" className="custom-tabs" />
    );
    const tabsRoot = container.querySelector('[data-orientation="horizontal"]');
    expect(tabsRoot).toHaveClass('custom-tabs');
  });

  it('shows content for newly active tab after click', async () => {
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab1" />);
    // Initially tab1 content is visible
    expect(screen.getByText('Content for Tab 1')).toBeInTheDocument();
    // Click tab2
    await userEvent.click(screen.getByRole('tab', { name: 'Tab 2' }));
    // Now tab2 content should be visible
    expect(screen.getByText('Content for Tab 2')).toBeInTheDocument();
    // Tab1 content should no longer be in DOM (Radix TabsContent unmounts inactive)
    expect(screen.queryByText('Content for Tab 1')).not.toBeInTheDocument();
  });

  it('handles 2-tab configuration', () => {
    const twoTabs = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ];
    render(<ElementalTabs tabs={twoTabs} defaultValue="a" />);
    expect(screen.getByRole('tab', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'B' })).toBeInTheDocument();
  });

  it('handles 4-tab configuration', () => {
    const fourTabs = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
      { value: 'c', label: 'C' },
      { value: 'd', label: 'D' },
    ];
    render(<ElementalTabs tabs={fourTabs} defaultValue="a" />);
    expect(screen.getByRole('tab', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'B' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'C' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'D' })).toBeInTheDocument();
  });

  it('tab triggers have minimum 44px touch targets', () => {
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab1" />);
    const tab = screen.getByRole('tab', { name: 'Tab 1' });
    expect(tab).toHaveClass('min-h-[44px]');
    expect(tab).toHaveClass('min-w-[44px]');
  });

  it('inactive tab panels have hidden attribute', () => {
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab1" />);
    // Find all tabpanels - inactive ones have hidden attribute
    const tabPanels = screen.getAllByRole('tabpanel');
    expect(tabPanels.length).toBeGreaterThan(0);
    // First panel (tab1) should be active, others inactive
    expect(tabPanels[0]).not.toHaveAttribute('hidden');
    if (tabPanels.length > 1) {
      expect(tabPanels[1]).toHaveAttribute('hidden');
    }
    if (tabPanels.length > 2) {
      expect(tabPanels[2]).toHaveAttribute('hidden');
    }
  });

  it('active tab panel does not have hidden attribute when tab2 is default', () => {
    render(<ElementalTabs tabs={defaultTabs} defaultValue="tab2" />);
    const tabPanels = screen.getAllByRole('tabpanel');
    expect(tabPanels.length).toBeGreaterThan(0);
    // At least one panel should be active (not hidden)
    const hasActivePanel = tabPanels.some((panel) => !panel.hasAttribute('hidden'));
    expect(hasActivePanel).toBe(true);
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReferencePanel } from './ReferencePanel';

describe('ReferencePanel', () => {
  it('opens on the Commands tab with all active player verbs including undock and acknowledge_result', () => {
    render(<ReferencePanel />);
    const tab = screen.getByRole('tab', { name: 'Commands' });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('warp()')).toBeInTheDocument();
    expect(screen.getByText('undock()')).toBeInTheDocument();
    expect(screen.getByText('acknowledge_result()')).toBeInTheDocument();
    expect(screen.queryByText('Deferred')).not.toBeInTheDocument();
  });

  it('switches to Queries & Helpers and displays queries and helper functions', () => {
    render(<ReferencePanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Queries & Helpers' }));
    expect(screen.getByText('route_cost(system_id)')).toBeInTheDocument();
    expect(screen.getByText('sort_by(items, fn)')).toBeInTheDocument();
  });

  it('switches to Globals and displays host globals including memory', () => {
    render(<ReferencePanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Globals' }));
    expect(screen.getByText('ship')).toBeInTheDocument();
    expect(screen.getByText('legal')).toBeInTheDocument();
    expect(screen.getByText('memory')).toBeInTheDocument();
  });

  it('switches to Language and displays limits and documentation links', () => {
    render(<ReferencePanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Language' }));
    expect(screen.getByText('Instructions per run')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Language Guide' })).toHaveAttribute(
      'href',
      '/space-exploration-pwa/pybot-docs/LANGUAGE/'
    );
    expect(screen.getByRole('link', { name: 'API Reference' })).toHaveAttribute(
      'href',
      '/space-exploration-pwa/pybot-docs/API/'
    );
  });
});

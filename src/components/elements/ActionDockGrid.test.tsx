import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ActionDockGrid, DockBack, DockFullWidth } from './ActionDockGrid';

describe('ActionDockGrid', () => {
  it('lays CTAs out two per row and pushes an odd final (primary) child right', () => {
    render(
      <ActionDockGrid>
        <button>One</button>
        <button>Two</button>
        <button>Primary</button>
      </ActionDockGrid>
    );
    const grid = screen.getByTestId('action-dock-grid');
    expect(grid).toHaveClass('grid-cols-2');
    expect(grid.className).toContain('[&>*:last-child:nth-child(odd)]:col-start-2');
    expect(grid.lastElementChild).toHaveTextContent('Primary');
  });

  it('DockFullWidth spans both columns', () => {
    render(
      <DockFullWidth>
        <p>Card</p>
      </DockFullWidth>
    );
    expect(screen.getByText('Card').parentElement).toHaveClass('col-span-2');
  });

  it('DockFullWidth starts in the first column even as an odd final child', () => {
    render(
      <ActionDockGrid>
        <button>Back</button>
        <button>Land</button>
        <DockFullWidth>
          <button>Tap</button>
        </DockFullWidth>
      </ActionDockGrid>
    );
    expect(screen.getByRole('button', { name: 'Tap' }).parentElement).toHaveClass('!col-start-1');
  });
});

describe('DockBack', () => {
  it('forces the Back CTA to start the last row (bottom-left)', () => {
    render(
      <DockBack>
        <button>Back</button>
      </DockBack>
    );
    expect(screen.getByRole('button', { name: 'Back' }).parentElement).toHaveClass('!col-start-1');
  });
});

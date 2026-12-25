import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CanvasOverlay } from './CanvasOverlay';

describe('CanvasOverlay', () => {
  it('lets drags and taps through to the map beneath it', () => {
    render(<CanvasOverlay belowFloatingControls={false}>status</CanvasOverlay>);
    const overlay = screen.getByTestId('map-overlay');
    expect(overlay).toHaveTextContent('status');
    expect(overlay).toHaveClass('pointer-events-none', 'top-2');
  });

  it('draws nothing when there is nothing to show', () => {
    render(<CanvasOverlay belowFloatingControls={false} />);
    expect(screen.queryByTestId('map-overlay')).not.toBeInTheDocument();
  });

  it('sits beneath zoom controls that float over the map', () => {
    render(<CanvasOverlay belowFloatingControls>status</CanvasOverlay>);
    expect(screen.getByTestId('map-overlay')).toHaveClass('top-16');
    expect(screen.getByTestId('map-overlay')).not.toHaveClass('top-2');
  });
});

import { render, screen } from '@testing-library/react';
import { ActionButton } from '@/components/elements/ActionButton';
import { describe, expect, it } from 'vitest';
import { FullscreenStage } from './FullscreenStage';

describe('FullscreenStage', () => {
  it('centers its content in a phone-width column with no dock while playing', () => {
    render(
      <FullscreenStage>
        <p>Play surface</p>
      </FullscreenStage>
    );
    const column = screen.getByTestId('fullscreen-stage-content');
    expect(column).toHaveTextContent('Play surface');
    expect(column).toHaveClass('mx-auto', 'my-auto', 'max-w-md');
    expect(screen.queryByTestId('fullscreen-stage-dock')).not.toBeInTheDocument();
  });

  it('pins a dock under the content in the same column width', () => {
    render(
      <FullscreenStage dock={<ActionButton>Continue</ActionButton>}>
        <p>Results</p>
      </FullscreenStage>
    );
    const dock = screen.getByTestId('fullscreen-stage-dock');
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Continue' }));
    expect(dock).toHaveClass('mx-auto', 'max-w-md', 'shrink-0');
  });

  it('turns off text selection, touch callout and double-tap zoom for rapid taps', () => {
    render(
      <FullscreenStage>
        <p>Tap</p>
      </FullscreenStage>
    );
    const stage = screen.getByTestId('fullscreen-stage');
    expect(stage).toHaveClass('select-none', 'touch-manipulation');
    expect(stage.className).toContain('[-webkit-touch-callout:none]');
  });
});

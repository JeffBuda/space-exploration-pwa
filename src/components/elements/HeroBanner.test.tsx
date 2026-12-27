import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HeroBanner } from './HeroBanner';

describe('HeroBanner', () => {
  it('puts the title and chips beside the art, in a full-width banner', () => {
    render(
      <HeroBanner
        data-testid="hero"
        title="Earth"
        badges={<span>1 moon</span>}
        art={<div data-testid="art" />}
      />
    );
    const hero = screen.getByTestId('hero');
    expect(hero).toHaveClass('w-full');
    expect(hero).toContainElement(screen.getByRole('heading', { name: 'Earth' }));
    expect(hero).toContainElement(screen.getByText('1 moon'));
    expect(hero).toContainElement(screen.getByTestId('art'));
  });

  it('keeps the art out of the way of taps and the text in front of it', () => {
    render(<HeroBanner title="Earth" art={<div data-testid="art" />} />);
    expect(screen.getByTestId('art').parentElement).toHaveClass('pointer-events-none');
    expect(screen.getByRole('heading', { name: 'Earth' }).parentElement).toHaveClass('z-10');
  });

  it('follows the viewport height, so a short phone gets a shorter banner', () => {
    render(<HeroBanner data-testid="hero" title="Earth" art={null} />);
    expect(screen.getByTestId('hero').className).toContain('clamp(5.5rem,15dvh,9rem)');
  });

  it('renders no chip row without badges', () => {
    render(<HeroBanner title="Earth" art={null} />);
    expect(screen.getByRole('heading', { name: 'Earth' }).nextElementSibling).toBeNull();
  });
});

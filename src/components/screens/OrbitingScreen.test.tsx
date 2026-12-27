import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { colonyControls } from '@/test/colonyControls';
import { establishingView } from '@/test/colonyView';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { OrbitingScreen, type OrbitingScreenProps } from './OrbitingScreen';

const minable = ELEMENTS.filter((e) => ['H', 'Fe'].includes(e.symbol));

const preScan: Omit<OrbitingScreenProps, 'colony'> = deepFreeze({
  bodyName: 'Mercury',
  moonCount: 0,
  isScanned: false,
  minableElements: [],
});

function renderOrbit(props: Partial<OrbitingScreenProps> = {}) {
  return render(<OrbitingScreen {...preScan} colony={colonyControls()} {...props} />);
}

describe('OrbitingScreen', () => {
  it('pre-scan: offers the scan without hints or a Safe/Unsafe badge', () => {
    renderOrbit();
    expect(screen.getByRole('heading', { name: 'Mercury' })).toBeInTheDocument();
    expect(screen.getByText('Unscanned')).toBeInTheDocument();
    expect(screen.getByText(/Run the orbital scan of Mercury/)).toBeInTheDocument();
    expect(screen.queryByText('Spectral Hints')).not.toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
    expect(screen.queryByText('Minable Elements')).not.toBeInTheDocument();
  });

  it('pre-scan after a lost scan: shows why the body is still unscanned', () => {
    renderOrbit({
      scanNotice: 'The last scan did not come into focus, so this body is still unscanned.',
    });
    expect(screen.getByText(/last scan did not come into focus/)).toBeInTheDocument();
    expect(screen.getByText('Unscanned')).toBeInTheDocument();
  });

  it('shows why the last landing was lost', () => {
    renderOrbit({ landerNotice: 'The lander was lost on the way down.' });
    expect(screen.getByText('The lander was lost on the way down.')).toBeInTheDocument();
  });

  it('scanned body reveals its minable elements without a Safe/Unsafe badge', () => {
    renderOrbit({ isScanned: true, minableElements: deepFreeze([...minable]) });
    expect(screen.getByText('Minable Elements')).toBeInTheDocument();
    expect(screen.getByText('Hydrogen')).toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Spectral Hints')).not.toBeInTheDocument();
  });

  it('shows the moon count beside the body name when it has moons', () => {
    renderOrbit({ moonCount: 2 });
    expect(screen.getByRole('heading', { name: 'Mercury' })).toBeInTheDocument();
    expect(screen.getByText('2 moons')).toBeInTheDocument();
  });

  it('uses the singular for a single moon and hides the count when there are none', () => {
    const { unmount } = renderOrbit({ moonCount: 1 });
    expect(screen.getByText('1 moon')).toBeInTheDocument();
    unmount();
    renderOrbit({ moonCount: 0 });
    expect(screen.queryByText(/moons?$/)).not.toBeInTheDocument();
  });
});

describe('OrbitingScreen hero', () => {
  const visualSpec = getBodyVisualSpec('seed-a', { id: 'mercury', kind: 'planet' });

  it('is a full-width banner above the panels, with the picture muted until scanned', async () => {
    const { unmount } = renderOrbit({ visualSpec, minableElements: deepFreeze([...minable]) });
    const hero = screen.getByTestId('orbiting-body-art');
    const art = await screen.findByTestId('celestial-body-art');
    expect(hero.className).toContain('w-full');
    expect(hero).toContainElement(screen.getByRole('heading', { name: 'Mercury' }));
    expect(art.getAttribute('data-ring-count')).toBe(String(visualSpec.ringCount));
    expect(art.className).toContain('saturate-[0.15]');
    expect(hero.compareDocumentPosition(screen.getByText('Unscanned'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    unmount();
    renderOrbit({ visualSpec, isScanned: true, minableElements: deepFreeze([...minable]) });
    expect((await screen.findByTestId('celestial-body-art')).className).not.toContain(
      'saturate-[0.15]'
    );
    expect(
      screen
        .getByTestId('orbiting-body-art')
        .compareDocumentPosition(screen.getByText('Minable Elements'))
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('renders no picture at all without a visual spec, but keeps the name', () => {
    renderOrbit();
    expect(screen.queryByTestId('orbiting-body-art')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mercury' })).toBeInTheDocument();
  });

  it('badges a running colony and its share beside the name', () => {
    const status = {
      kind: 'active',
      profitSharePct: 7,
      totalProfitCr: 10,
      hourlyPayoutCr: 5,
      ageSeconds: 60,
    } as const;
    renderOrbit({ visualSpec, colony: colonyControls({ status }) });
    expect(screen.getByText('Colony active · 7%')).toBeInTheDocument();
  });
});

describe('OrbitingScreen colony card', () => {
  it('offers the colony on a body without one, next to what is known of the body', () => {
    renderOrbit({ isScanned: true, minableElements: deepFreeze([...minable]) });
    expect(screen.getByRole('button', { name: 'Establish Colony' })).toBeInTheDocument();
    expect(screen.getByText('Minable Elements')).toBeInTheDocument();
  });

  it('while a build is under way the build takes the elements panel’s room', () => {
    renderOrbit({
      isScanned: true,
      minableElements: deepFreeze([...minable]),
      colony: colonyControls({ status: establishingView() }),
    });
    expect(screen.getByRole('region', { name: 'Colony build' })).toBeInTheDocument();
    expect(screen.queryByText('Minable Elements')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Establish Colony' })).not.toBeInTheDocument();
  });

  it('has no call to action of its own beyond the colony card: Scan and Land live in the dock', () => {
    renderOrbit({ isScanned: true, minableElements: deepFreeze([...minable]) });
    expect(screen.queryByRole('button', { name: 'Land' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tap to accelerate/ })).not.toBeInTheDocument();
  });
});

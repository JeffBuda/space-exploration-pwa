/**
 * Action docks (the CTA stacks that sit above the bottom drawer): every dock
 * renders the right enabled/disabled/WIP-gated buttons and fires its callback.
 * Replaces the browser "sweepControls" walk, which clicked every button in a
 * full app to prove none was inert.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InstallActionDock } from './InstallScreen';
import { LandingApproachActionDock } from './LandingScreen';
import { MiningActionDock } from './MiningScreen';
import { PirateLossActionDock } from './PirateLossScreen';
import { PirateScreenActionDock } from './PirateScreen';
import { StarTravelActionDock } from './StarTravelScreen';
import { UnsafeRecoveryScreenActionDock } from './UnsafeRecoveryScreen';
import { VictoryActionDock } from './VictoryScreen';

const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const noWip = () => expect(screen.queryByText('WIP')).not.toBeInTheDocument();

describe('InstallActionDock', () => {
  it('default: only Later; How to Install Guide is WIP-gated', async () => {
    const onDismiss = vi.fn();
    render(<InstallActionDock onDismiss={onDismiss} onHowToInstall={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /How to Install Guide/ })).not.toBeInTheDocument();
    noWip();
    await click('Later');
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('WIP on: How to Install Guide appears with a WIP badge', async () => {
    const onHowToInstall = vi.fn();
    render(<InstallActionDock showWipFeatures onHowToInstall={onHowToInstall} />);
    expect(screen.getByText('WIP')).toBeInTheDocument();
    await click(/How to Install Guide/);
    expect(onHowToInstall).toHaveBeenCalledTimes(1);
  });
});

describe('VictoryActionDock', () => {
  it('default: Endless Mode + New Run; Inspect Full Codex is WIP-gated', async () => {
    const onEndlessMode = vi.fn();
    const onNewRun = vi.fn();
    render(<VictoryActionDock onEndlessMode={onEndlessMode} onNewRun={onNewRun} />);
    expect(screen.queryByText(/Inspect Full Codex/)).not.toBeInTheDocument();
    noWip();
    await click('Continue in Endless Play Mode');
    await click('Start New Run');
    expect(onEndlessMode).toHaveBeenCalledTimes(1);
    expect(onNewRun).toHaveBeenCalledTimes(1);
  });

  it('WIP on: Inspect Full Codex appears with a WIP badge', async () => {
    const onInspectCodex = vi.fn();
    render(<VictoryActionDock showWipFeatures onInspectCodex={onInspectCodex} />);
    expect(screen.getByText('WIP')).toBeInTheDocument();
    await click(/Inspect Full Codex/);
    expect(onInspectCodex).toHaveBeenCalledTimes(1);
  });
});

describe('LandingApproachActionDock', () => {
  const base = { landingDurationSeconds: 20, safety: 'safe', descentComplete: false } as const;

  it('descending: Land / Accelerate Descent + Abort Descent + Leave to System', async () => {
    const onTimeSkip = vi.fn();
    const onBackToOrbit = vi.fn();
    const onLeave = vi.fn();
    render(
      <LandingApproachActionDock
        {...base}
        descentRemainingSeconds={12}
        onTimeSkip={onTimeSkip}
        onBackToOrbit={onBackToOrbit}
        onLeave={onLeave}
      />
    );
    // Rapid taps climb the combo tier; the dock must report the TIER (not the skip).
    await click(/Land \/ Accelerate Descent/);
    await click(/Land \/ Accelerate Descent/);
    await click(/Land \/ Accelerate Descent/);
    expect(onTimeSkip.mock.calls).toEqual([[0], [1], [2]]);
    await click('Abort Descent');
    await click('Leave to System');
    expect(onBackToOrbit).toHaveBeenCalledTimes(1);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('touchdown: the accelerate clicker is gone', () => {
    render(
      <LandingApproachActionDock
        {...base}
        descentComplete
        descentRemainingSeconds={0}
        onTimeSkip={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: /Accelerate Descent/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abort Descent' })).toBeInTheDocument();
  });
});

describe('single-CTA docks', () => {
  it('UnsafeRecoveryScreenActionDock: Accept Tow to Spaceport', async () => {
    const onAccept = vi.fn();
    render(<UnsafeRecoveryScreenActionDock onAccept={onAccept} />);
    await click('Accept Tow to Spaceport');
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it('PirateLossActionDock: Continue Transit', async () => {
    const onContinueTransit = vi.fn();
    render(<PirateLossActionDock onContinueTransit={onContinueTransit} />);
    await click('Continue Transit');
    expect(onContinueTransit).toHaveBeenCalledTimes(1);
  });

  it('MiningActionDock: Accelerate Extraction is primary, Take Off / Leave Surface secondary', async () => {
    const onTakeOff = vi.fn();
    const onAccelerate = vi.fn();
    render(<MiningActionDock canAccelerate onAccelerate={onAccelerate} onTakeOff={onTakeOff} />);
    const [first, second] = screen.getAllByRole('button');
    expect(first).toHaveTextContent('Accelerate Extraction');
    expect(second).toHaveTextContent('Take Off / Leave Surface');
    expect(first.className).toContain('bg-primary');
    expect(second.className).toContain('bg-secondary');
    await click(/Accelerate Extraction/);
    expect(onAccelerate).toHaveBeenCalledWith(expect.any(Number));
    await click('Take Off / Leave Surface');
    expect(onTakeOff).toHaveBeenCalledTimes(1);
  });

  it('MiningActionDock: Accelerate Extraction is disabled until an element is being mined', async () => {
    const onAccelerate = vi.fn();
    render(
      <MiningActionDock canAccelerate={false} onAccelerate={onAccelerate} onTakeOff={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: /Accelerate Extraction/ })).toBeDisabled();
    await click('Take Off / Leave Surface');
    expect(onAccelerate).not.toHaveBeenCalled();
  });
});

describe('StarTravelActionDock', () => {
  it('Go Faster time-skips and Cancel Hop (Emergency Drop) cancels', async () => {
    const onTimeSkip = vi.fn();
    const onCancelHop = vi.fn();
    render(
      <StarTravelActionDock
        comboTier={0}
        secondsPerTap={1}
        onTimeSkip={onTimeSkip}
        onCancelHop={onCancelHop}
      />
    );
    await click(/Go Faster/);
    await click(/Go Faster/);
    await click(/Cancel Hop \(Emergency Drop\)/);
    expect(onTimeSkip.mock.calls).toEqual([[0], [1]]);
    expect(onCancelHop).toHaveBeenCalledTimes(1);
  });
});

describe('PirateScreenActionDock', () => {
  it('Continue Transit is locked until the evasion meter fills, then enabled', async () => {
    const onContinueTransit = vi.fn();
    const onResolved = vi.fn();
    const onTimeSkip = vi.fn();
    render(
      <PirateScreenActionDock
        ambushRemainingSeconds={30}
        onTimeSkip={onTimeSkip}
        onContinueTransit={onContinueTransit}
        onResolved={onResolved}
      />
    );
    const continueBtn = screen.getByRole('button', { name: 'Continue Transit' });
    expect(continueBtn).toBeDisabled();

    const pulse = screen.getByRole('button', { name: /Pulse Thrusters/ });
    for (let i = 0; i < 200 && !onResolved.mock.calls.length; i++) {
      await userEvent.click(pulse);
    }
    expect(onResolved).toHaveBeenCalledTimes(1);
    // Each tap time-skips the engine by its combo TIER: 0, 1, 2, ... in order.
    const tiers = onTimeSkip.mock.calls.map(([tier]) => tier);
    expect(tiers.slice(0, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(screen.getByRole('button', { name: 'Continue Transit' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Pulse Thrusters/ })).not.toBeInTheDocument();

    await click('Continue Transit');
    expect(onContinueTransit).toHaveBeenCalledTimes(1);
  });
});

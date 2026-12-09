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
import { SIGNAL_JAMMER_UI } from '@/minigames/signal-jammer/ui/signalJammerUi';
import { StarTravelActionDock } from './StarTravelScreen';
import { MiningProbeLanderActionDock } from '@/minigames/mining-probe-lander/ui/MiningProbeLanderScreen';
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
    await click('Start New Run…');
    expect(onNewRun).not.toHaveBeenCalled();
    await click('Erase & start new run');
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
  it('MiningProbeLanderActionDock: Abort Landing and the d100 roll', async () => {
    const onAbort = vi.fn();
    const onAcceptD100Roll = vi.fn();
    render(<MiningProbeLanderActionDock onAbort={onAbort} onAcceptD100Roll={onAcceptD100Roll} />);
    await click('Abort Landing');
    await click(/Roll d100 instead \(50\+ lands\)/);
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(onAcceptD100Roll).toHaveBeenCalledTimes(1);
  });

  it('PirateLossActionDock: Continue Transit', async () => {
    const onContinueTransit = vi.fn();
    render(<PirateLossActionDock onContinueTransit={onContinueTransit} />);
    await click('Continue Transit');
    expect(onContinueTransit).toHaveBeenCalledTimes(1);
  });

  it('MiningActionDock: Tap to accelerate is primary, Take Off / Leave Surface secondary', async () => {
    const onTakeOff = vi.fn();
    const onAccelerate = vi.fn();
    render(<MiningActionDock canAccelerate onAccelerate={onAccelerate} onTakeOff={onTakeOff} />);
    const [second, first] = screen.getAllByRole('button');
    expect(first).toHaveTextContent('Tap to accelerate');
    expect(second).toHaveTextContent('Take Off / Leave Surface');
    expect(first.className).toContain('bg-primary');
    expect(second.className).toContain('bg-secondary');
    await click(/Tap to accelerate/);
    expect(onAccelerate).toHaveBeenCalledWith(expect.any(Number));
    await click('Take Off / Leave Surface');
    expect(onTakeOff).toHaveBeenCalledTimes(1);
  });

  it('MiningActionDock: Tap to accelerate is disabled until an element is being mined', async () => {
    const onAccelerate = vi.fn();
    render(
      <MiningActionDock canAccelerate={false} onAccelerate={onAccelerate} onTakeOff={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: /Tap to accelerate/ })).toBeDisabled();
    await click('Take Off / Leave Surface');
    expect(onAccelerate).not.toHaveBeenCalled();
  });
});

describe('StarTravelActionDock', () => {
  it('Go Faster time-skips and a confirmed Emergency drop cancels the hop', async () => {
    const onTimeSkip = vi.fn();
    const onCancelHop = vi.fn();
    render(
      <StarTravelActionDock fromName="Sol" onTimeSkip={onTimeSkip} onCancelHop={onCancelHop} />
    );
    await click(/Go Faster/);
    await click(/Go Faster/);
    await click('Emergency drop…');
    expect(onCancelHop).not.toHaveBeenCalled();
    expect(screen.getByText(/Return to Sol\?/)).toBeInTheDocument();
    await click('Drop out');
    expect(onTimeSkip.mock.calls).toEqual([[0], [1]]);
    expect(onCancelHop).toHaveBeenCalledTimes(1);
  });
});

describe('the Signal Jammer dock', () => {
  it('has the d100 skip as its one button, which reports the accept', async () => {
    const onAcceptD100Roll = vi.fn();
    render(<SIGNAL_JAMMER_UI.Dock onAcceptD100Roll={onAcceptD100Roll} onAbort={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.click(
      screen.getByRole('button', { name: /Roll d100 instead \(50\+ evades\)/ })
    );
    expect(onAcceptD100Roll).toHaveBeenCalledTimes(1);
  });
});

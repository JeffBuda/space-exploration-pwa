import type { Meta, StoryObj } from '@storybook/react';
import { useState, type ReactNode } from 'react';
import { Screen, type DrawerTabId } from '@/components/layout/Screen';
import {
  MissionBriefScreen,
  MissionBriefActionDock,
} from '@/components/screens/MissionBriefScreen';
import { resolveHudTitle } from '@/lib/hudTitle';
import { StarSystemScreen } from '@/components/screens/StarSystemScreen';
import { StarSystemActionDock } from '@/components/screens/StarSystemActionDock';
import { MapDock } from '@/components/map/MapDock';
import { PhaseSheet } from '@/components/layout/PhaseSheet';
import { noop } from '@/lib/noop';
import { DemoMapStage } from './mapStageFixture';
import { STAGE_COURSE } from './mapStageData';
import {
  SpaceportWelcomeActionDock,
  SpaceportWelcomeScreen,
} from '@/components/screens/SpaceportWelcomeScreen';
import {
  SpaceportMarketActionDock,
  SpaceportMarketScreen,
} from '@/components/screens/SpaceportMarketScreen';
import { PROBE_SPECS } from '@/lib/probeView';
import {
  SpaceportJobBoardScreen,
  SpaceportJobBoardActionDock,
} from '@/components/contracts/SpaceportJobBoardScreen';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { buildJobBoard } from '@/app/contractBoardView';
import { StarTravelScreen, StarTravelActionDock } from '@/components/screens/StarTravelScreen';
import { OrbitingScreen, OrbitingActionDock } from '@/components/screens/OrbitingScreen';
import { MiningScreen, MiningActionDock } from '@/components/screens/MiningScreen';
import { SignalJammerScreen } from '@/minigames/signal-jammer/ui/SignalJammerScreen';
import { SIGNAL_JAMMER_UI } from '@/minigames/signal-jammer/ui/signalJammerUi';
import { PirateLossScreen, PirateLossActionDock } from '@/components/screens/PirateLossScreen';
import { EndGameScreen, EndGameActionDock } from '@/components/screens/EndGameScreen';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { marketAt } from '@/engine/portMarkets';
import type { CargoSlot } from '@/engine/mapTypes';
import type { LogEntry as DrawerLogEntry } from '@/components/layout/drawer/logFormat';

const MAX_ENERGY = 100;

export type LogEntry = DrawerLogEntry;

// ── Demo state shared between Screen (top bar + drawer) and the middle viewport ──

interface DemoApi {
  credits: number;
  energy: number;
  cargoHold: CargoSlot[];
  discoveredElementIds: number[];
  logEntries: LogEntry[];
  addCredits: (delta: number) => void;
  addEnergy: (delta: number) => void;
  addCargo: (symbol: string, qty: number) => void;
  addDiscovered: (atomicNumber: number) => void;
  reset: () => void;
}

function buildLogEntries(phase: string): LogEntry[] {
  const now = Date.now();
  const entries: LogEntry[] = [];
  const push = (offset: number, phaseName: string, message: string) =>
    entries.push({ timestamp: now - offset, phase: phaseName, message, category: 'system' });

  switch (phase) {
    case 'INSTALL_GATE':
      push(2000, 'install_gate_shown', 'Mission brief shown on first launch');
      break;
    case 'STAR_SYSTEM_HUB':
      push(500, 'system_hub_shown', 'Star system hub loaded with Sol');
      push(100, 'body_selected', 'Selected Earth body');
      break;
    case 'SPACEPORT_WELCOME':
      push(500, 'spaceport_arrival', 'Arrived at orbiting Spaceport');
      break;
    case 'SPACEPORT_MARKET':
      push(200, 'market_opened', 'Spaceport market opened');
      push(100, 'trade_completed', 'Trade completed: bought 3 Fe');
      break;
    case 'SPACEPORT_JOB_BOARD':
      push(200, 'job_board_opened', 'Job Board opened at Sol');
      break;
    case 'IN_TRANSIT':
      push(3000, 'transit_started', 'Initiated warp transit');
      push(1000, 'hop_completed', 'Hop completed');
      break;
    case 'ORBITING_BODY':
      push(500, 'orbit_started', 'Entered orbit around Earth');
      break;
    case 'LANDED_MINING':
      push(3000, 'mining_started', 'Mining operation started');
      push(1000, 'element_mined', 'Mined 5 Fe units');
      break;
    case 'PIRATE_ENCOUNTER':
      push(1000, 'pirate_ambush', 'Pirate ambush initiated');
      push(500, 'evaded', 'Evaded pirate ambush with 0 cargo lost');
      break;
    case 'PIRATE_LOSS':
      push(100, 'loss_screen', 'Pirate loss screen displayed');
      break;
    case 'MINING_PROBE_LANDER':
      push(2000, 'descent_complete', 'Descent completed, probe released');
      push(1000, 'landing_resolved', 'Probe anchored on a flat pad');
      break;
    case 'END_GAME':
      push(500, 'victory_screen', 'Codex complete — all 118 elements discovered');
      break;
    default:
      push(0, 'idle', 'Screen rendered');
  }
  return entries;
}

function phaseInitialState(phase: string): {
  credits?: number;
  energy?: number;
  cargoHold?: { symbol: string; quantity: number }[];
  discoveredElementIds?: number[];
  logEntries?: LogEntry[];
} {
  const base: { credits?: number; energy?: number } = { credits: 100, energy: MAX_ENERGY };
  switch (phase) {
    case 'INSTALL_GATE':
      return { ...base, logEntries: buildLogEntries(phase) };
    case 'STAR_SYSTEM_HUB':
      return {
        ...base,
        cargoHold: [{ symbol: 'Au', quantity: 15 }],
        discoveredElementIds: [26, 79],
        logEntries: buildLogEntries(phase),
      };
    case 'SPACEPORT_WELCOME':
      return {
        ...base,
        cargoHold: [{ symbol: 'C', quantity: 30 }],
        discoveredElementIds: [26],
        logEntries: buildLogEntries(phase),
      };
    case 'SPACEPORT_MARKET':
      return {
        ...base,
        cargoHold: [{ symbol: 'Fe', quantity: 40 }],
        discoveredElementIds: [26],
        logEntries: buildLogEntries(phase),
      };
    case 'IN_TRANSIT':
      return {
        ...base,
        cargoHold: [{ symbol: 'Fe', quantity: 10 }],
        discoveredElementIds: [26],
        logEntries: buildLogEntries(phase),
      };
    case 'ORBITING_BODY':
      return {
        ...base,
        cargoHold: [{ symbol: 'Fe', quantity: 10 }],
        discoveredElementIds: [26],
        logEntries: buildLogEntries(phase),
      };
    case 'LANDED_MINING':
      return { ...base, discoveredElementIds: [], logEntries: buildLogEntries(phase) };
    case 'PIRATE_ENCOUNTER':
      return {
        ...base,
        cargoHold: [{ symbol: 'Au', quantity: 15 }],
        discoveredElementIds: [26],
        logEntries: buildLogEntries(phase),
      };
    case 'PIRATE_LOSS':
      return {
        ...base,
        cargoHold: [],
        discoveredElementIds: [26],
        logEntries: buildLogEntries(phase),
      };
    case 'MINING_PROBE_LANDER':
      return { ...base, logEntries: buildLogEntries(phase) };
    case 'END_GAME':
      return {
        ...base,
        cargoHold: [{ symbol: 'Au', quantity: 15 }],
        discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
        logEntries: buildLogEntries(phase),
      };
    default:
      return { ...base, discoveredElementIds: [], logEntries: buildLogEntries(phase) };
  }
}

/** Same HUD title the app derives from the engine phase (see src/lib/hudTitle.ts). */
function resolveDemoHudTitle(phase: string): string {
  return resolveHudTitle({
    gamePhase: phase,
    locationName: 'Sol',
    hopFromName: 'Sol',
    hopToName: 'Proxima',
  });
}

/**
 * DemoShell — shared interactive wrapper used by every story. Owns the
 * game state (credits, energy, cargo, codex, log) so the Screen top bar,
 * drawer tabs, and middle viewport all reflect live changes.
 *
 * `actionDock` is a render prop so docked state-change CTAs can read the same
 * demo state (credits, energy, cargo).
 */
function DemoShell({
  phase,
  actionDock,
  children,
}: {
  phase: string;
  actionDock?: (api: DemoApi) => ReactNode;
  children: (api: DemoApi) => ReactNode;
}) {
  const initial = phaseInitialState(phase);
  const [credits, setCredits] = useState(initial.credits ?? 0);
  const [energy, setEnergy] = useState(initial.energy ?? MAX_ENERGY);
  const [cargoHold, setCargoHold] = useState<CargoSlot[]>(initial.cargoHold ?? []);
  const [discoveredElementIds, setDiscoveredElementIds] = useState<number[]>(
    initial.discoveredElementIds ?? []
  );
  const [logEntries] = useState<LogEntry[]>(initial.logEntries ?? []);
  const [activeTab, setActiveTab] = useState<DrawerTabId>('cargo');

  const addCredits = (delta: number) => setCredits((c) => c + Math.floor(delta));
  const addEnergy = (delta: number) =>
    setEnergy((e) => Math.max(0, Math.min(MAX_ENERGY, e + delta)));
  const addCargo = (symbol: string, qty: number) =>
    setCargoHold((hold) => {
      const idx = hold.findIndex((s) => s.symbol === symbol);
      if (idx < 0) return qty > 0 ? [...hold, { symbol, quantity: qty }] : hold;
      const updated = hold.map((s, i) => (i === idx ? { ...s, quantity: s.quantity + qty } : s));
      return updated.filter((s) => s.quantity > 0);
    });
  const addDiscovered = (atomicNumber: number) =>
    setDiscoveredElementIds((prev) =>
      prev.includes(atomicNumber) ? prev : [...prev, atomicNumber]
    );
  const reset = () => {
    setCredits(0);
    setEnergy(MAX_ENERGY);
    setCargoHold([]);
    setDiscoveredElementIds([]);
  };

  const api: DemoApi = {
    credits,
    energy,
    cargoHold,
    discoveredElementIds,
    logEntries,
    addCredits,
    addEnergy,
    addCargo,
    addDiscovered,
    reset,
  };

  return (
    <Screen
      hideDrawer={phase === 'END_GAME'}
      chrome={phase === 'INSTALL_GATE' ? 'hud-hidden' : 'full'}
      hudTitle={resolveDemoHudTitle(phase)}
      systemName="Sol"
      credits={credits}
      energy={energy}
      tabs={['cargo', 'chat', 'log', 'game', 'debug']}
      activeTab={activeTab}
      onActiveTabChange={setActiveTab}
      actionDock={actionDock?.(api)}
      nextStrip={{ title: 'Scan Cantor b', detail: 'New: Fe, Ni' }}
      drawerData={{
        cargoHold,
        discoveredElementIds,
        logEntries,
      }}
    >
      {children(api)}
    </Screen>
  );
}

// ── Meta ─────────────────────────────────────────────────────────────

const meta: Meta<typeof Screen> = {
  title: '01-Screens/Screen',
  component: Screen,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'iphone15',
    },
  },
};

export default meta;
type Story = StoryObj<typeof Screen>;

// ── 13 stories ─────────────────────────────────────────────────────

export const InstallGate: Story = {
  name: '01 Mission Brief',
  parameters: {
    docs: {
      description: {
        story:
          'First-launch mission brief: the 118-element premise, the three-step loop and the check-in rhythm, one Begin mission CTA, and a dismissible Add to Home Screen tip with a How? sheet.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="INSTALL_GATE"
      actionDock={() => <MissionBriefActionDock onBegin={() => {}} />}
    >
      {() => <MissionBriefScreen />}
    </DemoShell>
  ),
};

export const StarSystemHub: Story = {
  name: '03 Star System Hub',
  parameters: {
    docs: {
      description: {
        story:
          'The Star Map is the screen. At Sol the dock offers Inspect System / Orbit and Back to Spaceport (both secondary) above the course controls, whose single primary CTA is Begin Transit. Nothing changes the game phase until a commit button is pressed.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="STAR_SYSTEM_HUB"
      actionDock={() => (
        <MapDock
          route={{
            summary: STAGE_COURSE,
            hasCourse: true,
            warpAvailable: true,
            currentEnergy: 86,
            maxEnergy: 100,
            needsScan: false,
            onSaveCourse: noop,
            onClearRoute: noop,
            onEngageWarp: noop,
          }}
          onInspectSystem={noop}
          onOpenSpaceport={noop}
        />
      )}
    >
      {() => <DemoMapStage activeRoute={['proxima']} />}
    </DemoShell>
  ),
};

export const StarSystemSheet: Story = {
  name: '03b Star System Sheet',
  parameters: {
    docs: {
      description: {
        story:
          'Inspect-first: tapping the ship’s system, a planet, a moon or the port opens the system sheet over the live map. Orbit view and body cards are read-only; Scan / Go to <body> and Back to Spaceport are the commit buttons in its dock.',
      },
    },
  },
  render: () => (
    <DemoShell phase="STAR_SYSTEM_HUB">
      {() => (
        <DemoMapStage>
          <PhaseSheet
            title="Sol System"
            dock={<StarSystemActionDock hasSpaceport onOpenSpaceport={noop} />}
          >
            <StarSystemScreen systemName="Sol" onSelectBody={noop} />
          </PhaseSheet>
        </DemoMapStage>
      )}
    </DemoShell>
  ),
};

export const SpaceportWelcome: Story = {
  name: '04 Spaceport Welcome',
  parameters: {
    docs: {
      description: {
        story:
          'Spaceport hub: ready deliveries on top, then a 2×2 grid of tiles (Market with its Codex count, Job Board with new jobs, Star Map, Probe Bay), with Undock (primary) and Continue Route pinned in the action dock.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="SPACEPORT_WELCOME"
      actionDock={(_api) => <SpaceportWelcomeActionDock onUndock={() => {}} />}
    >
      {() => (
        <SpaceportWelcomeScreen
          badges={{ codexCount: 112, newContractCount: 2 }}
          onEnterMarket={() => {}}
          onOpenJobBoard={() => {}}
          onOpenStarMap={() => {}}
        />
      )}
    </DemoShell>
  ),
};

export const SpaceportJobBoard: Story = {
  name: '05b Spaceport Job Board',
  parameters: {
    docs: {
      description: {
        story:
          'Job Board at Sol: fog-of-war filtered Local contracts (engine `getAvailableContractsForPort`), Active Contracts (0 / 4), and Leave Job Board. See 01-Screens/Spaceport Job Board for detail, ready-to-deliver and expiry states.',
      },
    },
  },
  render: () => {
    const world = createInitialGameState('sol-prime-001');
    const listings = getAvailableContractsForPort(world, 'sol');
    return (
      <DemoShell
        phase="SPACEPORT_JOB_BOARD"
        actionDock={() => <SpaceportJobBoardActionDock onLeave={() => {}} />}
      >
        {(api) => (
          <SpaceportJobBoardScreen
            systemName="Sol"
            credits={api.credits}
            cards={buildJobBoard({ ...world, gamePhase: 'SPACEPORT_JOB_BOARD' }, listings).cards}
            deliveries={[]}
            nameOf={(id) => world.universeNodes[id]?.name ?? id}
            onAccept={() => {}}
            onComplete={() => {}}
          />
        )}
      </DemoShell>
    );
  },
};

export const SpaceportMarket: Story = {
  name: '05 Spaceport Market',
  parameters: {
    docs: {
      description: {
        story:
          'Static seeded bid/ask market: search, filter pills (All, In hold, ★ For Codex, Rare+) and a list of TradeRows with the Recon and Survey probes on top. Tapping a row opens the trade sheet; confirming updates Credits & Cargo immediately. Back to Spaceport sits in the action dock.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="SPACEPORT_MARKET"
      actionDock={(_api) => <SpaceportMarketActionDock onLeaveMarket={() => {}} />}
    >
      {(api) => (
        <SpaceportMarketScreen
          credits={api.credits}
          cargoHold={api.cargoHold}
          market={marketAt(createInitialGameState('sol-prime-001').portMarkets, 'sol')}
          discoveredElementIds={[1, 26]}
          probeTrade={{
            credits: api.credits,
            owned: { recon: 1, survey: 0 },
            onBuy: (tierId) => api.addCredits(-PROBE_SPECS[tierId].costCredits),
          }}
          onBuy={(symbol, qty, price) => {
            api.addCredits(-price * qty);
            api.addCargo(symbol, qty);
          }}
          onSell={(symbol, qty, price) => {
            api.addCredits(price * qty);
            api.addCargo(symbol, -qty);
          }}
        />
      )}
    </DemoShell>
  ),
};

export const InTransit: Story = {
  name: '06 In Transit',
  parameters: {
    docs: {
      description: {
        story:
          'Full-viewport single-leg warp transit with an Arrives-in countdown with the arrival clock, a lane progress track, a While-you-wait list, and Tap to go faster.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="IN_TRANSIT"
      actionDock={(_api) => <StarTravelActionDock onTimeSkip={() => {}} />}
    >
      {() => (
        <StarTravelScreen
          fromName="Sol"
          toName="Proxima"
          energyCost={7}
          legsRemaining={1}
          arrivesIn="0:45"
          arrivalClock="7:42 PM"
          progress={62}
          waitCards={[
            { id: 'job', title: 'Deliver: Amara Okafor', detail: 'Pays 480 CR on arrival' },
            {
              id: 'system',
              title: 'Proxima Details',
              detail: '3 planets · 1 moon',
              chips: ['Iron', 'Neon'],
            },
          ]}
        />
      )}
    </DemoShell>
  ),
};

export const OrbitingBodyAndScanning: Story = {
  name: '07 Orbiting Body & Scanning',
  parameters: {
    docs: {
      description: {
        story:
          'Focused orbital view around a celestial body: the Scan offer starts the Orbital Planet Scanr, and winning it reveals the minable elements.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="ORBITING_BODY"
      actionDock={(_api) => (
        <OrbitingActionDock
          isScanned={true}
          bodyName="Earth"
          establishing={false}
          onScanBody={() => {}}
          onApproachLanding={() => {}}
          onBackToSystem={() => {}}
        />
      )}
    >
      {() => (
        <OrbitingScreen
          bodyName="Earth"
          moonCount={1}
          isScanned={true}
          visualSpec={getBodyVisualSpec('storybook-sector-13', { id: 'earth', kind: 'planet' })}
          minableElements={['Fe', 'O', 'Si']
            .map((symbol) => ELEMENTS.find((el) => el.symbol === symbol))
            .filter((el): el is PeriodicElement => el !== undefined)}
          establishing={false}
          establishmentTier={0}
          establishmentProgressPct={0}
          establishmentSecondsToNext={0}
          colony={null}
        />
      )}
    </DemoShell>
  ),
};

export const LandedMining: Story = {
  name: '08 Landed Mining',
  parameters: {
    docs: {
      description: {
        story:
          'Surface continuous idle mining with Select Element dropdown, continuous cycle progress bar, Tap to accelerate cadence clicker, Take Off / Leave Surface.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="LANDED_MINING"
      actionDock={(_api) => (
        <MiningActionDock
          canAccelerate
          onAccelerate={() => {
            _api.addCargo('Fe', 1);
            _api.addDiscovered(26);
          }}
          onTakeOff={() => {}}
        />
      )}
    >
      {(api) => (
        <MiningScreen
          credits={api.credits}
          bodyName="Earth"
          visualSpec={getBodyVisualSpec('storybook-sector-13', { id: 'earth', kind: 'planet' })}
          cargo={Object.fromEntries(api.cargoHold.map((slot) => [slot.symbol, slot.quantity]))}
          discoveredElementIds={api.discoveredElementIds}
          selectedElement={ELEMENTS.find((e) => e.symbol === 'Fe') ?? null}
          elements={ELEMENTS.slice(0, 5)}
          onSelectElement={() => {}}
          cycleProgressSeconds={12}
        />
      )}
    </DemoShell>
  ),
};

export const PirateEncounter: Story = {
  name: '10 Pirate Encounter',
  parameters: {
    docs: {
      story:
        'Standard docked mid-hop pirate ambush: TopHudBar, the Signal Jammer in the scrollable middle (match the red carrier frequency and amplitude within ±10% in 10s), and the d100 skip in the bottom action dock above the drawer tab bar. In the live game this play stage is chromeless; the Pirate Interception! headline and at-stake cargo line live on the Instructions stage before it.',
    },
  },
  render: () => (
    <DemoShell
      phase="PIRATE_ENCOUNTER"
      actionDock={() => <SIGNAL_JAMMER_UI.Dock onAcceptD100Roll={() => {}} onAbort={() => {}} />}
    >
      {() => (
        <SignalJammerScreen
          wave={{ frequencyHz: 3.2, amplitudePercent: 60 }}
          tuning={{ frequencyHz: 2.9, amplitudePercent: 40, engaged: true }}
          locks={{ frequency: true, amplitude: false }}
          remainingSeconds={6.4}
          onTune={() => {}}
          onStep={() => () => {}}
        />
      )}
    </DemoShell>
  ),
};

export const PirateLoss: Story = {
  name: '11 Pirate Loss',
  parameters: {
    docs: {
      description: {
        story:
          'Full-screen defeat resolution showing stolen cargo units, empty-hold override, -5 EN thruster damage clamped at 0 EN, and Continue Transit.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="PIRATE_LOSS"
      actionDock={() => <PirateLossActionDock onContinueTransit={() => {}} />}
    >
      {(_api) => (
        <PirateLossScreen
          stolenCargo={[{ symbol: 'Au', name: 'Gold', quantity: 15 }]}
          hasEmptyHold={false}
          teaching={{
            laneLine: 'Sol → Kolmogorov is now marked ☠ on your chart',
            nextStep: { title: 'Arriving at Kolmogorov', detail: '2m left' },
          }}
        />
      )}
    </DemoShell>
  ),
};

export const CodexVictory: Story = {
  name: '12 Codex Victory',
  parameters: {
    docs: {
      description: {
        story:
          'Celebratory full-screen win state upon logging all 118 Periodic Table elements, displaying all 3 Prestige counters, Endless Mode, Inspect Full Codex, and Start New Run.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="END_GAME"
      actionDock={() => (
        <EndGameActionDock
          outcome="CODEX_VICTORY"
          seed="sol-prime-001"
          showWipFeatures
          onEndlessMode={() => {}}
          onInspectCodex={() => {}}
          onNewRun={() => {}}
        />
      )}
    >
      {() => (
        <EndGameScreen
          outcome="CODEX_VICTORY"
          headline="Codex Complete"
          narrative="All 118 elements logged. The Star Codex is yours, Captain."
          summary={{
            seed: 'sol-prime-001',
            discoveredCount: 118,
            discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
            systemsVisited: 42,
            bodiesLanded: 17,
            contractsCompleted: 9,
            totalLoanBorrowedCredits: 750,
            totalCreditsEarned: 12345,
            durationLabel: '2d 4h 12m 30s',
            debugCommandUsed: false,
          }}
        />
      )}
    </DemoShell>
  ),
};

export const Bankruptcy: Story = {
  name: '12b Bankruptcy',
  parameters: {
    docs: {
      description: {
        story:
          'Unified End Game screen for bankruptcy: crew abandonment and repossession narrative, run summary card, and Start New Run only (no Endless Mode).',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="END_GAME"
      actionDock={() => (
        <EndGameActionDock outcome="BANKRUPTCY" seed="sol-prime-001" onNewRun={() => {}} />
      )}
    >
      {() => (
        <EndGameScreen
          outcome="BANKRUPTCY"
          headline="Bankrupt"
          narrative="The ship is repossessed, the crew has abandoned ship, and the cargo is seized against the debt."
          summary={{
            seed: 'sol-prime-001',
            discoveredCount: 37,
            discoveredElementIds: Array.from({ length: 37 }, (_, i) => i + 1),
            systemsVisited: 8,
            bodiesLanded: 3,
            contractsCompleted: 1,
            totalLoanBorrowedCredits: 300,
            totalCreditsEarned: 640,
            durationLabel: '1d 2h 0m 5s',
            debugCommandUsed: false,
          }}
        />
      )}
    </DemoShell>
  ),
};

// ── Chrome variants ────────────────────────────────────────────────────

/** A fullscreen play surface: the only content a chromeless screen shows. */
function PlaySurface() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 bg-card p-6 text-center text-card-foreground">
      <h1 className="text-title font-bold">Fullscreen play surface</h1>
      <p className="text-muted-foreground">
        Under chrome="none" the child alone fills the viewport — no HUD, menu row, help bar, action
        dock, drawer or desktop deck is mounted around it.
      </p>
    </div>
  );
}

export const FullChrome: Story = {
  name: '13 Full Chrome',
  parameters: {
    docs: {
      description: {
        story:
          'The default chrome="full" shell: Top HUD, help strip, action dock and bottom drawer around the same content the chromeless story shows bare. Compare the two to see exactly what fullscreen play drops.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="STAR_SYSTEM_HUB"
      actionDock={() => <MissionBriefActionDock onBegin={() => {}} />}
    >
      {() => <PlaySurface />}
    </DemoShell>
  ),
};

export const ChromelessPlay: Story = {
  name: '14 Chromeless Play',
  parameters: {
    docs: {
      description: {
        story:
          'chrome="none": the chromeless variant for fullscreen minigame play. nextStrip and actionDock are passed deliberately to show they are suppressed — the child fills the whole viewport on phone and on the ≥1280px desktop deck alike, with no way out but the minigame itself.',
      },
    },
  },
  render: () => (
    <Screen
      chrome="none"
      hudTitle="Signal Jammer"
      systemName="Sol"
      credits={100}
      energy={100}
      nextStrip={{ title: 'Tap Go', detail: 'to continue' }}
      actionDock={<MissionBriefActionDock onBegin={() => {}} />}
    >
      <PlaySurface />
    </Screen>
  ),
};

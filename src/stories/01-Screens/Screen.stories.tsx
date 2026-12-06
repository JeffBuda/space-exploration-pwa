import type { Meta, StoryObj } from '@storybook/react';
import { useState, type ReactNode } from 'react';
import { Screen, type DrawerTabId } from '@/components/layout/Screen';
import { InstallScreen, InstallActionDock } from '@/components/screens/InstallScreen';
import { resolveHudRegenLabel, resolveHudTitle } from '@/lib/hudTitle';
import { resolveHelpText } from '@/lib/helpText';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { WelcomeScreen } from '@/components/screens/WelcomeScreen';
import { StarSystemScreen, StarSystemActionDock } from '@/components/screens/StarSystemScreen';
import { SpaceportWelcomeScreen } from '@/components/screens/SpaceportWelcomeScreen';
import { SpaceportMarketScreen } from '@/components/screens/SpaceportMarketScreen';
import {
  SpaceportJobBoardScreen,
  SpaceportJobBoardActionDock,
} from '@/components/contracts/SpaceportJobBoardScreen';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { getAvailableJobsForPort } from '@/engine/jobBoardGenerator';
import { ActionButton } from '@/components/elements/ActionButton';
import { StarTravelScreen, StarTravelActionDock } from '@/components/screens/StarTravelScreen';
import { OrbitingScreen, OrbitingActionDock } from '@/components/screens/OrbitingScreen';
import { LandingScreen, LandingApproachActionDock } from '@/components/screens/LandingScreen';
import { MiningScreen, MiningActionDock } from '@/components/screens/MiningScreen';
import { PirateScreen, PirateScreenActionDock } from '@/components/screens/PirateScreen';
import { PirateLossScreen, PirateLossActionDock } from '@/components/screens/PirateLossScreen';
import {
  UnsafeRecoveryScreen,
  UnsafeRecoveryScreenActionDock,
} from '@/components/screens/UnsafeRecoveryScreen';
import { VictoryScreen, VictoryActionDock } from '@/components/screens/VictoryScreen';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { getPortMarket } from '@/lib/market';
import type { CargoSlot } from '@/engine/mapTypes';

const MAX_ENERGY = 100;

export interface LogEntry {
  timestamp: number;
  phase: string;
  message: string;
}

// ── Demo state shared between Screen (top bar + drawer) and the middle viewport ──

interface DemoApi {
  credits: number;
  energy: number;
  cargoHold: CargoSlot[];
  discoveredElementIds: number[];
  logEntries: LogEntry[];
  /** Pirate ambush: whether the evasion meter is full (Continue Transit enabled). */
  ambushResolved: boolean;
  resolveAmbush: () => void;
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
    entries.push({ timestamp: now - offset, phase: phaseName, message });

  switch (phase) {
    case 'INSTALL_GATE':
      push(2000, 'install_gate_shown', 'Install screen shown on first launch');
      break;
    case 'WELCOME_BRIEFING':
      push(1000, 'welcome_shown', 'Welcome briefing displayed');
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
    case 'LANDING_APPROACH':
      push(2000, 'landing_started', 'Landing approach initiated');
      push(500, 'landing_complete', 'Landing completed successfully');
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
    case 'UNSAFE_RECOVERY':
      push(2000, 'landing_complete', 'Descent completed on an Unsafe body');
      push(1000, 'ship_destroyed', 'Vessel destroyed — Cargo Hold wiped');
      break;
    case 'CODEX_VICTORY':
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
    case 'WELCOME_BRIEFING':
      return { ...base, discoveredElementIds: [], logEntries: buildLogEntries(phase) };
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
    case 'LANDING_APPROACH':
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
    case 'UNSAFE_RECOVERY':
      return {
        ...base,
        cargoHold: [{ symbol: 'Fe', quantity: 12 }],
        discoveredElementIds: [26, 79],
        logEntries: buildLogEntries(phase),
      };
    case 'CODEX_VICTORY':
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

/** Same help copy the app derives from engine state (see src/lib/helpText.ts). */
function resolveDemoHelpText(phase: string): string {
  return resolveHelpText({
    gamePhase: phase as GamePhase,
    currentLocationId: 'sol',
    universeNodes: {},
    activeRoute: [],
    selectedBodyId: null,
    scannedBodyIds: [],
    miningElement: null,
  });
}

/**
 * DemoShell — shared interactive wrapper used by every story. Owns the
 * game state (credits, energy, cargo, codex, log) so the Screen top bar,
 * drawer tabs, and middle viewport all reflect live changes.
 *
 * `actionDock` is a render prop so docked state-change CTAs can read the same
 * demo state (e.g. the pirate ambush's Continue Transit enablement).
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
  const [activeTab, setActiveTab] = useState<DrawerTabId>('nav');
  const [ambushResolved, setAmbushResolved] = useState(false);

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
    ambushResolved,
    resolveAmbush: () => setAmbushResolved(true),
    addCredits,
    addEnergy,
    addCargo,
    addDiscovered,
    reset,
  };

  const showStatusBar = phase !== 'INSTALL_GATE' && phase !== 'WELCOME_BRIEFING';

  return (
    <Screen
      showStatusBar={showStatusBar}
      hudTitle={resolveDemoHudTitle(phase)}
      systemName="Sol"
      credits={credits}
      energy={energy}
      regenLabel={resolveHudRegenLabel(phase)}
      tabs={['nav', 'cargo', 'codex', 'log', 'game', 'debug']}
      activeTab={activeTab}
      onActiveTabChange={setActiveTab}
      actionDock={actionDock?.(api)}
      helpText={resolveDemoHelpText(phase)}
      drawerData={{
        nodes: undefined,
        edges: undefined,
        currentLocationId: 'sol',
        activeRoute: [],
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
      defaultViewport: 'iphone14',
    },
  },
};

export default meta;
type Story = StoryObj<typeof Screen>;

// ── 13 stories ─────────────────────────────────────────────────────

export const InstallGate: Story = {
  name: '01 Install Gate',
  parameters: {
    docs: {
      description: {
        story:
          'Blocks non-standalone mobile Safari with Share -> Add to Home Screen instructions and How to Install Guide button.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="INSTALL_GATE"
      actionDock={() => (
        <InstallActionDock showWipFeatures onHowToInstall={() => {}} onDismiss={() => {}} />
      )}
    >
      {() => <InstallScreen />}
    </DemoShell>
  ),
};

export const WelcomeBriefing: Story = {
  name: '02 Welcome Briefing',
  parameters: {
    docs: {
      description: {
        story:
          'Standalone session briefing with New Expedition (initializes Sol, 100 CR, 100/100 EN, 1.0 EN/min) and Resume Expedition (WelcomeBackModal + NewRunConfirmModal).',
      },
    },
  },
  render: () => (
    <DemoShell phase="WELCOME_BRIEFING">
      {(api) => (
        <WelcomeScreen
          hasExistingSave={api.discoveredElementIds.length > 5}
          initialCredits={api.credits}
          initialEnergy={api.energy}
        />
      )}
    </DemoShell>
  ),
};

export const StarSystemHub: Story = {
  name: '03 Star System Hub',
  parameters: {
    docs: {
      description: {
        story:
          'Orbital hub at Sol (toggleable intermediate multi-hop system) with celestial bodies, pre-scan spectral hints, Select Body, Open Spaceport Market, and contextual Continue Route CTA.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="STAR_SYSTEM_HUB"
      actionDock={(_api) => (
        <StarSystemActionDock
          hasSpaceport={true}
          onOpenSpaceport={() => {}}
          routeSummary={{
            legs: [],
            totalDistanceLY: 0,
            totalEnergyCost: 0,
            totalDurationSeconds: 0,
            canAfford: true,
            energyShortfall: 0,
          }}
        />
      )}
    >
      {() => (
        <StarSystemScreen
          systemName="Sol"
          systemSafety="Safe"
          hasSpaceport={true}
          routeSummary={{
            legs: [
              {
                legIndex: 0,
                fromNodeId: 'sol',
                toNodeId: 'proxima',
                toNodeName: 'Proxima Centauri',
                distanceLY: 4.2,
                energyCost: 42,
                durationSeconds: 126,
              },
            ],
            totalDistanceLY: 4.2,
            totalEnergyCost: 42,
            totalDurationSeconds: 126,
            canAfford: true,
            energyShortfall: 0,
          }}
          onSelectBody={() => {}}
          onOpenSpaceport={() => {}}
        />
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
          'Spaceport arrival screen with port greeting, economy highlights, Credits/Cargo summary, Enter Market, Undock, and Continue Route CTA.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="SPACEPORT_WELCOME"
      actionDock={(_api) => (
        <>
          <ActionButton
            variant="default"
            className="min-h-[48px] w-full min-w-[44px]"
            onClick={() => {}}
          >
            Enter Market
          </ActionButton>
          <ActionButton
            variant="outline"
            className="min-h-[48px] w-full min-w-[44px]"
            onClick={() => {}}
          >
            Undock to System Orbit
          </ActionButton>
          <ActionButton
            variant="default"
            className="min-h-[48px] w-full min-w-[44px]"
            onClick={() => {}}
          >
            Continue Route
          </ActionButton>
        </>
      )}
    >
      {(api) => (
        <SpaceportWelcomeScreen
          systemName="Sol"
          credits={api.credits}
          energy={api.energy}
          maxEnergy={MAX_ENERGY}
          cargoCount={api.cargoHold.length}
          onEnterMarket={() => {}}
          onUndock={() => {}}
          onContinueRoute={() => {}}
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
          'Job Board at Sol: fog-of-war filtered Local contracts (engine `getAvailableJobsForPort`), Active Contracts (0 / 4 Slots), and Leave Job Board. See 01-Screens/Spaceport Job Board for detail, ready-to-deliver and expiry states.',
      },
    },
  },
  render: () => {
    const world = createInitialGameState('sol-prime-001');
    const listings = getAvailableJobsForPort({ ...world, gamePhase: 'SPACEPORT_JOB_BOARD' }, 'sol');
    return (
      <DemoShell
        phase="SPACEPORT_JOB_BOARD"
        actionDock={() => <SpaceportJobBoardActionDock onLeave={() => {}} />}
      >
        {(api) => (
          <SpaceportJobBoardScreen
            systemName="Sol"
            credits={api.credits}
            listings={listings}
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
          'Static seeded bid/ask market with element selector, -1/+1/MAX stepper, Buy/Sell execution updating Credits & Cargo immediately, and Leave Market.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="SPACEPORT_MARKET"
      actionDock={(_api) => (
        <ActionButton
          variant="outline"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={() => {}}
        >
          Leave Market
        </ActionButton>
      )}
    >
      {(api) => (
        <SpaceportMarketScreen
          credits={api.credits}
          cargoHold={api.cargoHold}
          market={getPortMarket('sol')}
          onBuy={(symbol, qty, price) => {
            api.addCredits(-price * qty);
            api.addCargo(symbol, qty);
          }}
          onSell={(symbol, qty, price) => {
            api.addCredits(price * qty);
            api.addCargo(symbol, -qty);
          }}
          onLeaveMarket={() => {}}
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
          'Full-viewport single-leg warp transit with live countdown, goal-gradient progress bar, queued remaining legs badge, Time-Skip/Accelerate clicker, and Cancel Hop (Emergency Drop).',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="IN_TRANSIT"
      actionDock={(_api) => (
        <StarTravelActionDock
          comboTier={0}
          secondsPerTap={1}
          onTimeSkip={() => {}}
          onCancelHop={() => {}}
        />
      )}
    >
      {() => (
        <StarTravelScreen
          fromNodeId="Sol"
          toNodeId="Proxima"
          legDurationSeconds={120}
          energyCost={7}
          remainingSeconds={45}
          legsRemaining={1}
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
          'Focused orbital view around a celestial body with Scan -> Accelerate Scan cadence clicker transitioning unscanned spectral hints to revealed Safe/Unsafe classification and minable elements.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="ORBITING_BODY"
      actionDock={(_api) => (
        <OrbitingActionDock
          isScanned={true}
          scanRemainingSeconds={0}
          scanComplete={true}
          onTimeSkip={() => {}}
          onApproachLanding={() => {}}
          onBackToSystem={() => {}}
        />
      )}
    >
      {() => (
        <OrbitingScreen
          bodyName="Earth"
          isScanned={true}
          safety="safe"
          spectralHints={['H', 'He', 'C', 'N', 'O']}
          minableElements={['Fe', 'O', 'Si']
            .map((symbol) => ELEMENTS.find((el) => el.symbol === symbol))
            .filter((el): el is PeriodicElement => el !== undefined)}
          scanProgress={100}
          scanComplete={true}
          scanRemainingSeconds={0}
        />
      )}
    </DemoShell>
  ),
};

export const LandingApproachAndHazard: Story = {
  name: '08 Landing Approach & Hazard',
  parameters: {
    docs: {
      description: {
        story:
          'Descent staging and active countdown with Safe vs Unsafe toggle, Land (cadence acceleration), Leave; completing landing on Unsafe routes to the standard docked Unsafe Recovery screen.',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="LANDING_APPROACH"
      actionDock={(_api) => (
        <LandingApproachActionDock
          landingDurationSeconds={20}
          descentRemainingSeconds={10}
          descentComplete={false}
          safety="unsafe"
          onTimeSkip={() => {}}
          onBackToOrbit={() => {}}
          onLeave={() => {}}
        />
      )}
    >
      {() => (
        <LandingScreen
          bodyName="Mars"
          safety="unsafe"
          landingDurationSeconds={20}
          descentProgress={50}
          descentComplete={false}
          descentRemainingSeconds={10}
        />
      )}
    </DemoShell>
  ),
};

export const LandedMining: Story = {
  name: '09 Landed Mining',
  parameters: {
    docs: {
      description: {
        story:
          'Surface continuous idle mining with Select Element dropdown, continuous cycle progress bar, Accelerate Extraction cadence clicker, Take Off / Leave Surface.',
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
          cargo={Object.fromEntries(api.cargoHold.map((slot) => [slot.symbol, slot.quantity]))}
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
        'Standard docked mid-hop pirate ambush: TopHudBar, inline countdown + evasion meter + Pulse Thrusters cadence clicker in the scrollable middle, and the primary Continue Transit CTA in the bottom action dock above the drawer tab bar (enabled once the meter is full).',
    },
  },
  render: () => (
    <DemoShell
      phase="PIRATE_ENCOUNTER"
      actionDock={(_api) => (
        <PirateScreenActionDock
          ambushRemainingSeconds={60}
          onTimeSkip={() => {}}
          onContinueTransit={() => {}}
          onResolved={_api.resolveAmbush}
        />
      )}
    >
      {(api) => (
        <PirateScreen
          ambushRemainingSeconds={60}
          onResolved={api.resolveAmbush}
          onTimeSkip={() => {}}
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
        />
      )}
    </DemoShell>
  ),
};

export const UnsafeRecovery: Story = {
  name: '12 Unsafe Recovery',
  parameters: {
    docs: {
      description: {
        story:
          'Standard docked UNSAFE_RECOVERY screen: TopHudBar, hull-loss alert, wiped Cargo Hold summary, and preserved Credits & Codex readout in the scrollable middle; the primary Accept Tow to Spaceport CTA sits in the bottom action dock above the drawer tab bar (no modal).',
      },
    },
  },
  render: () => (
    <DemoShell
      phase="UNSAFE_RECOVERY"
      actionDock={() => <UnsafeRecoveryScreenActionDock onAccept={() => {}} />}
    >
      {(api) => (
        <UnsafeRecoveryScreen
          credits={api.credits}
          cargoHold={api.cargoHold}
          discoveredCount={api.discoveredElementIds.length}
          totalElements={ELEMENTS.length}
        />
      )}
    </DemoShell>
  ),
};

export const CodexVictory: Story = {
  name: '13 Codex Victory',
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
      phase="CODEX_VICTORY"
      actionDock={() => (
        <VictoryActionDock
          showWipFeatures
          onEndlessMode={() => {}}
          onInspectCodex={() => {}}
          onNewRun={() => {}}
        />
      )}
    >
      {() => (
        <VictoryScreen
          prestige={{
            systemsDiscovered: 12,
            planetsDiscovered: 42,
            totalResourcesMined: 314,
          }}
        />
      )}
    </DemoShell>
  ),
};

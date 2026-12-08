/**
 * Declarative Feature Readiness Registry.
 *
 * Single source of truth for which screens, bottom-drawer tabs, and
 * primary-action controls are `verified` (shipped to all players in the
 * default PWA) versus `wip` (work-in-progress: hidden from the DOM unless the
 * in-memory 'Show WIP Features' toggle is on).
 *
 * The registry is pure data: no React, no DOM, no engine imports at runtime
 * (only the `GamePhase` type). `showWipFeatures` itself never leaves React
 * memory — it is never persisted to IndexedDB (`space_idle_db`) or
 * `localStorage`, and never survives a reload.
 */
import { lookup } from '@/lib/records';
import type { GamePhase } from '@/engine/gameStateMachine.types';

export type FeatureReadiness = 'verified' | 'wip';

/** Bottom drawer tab ids — single source of truth shared with BottomDrawer. */
export type DrawerTabId = 'nav' | 'cargo' | 'chat' | 'log' | 'game' | 'debug' | 'achievements';

/** Namespaced control id, e.g. `'victory.inspect-codex'` or `'debug.clear-logs'`. */
export type ControlId = string;

export interface FeatureEntry {
  readonly readiness: FeatureReadiness;
  /** Human-readable label for dev tooling and WIP badge tooltips. */
  readonly label: string;
}

export interface FeatureRegistry {
  readonly screens: Readonly<Record<GamePhase | 'WELCOME_BRIEFING', FeatureEntry>>;
  readonly drawerTabs: Readonly<Record<DrawerTabId, FeatureEntry>>;
  readonly controls: Readonly<Record<ControlId, FeatureEntry>>;
}

export const FEATURE_REGISTRY: FeatureRegistry = {
  screens: {
    INSTALL_GATE: { readiness: 'verified', label: 'Install Gate' },
    STAR_SYSTEM_HUB: { readiness: 'verified', label: 'Star System Hub' },
    SPACEPORT_WELCOME: { readiness: 'verified', label: 'Spaceport Welcome' },
    SPACEPORT_MARKET: { readiness: 'verified', label: 'Spaceport Market' },
    SPACEPORT_JOB_BOARD: { readiness: 'verified', label: 'Job Board' },
    IN_TRANSIT: { readiness: 'verified', label: 'In Transit' },
    ORBITING_BODY: { readiness: 'verified', label: 'Orbiting Body' },
    LANDING_APPROACH: { readiness: 'verified', label: 'Landing Approach' },
    UNSAFE_RECOVERY: { readiness: 'verified', label: 'Unsafe Recovery' },
    LANDED_MINING: { readiness: 'verified', label: 'Landed Mining' },
    PIRATE_ENCOUNTER: { readiness: 'verified', label: 'Pirate Encounter' },
    PIRATE_LOSS: { readiness: 'verified', label: 'Pirate Loss' },
    CODEX_VICTORY: { readiness: 'verified', label: 'Codex Victory' },
    // WELCOME_BRIEFING (WelcomeScreen.tsx) is a standalone screen that is not
    // wired to gameReducer and not routed by App.tsx: hidden by default.
    WELCOME_BRIEFING: { readiness: 'wip', label: 'Welcome Briefing (standalone)' },
  } as const,
  drawerTabs: {
    nav: { readiness: 'verified', label: 'Map' },
    cargo: { readiness: 'verified', label: 'Hold' },
    chat: { readiness: 'verified', label: 'StarBot' },
    log: { readiness: 'verified', label: 'Log' },
    game: { readiness: 'verified', label: 'Game' },
    achievements: { readiness: 'verified', label: 'Missions' },
    debug: { readiness: 'verified', label: 'Debug' },
  } as const,
  controls: {
    // ── Verified: wired to a gameReducer dispatch or real local UI state ──
    'nav.remove-stop': { readiness: 'verified', label: 'Remove Route Stop' },
    'nav.clear-route': { readiness: 'verified', label: 'Clear Route' },
    'nav.engage-warp': { readiness: 'verified', label: 'Engage warp' },
    'nav.chart-frontier': { readiness: 'verified', label: 'Chart Sector Edge' },
    'star-system.enter-spaceport': { readiness: 'verified', label: 'Enter Spaceport' },
    'star-system.continue-route': { readiness: 'verified', label: 'Continue Route' },
    'star-system.select-body': { readiness: 'verified', label: 'Select Celestial Body' },
    'spaceport.enter-market': { readiness: 'verified', label: 'Enter Spaceport Market' },
    'spaceport.undock': { readiness: 'verified', label: 'Undock to System Orbit' },
    'spaceport.job-board': { readiness: 'verified', label: 'Open Job Board' },
    'job-board.accept': { readiness: 'verified', label: 'Accept Contract' },
    'job-board.complete': { readiness: 'verified', label: 'Complete Delivery' },
    'job-board.leave': { readiness: 'verified', label: 'Leave Job Board' },
    'contracts.dismiss-notice': { readiness: 'verified', label: 'Dismiss Contract Notice' },
    'spaceport.continue-route': { readiness: 'verified', label: 'Continue Route' },
    'market.select-element': { readiness: 'verified', label: 'Select Market Element' },
    'market.buy': { readiness: 'verified', label: 'Buy' },
    'market.sell': { readiness: 'verified', label: 'Sell' },
    'market.leave-market': { readiness: 'verified', label: 'Back to Spaceport' },
    'orbiting.accelerate-scan': { readiness: 'verified', label: 'Accelerate Scan' },
    'orbiting.approach-landing': { readiness: 'verified', label: 'Land' },
    'orbiting.back-to-system': { readiness: 'verified', label: 'Back to System' },
    'landing.accelerate-descent': { readiness: 'verified', label: 'Land / Accelerate Descent' },
    'landing.abort-descent': { readiness: 'verified', label: 'Abort Descent' },
    'landing.leave-to-system': { readiness: 'verified', label: 'Leave to System' },
    'recovery.accept-tow': { readiness: 'verified', label: 'Accept Tow to Spaceport' },
    'mining.select-element': { readiness: 'verified', label: 'Select Mining Element' },
    'mining.accelerate-extraction': { readiness: 'verified', label: 'Tap to accelerate' },
    'mining.take-off': { readiness: 'verified', label: 'Take Off / Leave Surface' },
    'transit.spool-drive': { readiness: 'verified', label: 'Spool Drive / Time-Skip' },
    'transit.cancel-hop': { readiness: 'verified', label: 'Emergency drop…' },
    'pirate.jammer-tuning': { readiness: 'verified', label: 'Jammer frequency and period' },
    'pirate.d100-skip': { readiness: 'verified', label: 'Roll d100 instead' },
    'pirate-loss.continue-transit': { readiness: 'verified', label: 'Continue Transit' },
    'victory.endless-mode': { readiness: 'verified', label: 'Continue in Endless Play Mode' },
    'victory.new-run': { readiness: 'verified', label: 'Start New Run…' },
    'install.later': { readiness: 'verified', label: 'Later (Dismiss Install Gate)' },
    'hud.more-menu': { readiness: 'verified', label: 'More options (Game, Developer)' },
    'game.export-save': { readiness: 'verified', label: 'Export Save' },
    'game.import-save': { readiness: 'verified', label: 'Import Save' },
    'game.new-run': { readiness: 'verified', label: 'New Run / Reset…' },
    'debug.show-wip-features': { readiness: 'verified', label: 'Show WIP Features' },
    'game.show-help-bar': { readiness: 'verified', label: 'Show Next Step' },
    // ── Verified log controls: wired to the live logStorage ring buffer ──
    'log.copy-logs': { readiness: 'verified', label: 'Copy Logs' },
    // ── WIP: stubbed / no-op / placeholder — hidden unless showWipFeatures ──
    'victory.inspect-codex': { readiness: 'wip', label: 'Inspect Full Codex' },
    'install.how-to-install': { readiness: 'wip', label: 'How to Install Guide' },
    'game.view-guide': { readiness: 'wip', label: 'View Game Guide' },
    'game.install-guide': { readiness: 'wip', label: 'iOS Install Guide' },
    'game.force-update': { readiness: 'wip', label: 'Force UI Update (Preserve Save)' },
  } as const,
};

/** Low-level readiness check: wip gates on the in-memory toggle. */
export function isFeatureEnabled(readiness: FeatureReadiness, showWipFeatures: boolean): boolean {
  return readiness === 'verified' || showWipFeatures;
}

export function isDrawerTabEnabled(tab: DrawerTabId, showWipFeatures: boolean): boolean {
  return isFeatureEnabled(FEATURE_REGISTRY.drawerTabs[tab].readiness, showWipFeatures);
}

export function isControlEnabled(controlId: ControlId, showWipFeatures: boolean): boolean {
  const entry = lookup(FEATURE_REGISTRY.controls, controlId);
  if (!entry) return false;
  return isFeatureEnabled(entry.readiness, showWipFeatures);
}

/** Canonical drawer tab order (mirrors the shell's default tab list). */
const DRAWER_TAB_ORDER: readonly DrawerTabId[] = [
  'nav',
  'cargo',
  'chat',
  'log',
  'game',
  'achievements',
  'debug',
];

/** Ordered drawer tabs that should be rendered for the given toggle state. */
export function getVisibleDrawerTabs(showWipFeatures: boolean): DrawerTabId[] {
  return DRAWER_TAB_ORDER.filter((tab) => isDrawerTabEnabled(tab, showWipFeatures));
}

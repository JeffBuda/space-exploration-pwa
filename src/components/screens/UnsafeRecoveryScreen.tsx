import { ShieldAlert, Ship, BookOpen, Coins } from 'lucide-react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { CargoHoldList } from '@/components/game/CargoHoldList';

export interface UnsafeRecoveryScreenProps {
  /** HUD bar: contextual screen name. */
  systemName: string;
  /** HUD bar: current credits (preserved by the tow). */
  credits: number;
  /** HUD bar: current energy. */
  energy: number;
  /** Cargo that was on board and is wiped by the recovery tow. */
  cargoHold?: { symbol: string; quantity: number }[];
  /** Codex elements logged so far (preserved by the tow). */
  discoveredCount: number;
  /** Total elements required for Codex completion. */
  totalElements: number;
}

function RecoveryHeader() {
  return (
    <div className="flex items-center gap-2 text-center">
      <StatusBadge tone="destructive" compact>
        <ShieldAlert className="h-3 w-3" /> Ship Destroyed
      </StatusBadge>
      <h2 className="text-lg font-bold text-foreground">Unsafe Recovery</h2>
    </div>
  );
}

function HullLossAlert() {
  return (
    <div className="bg-destructive-bg w-full rounded-lg border border-destructive/50 p-3 text-center">
      <p className="text-sm font-bold text-destructive">Total Cargo Loss — Hold Wiped</p>
      <p className="mt-1 text-xs text-muted-foreground">
        The vessel was destroyed on the Unsafe surface. A tow to the nearest Spaceport is the only
        way out.
      </p>
    </div>
  );
}

function WipedCargoSummary({ cargoHold }: { cargoHold: { symbol: string; quantity: number }[] }) {
  return (
    <div className="w-full rounded-lg border border-border bg-muted/30 p-3">
      <p className="mb-2 text-xs font-medium text-secondary-foreground">Cargo Hold — Wiped</p>
      <CargoHoldList cargoHold={cargoHold} />
    </div>
  );
}

function PreservedReadout({
  credits,
  discoveredCount,
  totalElements,
}: {
  credits: number;
  discoveredCount: number;
  totalElements: number;
}) {
  return (
    <div className="grid w-full grid-cols-2 gap-2">
      <div className="rounded-lg border border-border bg-muted/30 p-3 text-center">
        <Coins className="mx-auto h-4 w-4 text-muted-foreground" />
        <p className="mt-1 text-[10px] text-muted-foreground">Credits Preserved</p>
        <p className="font-mono text-sm font-bold text-foreground">{credits} CR</p>
      </div>
      <div className="rounded-lg border border-border bg-muted/30 p-3 text-center">
        <BookOpen className="mx-auto h-4 w-4 text-muted-foreground" />
        <p className="mt-1 text-[10px] text-muted-foreground">Codex Preserved</p>
        <p className="font-mono text-sm font-bold text-foreground">
          {discoveredCount} / {totalElements}
        </p>
      </div>
    </div>
  );
}

/**
 * UnsafeRecoveryScreen — standard UNSAFE_RECOVERY gameplay screen.
 *
 * Scrollable middle content: hull-loss alert, wiped Cargo Hold summary, and the
 * preserved Credits & Codex readout. The primary Accept Tow to Spaceport CTA is
 * rendered by UnsafeRecoveryScreenActionDock in the fixed bottom action dock
 * (above the drawer tab bar) — no modal, so the TopHudBar and BottomDrawer stay
 * visible and accessible.
 */
export function UnsafeRecoveryScreen({
  systemName,
  credits,
  energy,
  cargoHold = [],
  discoveredCount,
  totalElements,
}: UnsafeRecoveryScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar systemName={systemName} credits={credits} energy={energy} />
      <RecoveryHeader />
      <HullLossAlert />
      <WipedCargoSummary cargoHold={cargoHold} />
      <PreservedReadout
        credits={credits}
        discoveredCount={discoveredCount}
        totalElements={totalElements}
      />
    </div>
  );
}

export interface UnsafeRecoveryScreenActionDockProps {
  /** Accepts the tow (ACCEPT_TOW_RECOVERY): cargo wiped, back at the last Spaceport. */
  onAccept: () => void;
}

/**
 * UnsafeRecoveryScreenActionDock — state-change action bar for unsafe recovery.
 * Primary: Accept Tow to Spaceport.
 */
export function UnsafeRecoveryScreenActionDock({ onAccept }: UnsafeRecoveryScreenActionDockProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton
        variant="default"
        className="min-h-[48px] w-full min-w-[44px]"
        onClick={onAccept}
      >
        <Ship className="mr-2 h-4 w-4" /> Accept Tow to Spaceport
      </ActionButton>
    </div>
  );
}

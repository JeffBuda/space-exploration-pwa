import type { ReactNode } from 'react';
import { FactList } from '@/components/elements/FactList';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { COLONY_CONSTANTS, TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatCreditsPerHour, formatDuration } from '@/lib/game';

/** One row of the tier schedule: what a tier costs in time and what a colony locked at it pays. */
export interface ColonyGuideTier {
  readonly tier: number;
  /** Seconds this tier takes to build once the previous tier is earned. */
  readonly buildSeconds: number;
  readonly hourlyPayoutCr: number;
}

export interface ColonyGuideSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The first few tiers, from the engine's schedule and the current average element price. */
  tiers: readonly ColonyGuideTier[];
}

function GuideSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-1">
      <h3 className="text-xs font-semibold text-secondary-foreground">{title}</h3>
      {children}
    </section>
  );
}

function GuideText({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function tierFacts(tiers: readonly ColonyGuideTier[]) {
  return tiers.map((row) => ({
    label: `${formatWholeNumber(row.tier)}% · ${formatDuration(row.buildSeconds)}`,
    value: formatCreditsPerHour(row.hourlyPayoutCr),
  }));
}

/**
 * How a mining colony works, in one scrolling sheet: the idea, the profit-share tiers, how the
 * income serves the Codex victory and where the proceeds show up. It is the long form of the
 * orbit sheet's colony card, which has room for a single line.
 */
export function ColonyGuideSheet({ open, onOpenChange, tiers }: ColonyGuideSheetProps) {
  const {
    ESTABLISH_COST_CR: cost,
    MIN_PROFIT_SHARE_PCT: min,
    MAX_PROFIT_SHARE_PCT: max,
    TIER_BUILD_TIME_MULTIPLIER: slowdown,
  } = COLONY_CONSTANTS;
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="adaptive"
      title="How mining colonies work"
      primaryActionLabel="Got it"
      secondaryActionLabel=""
      onPrimaryAction={() => onOpenChange(false)}
    >
      <div className="max-h-[64dvh] w-full space-y-3 overflow-y-auto overscroll-contain pr-1">
        <GuideSection title="The idea">
          <GuideText>
            Pay {formatWholeNumber(cost)} CR once for a profit share of the elements mined here,
            paid in Credits every hour. There is no upkeep, and it pays while the app is closed.
          </GuideText>
        </GuideSection>
        <GuideSection title="Profit-share tiers">
          <GuideText>
            Your share builds one whole percent at a time, up to {formatWholeNumber(max)}%. Each
            tier takes {formatWholeNumber(slowdown)}× the time of the one before; tap to accelerate.
            It builds only while you stay in orbit. The moment you leave, the colony locks in at the
            whole percent you reached, and progress toward the next percent is lost. Leave before{' '}
            {formatWholeNumber(min)}% and the build is lost.
          </GuideText>
          <FactList facts={tierFacts(tiers)} ariaLabel="Tier schedule" />
        </GuideSection>
        <GuideSection title="Toward victory">
          <GuideText>
            You win by logging all {formatWholeNumber(TOTAL_CODEX_ELEMENTS)} elements. Colony income
            is paid first each hour, so it keeps your Credits above the bankruptcy line and pays for
            the probes that fill your Codex.
          </GuideText>
        </GuideSection>
        <GuideSection title="Where the proceeds go">
          <GuideText>
            In Comms, Financials lists each colony’s share, hourly pay and total profit. The Log,
            filtered to Financial, shows every payout.
          </GuideText>
        </GuideSection>
      </div>
    </ModalSheet>
  );
}

import { ClipboardList, LayoutGrid, Pickaxe, Radar, Satellite, Wrench } from 'lucide-react';
import { HudChip, type HudInfoHandler } from './HudChips';
import { HUD_TIPS } from '@/lib/hudTooltips';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { HudStats } from '@/lib/hudStats';

function MiningChip({
  mining,
  onInfo,
}: {
  mining: NonNullable<HudStats['mining']>;
  onInfo?: HudInfoHandler;
}) {
  return (
    <HudChip
      tone="caution"
      className="hidden sm:inline-flex"
      tip={HUD_TIPS.mining}
      infoId="mining"
      onInfo={onInfo}
      icon={<Pickaxe />}
      aria-label={`Mining ${mining.name}, ${mining.percent}% done`}
    >
      {mining.symbol} {mining.percent}%
    </HudChip>
  );
}

function CodexChip({
  codex,
  onInfo,
}: {
  codex: NonNullable<HudStats['codex']>;
  onInfo?: HudInfoHandler;
}) {
  return (
    <HudChip
      tip={HUD_TIPS.codex}
      infoId="codex"
      onInfo={onInfo}
      icon={<LayoutGrid />}
      aria-label={`${codex.discovered} of ${codex.total} elements discovered`}
    >
      {codex.discovered}/{codex.total}
    </HudChip>
  );
}

/** Recon Probe tiers on board (Mk I / Mk II / Mk III), with legacy recon/survey fallback. */
function ProbeChips({
  probes,
  onInfo,
}: {
  probes: NonNullable<HudStats['probes']>;
  onInfo?: HudInfoHandler;
}) {
  const hasTiered =
    probes.recon_mk1 !== undefined ||
    probes.recon_mk2 !== undefined ||
    probes.recon_mk3 !== undefined;
  if (hasTiered) {
    const tiers = [
      {
        id: 'recon_mk1',
        label: 'Mk I',
        fullName: 'Recon Probe Mk I',
        count: probes.recon_mk1 ?? 0,
      },
      {
        id: 'recon_mk2',
        label: 'Mk II',
        fullName: 'Recon Probe Mk II',
        count: probes.recon_mk2 ?? 0,
      },
      {
        id: 'recon_mk3',
        label: 'Mk III',
        fullName: 'Recon Probe Mk III',
        count: probes.recon_mk3 ?? 0,
      },
    ] as const;
    return (
      <>
        {tiers.map(({ id, label, fullName, count }) =>
          count > 0 ? (
            <HudChip
              key={id}
              tip={HUD_TIPS.reconProbes}
              infoId="reconProbes"
              onInfo={onInfo}
              icon={<Satellite />}
              data-testid={`hud-probe-${id}`}
              aria-label={`${count} ${fullName}s owned`}
            >
              {count} {label}
            </HudChip>
          ) : null
        )}
      </>
    );
  }
  return (
    <>
      {probes.recon > 0 ? (
        <HudChip
          tip={HUD_TIPS.reconProbes}
          infoId="reconProbes"
          onInfo={onInfo}
          icon={<Satellite />}
          data-testid="hud-recon-probes"
          aria-label={`${probes.recon} Recon Probes owned`}
        >
          {probes.recon} recon
        </HudChip>
      ) : null}
      {probes.survey > 0 ? (
        <HudChip
          tip={HUD_TIPS.surveyProbes}
          infoId="surveyProbes"
          onInfo={onInfo}
          icon={<Radar />}
          data-testid="hud-survey-probes"
          aria-label={`${probes.survey} Survey Probes owned`}
        >
          {probes.survey} survey
        </HudChip>
      ) : null}
    </>
  );
}

/** Pending (not yet billed) hourly maintenance; hidden until at least a minute has accrued. */
function MaintenanceChip({
  maintenance,
  onInfo,
}: {
  maintenance: NonNullable<HudStats['maintenance']>;
  onInfo?: HudInfoHandler;
}) {
  const whole = formatWholeNumber(maintenance.pendingCredits);
  if (maintenance.pendingCredits < 1) return null;
  return (
    <HudChip
      tone={maintenance.secondsUntilBill < 600 ? 'caution' : 'neutral'}
      tip={HUD_TIPS.maintenance}
      infoId="maintenance"
      onInfo={onInfo}
      icon={<Wrench />}
      data-testid="hud-pending-maintenance"
      aria-label={`${whole} credits of pending maintenance, next bill in ${maintenance.secondsUntilBill} seconds`}
    >
      Maint {whole} CR
    </HudChip>
  );
}

/** Mining, codex, contracts held and probes on board; empty counters stay hidden. */
export function HudStatChips({ stats, onInfo }: { stats: HudStats; onInfo?: HudInfoHandler }) {
  const { contractCount } = stats;
  return (
    <div className="flex min-w-0 items-center justify-end gap-1 overflow-hidden xl:order-4">
      {stats.mining ? <MiningChip mining={stats.mining} onInfo={onInfo} /> : null}
      {stats.codex ? <CodexChip codex={stats.codex} onInfo={onInfo} /> : null}
      {contractCount > 0 ? (
        <HudChip
          tip={HUD_TIPS.contracts}
          infoId="contracts"
          onInfo={onInfo}
          icon={<ClipboardList />}
          aria-label={`${contractCount} active contracts`}
        >
          {contractCount} {contractCount === 1 ? 'job' : 'jobs'}
        </HudChip>
      ) : null}
      {stats.probes ? <ProbeChips probes={stats.probes} onInfo={onInfo} /> : null}
      {stats.maintenance ? (
        <MaintenanceChip maintenance={stats.maintenance} onInfo={onInfo} />
      ) : null}
    </div>
  );
}

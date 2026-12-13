/** Status colors and words for the reactor. Pure: it reads the sim's numbers and never decides an outcome. */
import type { StatusTone } from '@/components/elements/StatusBadge';
import { MINIGAME } from '@/engine/constants';
import { REACTOR } from '../constants';
import { CORE_IGNITION_MAX_STEPS, qFactorHundredths } from '../sim';
import type { CoreIgnitionConfig, CoreIgnitionMode, Gauges } from '../types';
import { GAUGE_SPECS, gaugePercent, type GaugeRule } from './reactorView';

const WINDOW_LOW_SECONDS = 5;

export interface ReactorStatus {
  readonly label: string;
  readonly tone: StatusTone;
}

export interface TorusPalette {
  readonly plasma: string;
  readonly corona: string;
}

const ENDED_STATUS: Record<Exclude<CoreIgnitionMode, 'PLAYING'>, ReactorStatus> = {
  WON: { label: 'IGNITION LOCKED', tone: 'success' },
  BREACH: { label: 'BREACH', tone: 'danger' },
  QUENCH: { label: 'QUENCH', tone: 'danger' },
  TIMED_OUT: { label: 'WINDOW CLOSED', tone: 'neutral' },
};

const TONE_COLOR: Record<StatusTone, string> = {
  neutral: 'hsl(var(--muted-foreground))',
  action: 'hsl(var(--primary))',
  success: 'hsl(var(--color-success))',
  caution: 'hsl(var(--color-warning))',
  danger: 'hsl(var(--color-danger))',
};

export function gaugeTone(rule: GaugeRule, percent: number): StatusTone {
  if (rule.kind === 'band') {
    return percent >= rule.min && percent <= rule.max ? 'success' : 'caution';
  }
  if (percent >= rule.danger) return 'danger';
  if (percent >= rule.caution) return 'caution';
  return 'success';
}

function strainStatus(gauges: Gauges): ReactorStatus | null {
  const tones = GAUGE_SPECS.filter((spec) => spec.rule.kind === 'limit').map((spec) =>
    gaugeTone(spec.rule, gaugePercent(gauges[spec.key]))
  );
  if (tones.includes('danger')) return { label: 'OVERLOAD', tone: 'danger' };
  if (tones.includes('caution')) return { label: 'UNSTABLE', tone: 'caution' };
  return null;
}

/** The headline status: ended runs name their outcome; a live run reads its strain. */
export function reactorStatus(
  mode: CoreIgnitionMode,
  gauges: Gauges,
  config?: CoreIgnitionConfig
): ReactorStatus {
  if (mode !== 'PLAYING') return ENDED_STATUS[mode];
  if (qFactorHundredths(gauges, config) >= REACTOR.IGNITION_Q)
    return { label: 'NET-POSITIVE', tone: 'success' };
  return strainStatus(gauges) ?? { label: 'SUB-CRITICAL', tone: 'neutral' };
}

export function isWindowLow(step: number, windowSteps: number = CORE_IGNITION_MAX_STEPS): boolean {
  return windowSteps - step <= WINDOW_LOW_SECONDS * MINIGAME.STEPS_PER_SECOND;
}

/** The plasma follows the status; the corona glows violet until the reactor is locked or failed. */
export function torusPalette(tone: StatusTone): TorusPalette {
  const plasmaTone = tone === 'neutral' ? 'action' : tone;
  const coronaTone = tone === 'success' || tone === 'danger' ? tone : 'accent';
  return {
    plasma: TONE_COLOR[plasmaTone],
    corona: coronaTone === 'accent' ? 'hsl(var(--accent))' : TONE_COLOR[coronaTone],
  };
}

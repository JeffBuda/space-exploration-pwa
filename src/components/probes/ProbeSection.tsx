import { ProbeBay } from '@/components/probes/ProbeBay';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { ProbeBayView, ProbeLaunchView } from '@/lib/probeView';

export interface ProbeSectionProps {
  /** Buy unmanned probes (Spaceport screens only). */
  bay?: ProbeBayView;
  /** Launch an owned probe from the current system. */
  launch?: ProbeLaunchView;
}

/** The probe controls a screen opts into; renders nothing when neither view is given. */
export function ProbeSection({ bay, launch }: ProbeSectionProps) {
  return (
    <>
      {bay ? <ProbeBay {...bay} /> : null}
      {launch ? <ProbeLaunchPanel {...launch} /> : null}
    </>
  );
}

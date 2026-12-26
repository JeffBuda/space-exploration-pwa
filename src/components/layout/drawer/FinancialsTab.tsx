import { FactList, type Fact } from '@/components/elements/FactList';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { FinancialsLine, FinancialsView } from '@/lib/financialsView';
import { FinancialsColonies } from './FinancialsColonies';
import { SECTION_CAPTION } from './sectionCaption';

const credits = (value: number): string => `${formatWholeNumber(value)} CR`;

const toFacts = (lines: readonly FinancialsLine[]): Fact[] =>
  lines.map((line) => ({ label: line.label, value: credits(line.credits) }));

function StatementSection({ title, facts }: { title: string; facts: Fact[] }) {
  return (
    <section aria-label={title} className="space-y-1.5">
      <h3 data-ux-critical className={SECTION_CAPTION}>
        {title}
      </h3>
      <FactList facts={facts} />
    </section>
  );
}

function outlookFacts(view: FinancialsView): Fact[] {
  return [
    { label: "Next hour's bills", value: credits(view.nextHourBillsCredits) },
    {
      label: 'Runway',
      value: `${formatWholeNumber(view.runwayHours)}h`,
      tone: view.runwayHours < 2 ? 'caution' : 'default',
    },
  ];
}

/**
 * Financials: a simple balance sheet (what the ship owns against what it owes, and the net
 * worth that results) plus the hourly bills it has to cover. Read-only; the numbers come
 * from the engine on demand.
 */
export function FinancialsTab({ view }: { view?: FinancialsView }) {
  if (!view) return <p className="p-3 text-sm text-muted-foreground">No financial data yet</p>;
  return (
    <div className="space-y-4 p-2 lg:max-w-md" data-testid="financials-tab">
      <StatementSection
        title="Assets"
        facts={[
          ...toFacts(view.assets),
          { label: 'Total assets', value: credits(view.totalAssetsCredits), emphasis: true },
        ]}
      />
      <StatementSection
        title="Liabilities"
        facts={[
          ...toFacts(view.liabilities),
          {
            label: 'Total liabilities',
            value: credits(view.totalLiabilitiesCredits),
            emphasis: true,
          },
        ]}
      />
      <FactList
        ariaLabel="Net worth"
        facts={[
          {
            label: 'Net worth',
            value: credits(view.netWorthCredits),
            tone: view.netWorthCredits < 0 ? 'danger' : 'success',
            emphasis: true,
          },
        ]}
        className="text-base"
      />
      <StatementSection title="Hourly outlook" facts={outlookFacts(view)} />
      <FinancialsColonies colonies={view.colonies} />
    </div>
  );
}

import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';
import { ADV_FULL_LIST, ADV_MULTILINE_ERROR } from '@/stories/adversarialContent';

interface ListRow {
  id: string;
  title: string;
  detail: string;
  tag: 'active' | 'inactive' | 'alert';
}

const SAMPLE_ROWS: ListRow[] = [
  { id: 'row-1', title: 'Item 01', detail: 'Summary text for item 01', tag: 'active' },
  { id: 'row-2', title: 'Item 02', detail: 'Summary text for item 02', tag: 'inactive' },
  { id: 'row-3', title: 'Item 03', detail: 'Summary text for item 03', tag: 'alert' },
  { id: 'row-4', title: 'Item 04', detail: 'Summary text for item 04', tag: 'active' },
];

const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const TAG_TONE: Record<ListRow['tag'], StatusTone> = {
  active: 'success',
  inactive: 'neutral',
  alert: 'caution',
};

function FilterableListWithStepper({ rows = SAMPLE_ROWS }: { rows?: readonly ListRow[] }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>('row-1');
  const [stepperValue, setStepperValue] = useState(5);

  const visibleRows = useMemo(() => {
    return rows.filter((row) => {
      const matchesFilter = filter === 'all' || row.tag === filter;
      const matchesSearch =
        search.trim() === '' || row.title.toLowerCase().includes(search.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [filter, search, rows]);

  const handleSubmit = () => {
    setStepperValue((v) => v);
  };

  const handleReset = () => {
    setStepperValue(5);
    setSearch('');
    setFilter('all');
    setSelectedId(null);
  };

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <h2 className="text-sm font-semibold text-foreground">Filterable List</h2>

      {/* Search + filter pills */}
      <InputControls.SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search items..."
        clearable
      />
      <InputControls.PillGroup value={filter} onChange={setFilter} options={FILTER_OPTIONS} />

      {/* Scrollable list of rows */}
      <div className="flex-1 space-y-2 overflow-y-auto overscroll-contain">
        {visibleRows.length === 0 && (
          <p className="py-6 text-center text-xs text-muted-foreground">No matching items</p>
        )}
        {visibleRows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setSelectedId(row.id)}
            className={cn(
              'flex min-h-[44px] w-full items-center justify-between rounded-lg border p-3 text-left transition-colors',
              selectedId === row.id ? 'border-primary bg-primary/10' : 'border-border bg-card'
            )}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{row.title}</p>
              <p className="truncate text-[10px] text-muted-foreground">{row.detail}</p>
            </div>
            <StatusBadge tone={TAG_TONE[row.tag]} compact>
              {row.tag}
            </StatusBadge>
          </button>
        ))}
      </div>

      {/* Revealed stepper + actions when a row is selected */}
      {selectedId ? (
        <div className="space-y-3 rounded-lg border bg-card p-3">
          <InputControls.Stepper
            value={stepperValue}
            min={0}
            max={20}
            onChange={setStepperValue}
            label="Quantity"
            maxButtonLabel="Max"
          />
          <div className="flex gap-2">
            <ActionButton variant="default" className="flex-1" onClick={handleSubmit}>
              Submit
            </ActionButton>
            <ActionButton variant="outline" className="flex-1" onClick={handleReset}>
              Reset
            </ActionButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const meta: Meta<typeof FilterableListWithStepper> = {
  title: '00-Elemental-Compositions/FilterableListWithStepper',
  component: FilterableListWithStepper,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**FilterableListWithStepper**: Composes InputControls (SearchField + PillGroup), StatusBadge (row tags), and a scrollable list. Selecting a row reveals an InputControls.Stepper with -/+/Max plus ActionButton Submit/Reset. Strictly neutral sample copy (Item 01, Option A, Active/Inactive/Alert). Local useState only.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof FilterableListWithStepper>;

export const _01_Interactive: Story = {
  name: '01_Interactive',
  render: () => <FilterableListWithStepper />,
};

export const _02_SelectedRow: Story = {
  name: '02_SelectedRow',
  render: () => <FilterableListWithStepper />,
  parameters: {
    docs: {
      description: {
        story:
          'A row is pre-selected (Item 01), so the stepper and Submit/Reset actions are visible. Selecting other rows swaps the revealed editor.',
      },
    },
  },
};

const ADVERSARIAL_ROWS: ListRow[] = ADV_FULL_LIST.map((label, i) => ({
  id: `adv-${i}`,
  title: label,
  detail: ADV_MULTILINE_ERROR,
  tag: i % 3 === 0 ? 'alert' : i % 3 === 1 ? 'active' : 'inactive',
}));

export const _03_AdversarialContent: Story = {
  name: '03_AdversarialContent',
  render: () => <FilterableListWithStepper rows={ADVERSARIAL_ROWS} />,
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): a fully populated list of twelve long row titles with multiline detail copy, long pill-free filter chrome, and the revealed stepper. Rows keep the 44px floor, details truncate inside their row, and the list scrolls internally instead of pushing the stepper off-screen. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};

/* eslint-disable react/no-unstable-nested-components */
import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { DrawerInTab } from '@/components/elements/DrawerInTab';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

interface TabRow {
  id: string;
  title: string;
  tag: 'active' | 'inactive' | 'alert';
}

const TAB_ROWS: Record<string, TabRow[]> = {
  'tab-a': [
    { id: 'row-1', title: 'Item 01', tag: 'active' },
    { id: 'row-2', title: 'Item 02', tag: 'inactive' },
    { id: 'row-3', title: 'Item 03', tag: 'alert' },
  ],
  'tab-b': [
    { id: 'row-4', title: 'Item 04', tag: 'active' },
    { id: 'row-5', title: 'Item 05', tag: 'inactive' },
  ],
  'tab-c': [
    { id: 'row-6', title: 'Item 06', tag: 'active' },
    { id: 'row-7', title: 'Item 07', tag: 'inactive' },
  ],
};

const TAB_DEFS: { value: string; label: string }[] = [
  { value: 'tab-a', label: 'Tab A' },
  { value: 'tab-b', label: 'Tab B' },
  { value: 'tab-c', label: 'Tab C' },
];

function TabRowRender({
  row,
  selectedRow,
  onSelectRow,
}: {
  row: TabRow;
  selectedRow: string | null;
  onSelectRow: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelectRow(row.id)}
      className={cn(
        'flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-lg border p-3 text-left transition-colors',
        selectedRow === row.id ? 'border-primary bg-primary/10' : 'border-border bg-card'
      )}
      aria-label={`Select ${row.title}`}
    >
      <div className="min-w-0">
        <StatusBadge tone={row.tag} compact>
          {row.tag}
        </StatusBadge>
        <p className="text-sm font-medium text-foreground">{row.title}</p>
      </div>
      {selectedRow !== row.id && (
        <ActionButton variant="outline" size="sm" onClick={() => onSelectRow(row.id)}>
          View
        </ActionButton>
      )}
    </button>
  );
}

function DetailFor({ selectedRow }: { selectedRow: string | null }) {
  const row = selectedRow
    ? Object.values(TAB_ROWS)
        .flat()
        .find((r) => r.id === selectedRow)
    : undefined;
  if (!row) return null;
  return (
    <div className="space-y-3 p-3">
      <div className="space-y-2 rounded-lg border bg-card p-3">
        <p className="text-[10px] text-secondary-foreground/60">Detail for {row.title}</p>
        <div className="flex items-center justify-between py-1">
          <span>Property A</span>
          <span className="font-mono text-sm text-secondary-foreground">Value A</span>
        </div>
      </div>
      <div className="space-y-2 rounded-lg border bg-card p-3">
        <p className="text-[10px] text-secondary-foreground/60">Detail for {row.title}</p>
        <div className="flex items-center justify-between py-1">
          <span>Property B</span>
          <span className="font-mono text-sm text-secondary-foreground">Value B</span>
        </div>
      </div>
    </div>
  );
}

function RowsForTab({
  tab,
  rows,
  selectedRow,
  onSelectRow,
}: {
  tab: { value: string };
  rows: TabRow[];
  selectedRow: string | null;
  onSelectRow: (id: string) => void;
}) {
  const prefix = tab.value === 'tab-a' ? 'row-1' : tab.value === 'tab-b' ? 'row-4' : 'row-6';
  const visible = rows.filter((r) => r.id.startsWith(prefix));
  return (
    <div className="space-y-2 overflow-y-auto">
      {visible.map((row) => (
        <TabRowRender key={row.id} row={row} selectedRow={selectedRow} onSelectRow={onSelectRow} />
      ))}
    </div>
  );
}

function TabbedWorkspaceWithNestedDrawer() {
  const [activeTab, setActiveTab] = useState('tab-a');
  const [selectedRow, setSelectedRow] = useState<string | null>(null);

  const rows = useMemo(() => TAB_ROWS[activeTab] ?? [], [activeTab]);

  return (
    <DrawerInTab
      tabs={TAB_DEFS}
      defaultTab="tab-a"
      onTabChange={setActiveTab}
      tabContent={(tab) => (
        <RowsForTab tab={tab} rows={rows} selectedRow={selectedRow} onSelectRow={setSelectedRow} />
      )}
      drawerContent={() => <DetailFor selectedRow={selectedRow} />}
      drawerTitle="Detail Sheet"
    />
  );
}

const meta: Meta<typeof TabbedWorkspaceWithNestedDrawer> = {
  title: '00-Elemental-Compositions/TabbedWorkspaceWithNestedDrawer',
  component: TabbedWorkspaceWithNestedDrawer,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**TabbedWorkspaceWithNestedDrawer**: Composes Elemental Tabs (Tab A/B/C) where each tab panel contains a list of rows (StatusBadge + ActionButton) and a trigger that opens the Elemental DrawerInTab (Vaul drawer inside tab) to inspect or edit item details before closing back into the active tab. Neutral Tab A / Tab B / Tab C labels and Item 01 / Item 02 labels per Section 1. Local useState only.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof TabbedWorkspaceWithNestedDrawer>;

export const _01_WorkspaceWithNestedDrawer: Story = {
  name: '01_WorkspaceWithNestedDrawer',
  render: () => <TabbedWorkspaceWithNestedDrawer />,
  parameters: {
    docs: {
      description: {
        story:
          'Three tabs (Tab A, Tab B, Tab C) each with 2-3 rows (Item 01-07). Each row shows StatusBadge (+ Active/Inactive/Alert color). Selecting a row reveals a Vaul drawer inside the tab with property detail fields. Switching tabs closes the drawer.',
      },
    },
  },
};

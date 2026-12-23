import { useId, useState } from 'react';
import {
  API_DOCS_URL,
  COMMAND_REFERENCE,
  DOCS_BASE_URL,
  GLOBAL_REFERENCE,
  HELPER_REFERENCE,
  LANGUAGE_DOCS_URL,
  LIMIT_REFERENCE,
  QUERY_REFERENCE,
} from '../reference/referenceData';
import type { IdeElement } from './element';

type ReferenceTabId = 'commands' | 'queries' | 'globals' | 'language';

interface ReferenceTab {
  readonly id: ReferenceTabId;
  readonly label: string;
}

const TABS: readonly ReferenceTab[] = Object.freeze([
  { id: 'commands', label: 'Commands' },
  { id: 'queries', label: 'Queries & Helpers' },
  { id: 'globals', label: 'Globals' },
  { id: 'language', label: 'Language' },
]);

function CommandsView(): IdeElement {
  return (
    <ul className="flex flex-col gap-1 text-xs" aria-label="Commands reference">
      {COMMAND_REFERENCE.map((cmd): IdeElement => (
        <li key={cmd.name} className="flex items-center justify-between gap-2 rounded px-2 py-1">
          <code className="font-mono">{cmd.signature}</code>
          {cmd.deferred ? (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
              Deferred
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function QueriesView(): IdeElement {
  return (
    <div className="flex flex-col gap-3 text-xs">
      <section aria-label="Native queries">
        <h3 className="mb-1 font-semibold">Native Queries</h3>
        <ul className="flex flex-col gap-1">
          {QUERY_REFERENCE.map((query): IdeElement => (
            <li key={query.name} className="flex items-center justify-between gap-2 px-2 py-0.5">
              <code className="font-mono">{query.signature}</code>
              <span className="text-muted-foreground">{`Cost ${query.cost}`}</span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Helper library">
        <h3 className="mb-1 font-semibold">Helper Library (from pybot.v1 import ...)</h3>
        <ul className="flex flex-col gap-1">
          {HELPER_REFERENCE.map((helper): IdeElement => (
            <li key={helper.name} className="flex flex-col px-2 py-0.5">
              <code className="font-mono">{helper.signature}</code>
              <span className="text-muted-foreground">{helper.summary}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function GlobalsView(): IdeElement {
  return (
    <div className="flex flex-col gap-2 text-xs">
      <p className="text-muted-foreground">
        Explicitly import host state records and enums via{' '}
        <code className="font-mono">from pybot.v1 import Element, Phase, ship, memory</code>.
      </p>
      <ul className="flex flex-col gap-1" aria-label="Globals reference">
        {GLOBAL_REFERENCE.map((item): IdeElement => (
          <li key={item.name} className="flex flex-col px-2 py-0.5">
            <code className="font-mono font-semibold">{item.name}</code>
            <span className="text-muted-foreground">{item.summary}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LanguageView(): IdeElement {
  return (
    <div className="flex flex-col gap-3 text-xs">
      <p className="text-muted-foreground">
        PyBot runs a deterministic, synchronous subset of Python v1 with enforced limits.
      </p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 px-1">
        {LIMIT_REFERENCE.map((entry): IdeElement => (
          <div key={entry.label} className="contents">
            <dt className="text-muted-foreground">{entry.label}</dt>
            <dd className="text-right font-mono">{entry.value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-3 pt-1">
        <a href={LANGUAGE_DOCS_URL} target="_blank" rel="noreferrer" className="underline">
          Language Guide
        </a>
        <a href={API_DOCS_URL} target="_blank" rel="noreferrer" className="underline">
          API Reference
        </a>
        <a href={DOCS_BASE_URL} target="_blank" rel="noreferrer" className="underline">
          All PyBot Docs
        </a>
      </div>
    </div>
  );
}

function renderActiveTab(activeTab: ReferenceTabId): IdeElement {
  switch (activeTab) {
    case 'commands':
      return <CommandsView />;
    case 'queries':
      return <QueriesView />;
    case 'globals':
      return <GlobalsView />;
    case 'language':
      return <LanguageView />;
  }
}

interface TabButtonProps {
  readonly idPrefix: string;
  readonly panelId: string;
  readonly tab: { readonly id: ReferenceTabId; readonly label: string };
  readonly selected: boolean;
  readonly onSelect: (id: ReferenceTabId) => void;
}

function ReferenceTabButton({
  idPrefix,
  panelId,
  tab,
  selected,
  onSelect,
}: TabButtonProps): IdeElement {
  return (
    <button
      type="button"
      role="tab"
      id={`${idPrefix}-${tab.id}`}
      aria-selected={selected}
      aria-controls={panelId}
      className={
        selected
          ? 'min-h-[44px] rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground'
          : 'min-h-[44px] rounded bg-muted px-3 py-1.5 text-xs font-medium text-foreground'
      }
      onClick={() => {
        onSelect(tab.id);
      }}
    >
      {tab.label}
    </button>
  );
}

export function ReferencePanel(): IdeElement {
  const [activeTab, setActiveTab] = useState<ReferenceTabId>('commands');
  const idPrefix = useId();
  const panelId = `${idPrefix}-panel`;
  return (
    <section className="flex flex-col gap-2 overflow-auto px-3 py-2 text-sm" aria-label="Reference">
      <div role="tablist" aria-label="Reference sections" className="flex flex-wrap gap-1">
        {TABS.map((tab): IdeElement => (
          <ReferenceTabButton
            key={tab.id}
            idPrefix={idPrefix}
            panelId={panelId}
            tab={tab}
            selected={tab.id === activeTab}
            onSelect={setActiveTab}
          />
        ))}
      </div>
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-${activeTab}`}
        className="overflow-auto"
      >
        {renderActiveTab(activeTab)}
      </div>
    </section>
  );
}

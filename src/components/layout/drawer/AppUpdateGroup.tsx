import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { FactList, type Fact } from '@/components/elements/FactList';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { useForceUpdate, type ForceUpdateState } from '@/hooks/useForceUpdate';
import { usePwaUpdate } from '@/hooks/usePwaUpdate';
import type { ForceUpdateOutcome } from '@/lib/forceUpdate';
import { formatStamp } from '@/lib/formatStamp';
import { pageStorage, readInstallRecord } from '@/lib/installRecord';
import { describeRunningInstall, type InstallChannel, type InstallInfo } from '@/lib/installInfo';
import type { PwaUpdateStore, UpdateCheckState } from '@/lib/pwaUpdateStore';
import { cn } from '@/lib/utils';
import { SettingsGroup } from './SettingsGroup';

const ROW_BUTTON = 'w-full lg:w-auto';

const CHECK_MESSAGE: Record<UpdateCheckState, string> = {
  idle: '',
  checking: 'Looking for a new version…',
  current: 'You have the newest version.',
  offline: 'You are offline. Connect and try again.',
  failed: 'Could not reach the server. Try again in a moment.',
};

const FORCE_MESSAGE: Record<ForceUpdateState, string> = {
  idle: '',
  working: 'Refreshing the app files…',
  offline: 'You are offline, so nothing was changed.',
  failed: 'Could not refresh the app files. Your save is untouched. Try again.',
};

const FIXED_RELEASE_MESSAGE =
  'This release is a fixed build. Newer releases are separate versions with their own saves.';

const NO_WORKER_MESSAGE =
  'Updates are not available here: this page is not running a service worker.';

function checkMessage(canCheck: boolean, state: UpdateCheckState, channel: InstallChannel): string {
  if (!canCheck) return NO_WORKER_MESSAGE;
  return state === 'current' && channel === 'release'
    ? FIXED_RELEASE_MESSAGE
    : CHECK_MESSAGE[state];
}

interface InstallFactsProps {
  readonly version?: string;
  readonly install: InstallInfo;
  readonly installedAt: number | null;
  readonly checkedAt: number | null;
}

function stampOr(epochMs: number | null, fallback: string): string {
  return epochMs === null ? fallback : formatStamp(epochMs);
}

function InstallFacts({ version, install, installedAt, checkedAt }: InstallFactsProps) {
  const facts: Fact[] = [
    ...(version ? [{ label: 'Version', value: version }] : []),
    { label: 'Channel', value: install.channelLabel },
    { label: 'Installed / updated', value: stampOr(installedAt, 'Not recorded') },
    { label: 'Last update check', value: stampOr(checkedAt, 'Not yet') },
  ];
  return (
    <>
      <FactList facts={facts} ariaLabel="This install" />
      <div>
        <p className="text-label text-muted-foreground">Address</p>
        <p data-testid="install-address" className="font-mono text-label break-all">
          {install.address}
        </p>
      </div>
      {install.openedAt ? (
        <p data-ux-critical className="text-label text-warning">
          This page was opened at {install.openedAt}, but the code running is the{' '}
          {install.channelLabel} build. An old service worker is probably answering for that
          address. Check for updates, then reload.
        </p>
      ) : null}
    </>
  );
}

interface UpdateControlsProps {
  readonly channel: InstallChannel;
  readonly updateReady: boolean;
  readonly canCheck: boolean;
  readonly checkState: UpdateCheckState;
  readonly onCheck: () => void;
  readonly onReload: () => void;
}

function UpdateControls({
  channel,
  updateReady,
  canCheck,
  checkState,
  onCheck,
  onReload,
}: UpdateControlsProps) {
  if (updateReady) {
    return (
      <>
        <StatusBadge tone="success" compact className="self-start">
          Update ready
        </StatusBadge>
        <p className="text-label text-muted-foreground">
          A new version is installed. Reloading keeps your saved run.
        </p>
        <ActionButton variant="default" className={ROW_BUTTON} onClick={onReload}>
          Reload to update
        </ActionButton>
      </>
    );
  }
  const message = checkMessage(canCheck, checkState, channel);
  return (
    <>
      <ActionButton
        variant="outline"
        className={ROW_BUTTON}
        disabled={!canCheck || checkState === 'checking'}
        onClick={onCheck}
      >
        {checkState === 'checking' ? 'Checking…' : 'Check for updates'}
      </ActionButton>
      <p
        role="status"
        aria-label="Update check"
        className={cn('text-label text-muted-foreground', !message && 'sr-only')}
      >
        {message}
      </p>
    </>
  );
}

interface ForceUpdateControlProps {
  readonly canForce: boolean;
  readonly state: ForceUpdateState;
  readonly onForce: () => void;
}

/** The hard reset for a copy that will not update, behind a confirmation. */
function ForceUpdateControl({ canForce, state, onForce }: ForceUpdateControlProps) {
  const message = FORCE_MESSAGE[state];
  return (
    <>
      <ConfirmAction
        label="Force UI Update (Preserve Save)"
        variant="outline"
        className={ROW_BUTTON}
        disabled={!canForce || state === 'working'}
        title="Force a fresh install?"
        description="Removes this app's stored copy of its own files and loads them again from the server. Your saved run is not touched. It needs a connection and does nothing while you are offline."
        confirmLabel="Force update"
        onConfirm={onForce}
      />
      <p
        role="status"
        aria-label="Forced update"
        className={cn('text-label text-muted-foreground', !message && 'sr-only')}
      >
        {message}
      </p>
    </>
  );
}

export interface AppUpdateGroupViewProps extends Omit<UpdateControlsProps, 'channel'> {
  readonly version?: string;
  readonly install: InstallInfo;
  /** Epoch ms this device first ran this version; null when it was not recorded. */
  readonly installedAt: number | null;
  /** Epoch ms of the last look at the server that got an answer; null before the first. */
  readonly checkedAt: number | null;
  readonly forceState: ForceUpdateState;
  readonly onForceUpdate: () => void;
}

/** Which build this is (version, channel, full address) and a button to look for a newer one. */
export function AppUpdateGroupView({
  version,
  install,
  installedAt,
  checkedAt,
  forceState,
  onForceUpdate,
  ...controls
}: AppUpdateGroupViewProps) {
  return (
    <SettingsGroup label="Version & updates">
      <InstallFacts
        version={version}
        install={install}
        installedAt={installedAt}
        checkedAt={checkedAt}
      />
      <UpdateControls {...controls} channel={install.channel} />
      <ForceUpdateControl canForce={controls.canCheck} state={forceState} onForce={onForceUpdate} />
    </SettingsGroup>
  );
}

export interface AppUpdateGroupProps {
  readonly version?: string;
  readonly store?: PwaUpdateStore;
  /** Replaces the browser reset (tests, stories). */
  readonly reset?: () => Promise<ForceUpdateOutcome>;
}

/** The Game tab's version and update group, wired to the service worker's update store. */
export function AppUpdateGroup({ version, store, reset }: AppUpdateGroupProps) {
  const update = usePwaUpdate(store);
  const force = useForceUpdate(reset);
  const [install] = useState(() => describeRunningInstall(import.meta.env.BASE_URL));
  const [record] = useState(() => readInstallRecord(pageStorage()));
  return (
    <AppUpdateGroupView
      version={version}
      install={install}
      installedAt={record?.since ?? null}
      checkedAt={update.lastCheckedAt}
      updateReady={update.updateReady}
      canCheck={update.canCheck}
      checkState={update.checkState}
      onCheck={update.checkForUpdate}
      onReload={update.applyUpdate}
      forceState={force.state}
      onForceUpdate={force.start}
    />
  );
}

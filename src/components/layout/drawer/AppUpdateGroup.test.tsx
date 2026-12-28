import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { InstallInfo } from '@/lib/installInfo';
import { INSTALL_RECORD_KEY } from '@/lib/installRecord';
import { createPwaUpdateStore } from '@/lib/pwaUpdateStore';
import { formatStamp } from './formatStamp';
import { AppUpdateGroup, AppUpdateGroupView, type AppUpdateGroupViewProps } from './AppUpdateGroup';

const DEV: InstallInfo = {
  channel: 'dev',
  channelLabel: 'Development (main)',
  address: 'https://example.github.io/space-exploration-pwa/dev/',
  openedAt: null,
};

function renderView(overrides: Partial<AppUpdateGroupViewProps> = {}) {
  const props: AppUpdateGroupViewProps = {
    version: '1.0.23',
    install: DEV,
    installedAt: 1_700_000_000_000,
    checkedAt: 1_700_003_600_000,
    updateReady: false,
    canCheck: true,
    checkState: 'idle',
    onCheck: vi.fn(),
    onReload: vi.fn(),
    forceState: 'idle',
    onForceUpdate: vi.fn(),
    ...overrides,
  };
  render(<AppUpdateGroupView {...props} />);
  return props;
}

describe('AppUpdateGroupView', () => {
  it('shows the version, the channel and the full address of this install', () => {
    renderView();
    expect(screen.getByRole('region', { name: 'Version & updates' })).toBeInTheDocument();
    expect(screen.getByLabelText('This install')).toHaveTextContent('Version1.0.23');
    expect(screen.getByLabelText('This install')).toHaveTextContent('ChannelDevelopment (main)');
    expect(screen.getByTestId('install-address')).toHaveTextContent(DEV.address);
  });

  it('leaves out the version row when no version is given', () => {
    renderView({ version: undefined });
    expect(screen.queryByText('Version')).not.toBeInTheDocument();
    expect(screen.getByText('Channel')).toBeInTheDocument();
  });

  it('checks for updates when the button is pressed', async () => {
    const { onCheck } = renderView();
    await userEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status', { name: 'Update check' })).toBeEmptyDOMElement();
  });

  it('disables the button while a check runs', () => {
    renderView({ checkState: 'checking' });
    expect(screen.getByRole('button', { name: 'Checking…' })).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Update check' })).toHaveTextContent(
      'Looking for a new version…'
    );
  });

  it.each([
    ['current', 'You have the newest version.'],
    ['offline', 'You are offline. Connect and try again.'],
    ['failed', 'Could not reach the server. Try again in a moment.'],
  ] as const)('tells the player what a %s check found', (checkState, message) => {
    renderView({ checkState });
    expect(screen.getByRole('status', { name: 'Update check' })).toHaveTextContent(message);
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeEnabled();
  });

  it('says a release build is fixed rather than claiming it is the newest', () => {
    renderView({
      checkState: 'current',
      install: { ...DEV, channel: 'release', channelLabel: 'Release 1.0.1' },
    });
    expect(screen.getByRole('status', { name: 'Update check' })).toHaveTextContent(
      'This release is a fixed build.'
    );
  });

  it('explains why the button is off when there is no service worker', () => {
    renderView({ canCheck: false });
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Update check' })).toHaveTextContent(
      'not running a service worker'
    );
  });

  it('offers the reload once an update is ready', async () => {
    const { onReload } = renderView({ updateReady: true });
    expect(screen.getByText('Update ready')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check for updates' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reload to update' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('says it is updating once Reload to update was tapped', () => {
    renderView({ updateReady: true, applying: true });
    expect(screen.getByRole('button', { name: 'Updating…' })).toBeDisabled();
  });

  it('warns when the page was opened at another bundle address', () => {
    renderView({
      install: {
        ...DEV,
        channel: 'evergreen',
        channelLabel: 'Evergreen (newest release)',
        openedAt: 'https://example.github.io/space-exploration-pwa/dev/',
      },
    });
    expect(screen.getByText(/This page was opened at/)).toHaveTextContent(
      'the code running is the Evergreen (newest release) build'
    );
  });

  it('does not warn when the address matches', () => {
    renderView();
    expect(screen.queryByText(/This page was opened at/)).not.toBeInTheDocument();
  });
});

describe('AppUpdateGroupView times', () => {
  it('shows when this version was installed or updated and when the server was last asked', () => {
    renderView();
    const facts = screen.getByLabelText('This install');
    expect(facts).toHaveTextContent(`Installed / updated${formatStamp(1_700_000_000_000)}`);
    expect(facts).toHaveTextContent(`Last update check${formatStamp(1_700_003_600_000)}`);
  });

  it('says so when a time is not known', () => {
    renderView({ installedAt: null, checkedAt: null });
    const facts = screen.getByLabelText('This install');
    expect(facts).toHaveTextContent('Installed / updatedNot recorded');
    expect(facts).toHaveTextContent('Last update checkNot yet');
  });
});

describe('AppUpdateGroupView force update', () => {
  it('asks before it resets, then runs the reset once confirmed', async () => {
    const { onForceUpdate } = renderView();
    await userEvent.click(screen.getByRole('button', { name: 'Force UI Update (Preserve Save)' }));
    expect(onForceUpdate).not.toHaveBeenCalled();
    expect(screen.getByText(/Your saved run is not touched/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Force update' }));
    expect(onForceUpdate).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the player cancels', async () => {
    const { onForceUpdate } = renderView();
    await userEvent.click(screen.getByRole('button', { name: 'Force UI Update (Preserve Save)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onForceUpdate).not.toHaveBeenCalled();
  });

  it('stays available while an update is ready, as the way out of a stuck copy', () => {
    renderView({ updateReady: true });
    expect(screen.getByRole('button', { name: 'Force UI Update (Preserve Save)' })).toBeEnabled();
  });

  it('is off without a service worker and while a reset runs', () => {
    renderView({ canCheck: false });
    expect(screen.getByRole('button', { name: 'Force UI Update (Preserve Save)' })).toBeDisabled();
  });

  it.each([
    ['working', 'Refreshing the app files…'],
    ['offline', 'You are offline, so nothing was changed.'],
    ['failed', 'Your save is untouched. Try again.'],
  ] as const)('says what a %s reset did', (forceState, message) => {
    renderView({ forceState });
    expect(screen.getByRole('status', { name: 'Forced update' })).toHaveTextContent(message);
  });

  it('disables the button while the reset runs', () => {
    renderView({ forceState: 'working' });
    expect(screen.getByRole('button', { name: 'Force UI Update (Preserve Save)' })).toBeDisabled();
  });
});

describe('AppUpdateGroup', () => {
  it('describes the page it runs on and cannot check before the service worker registers', () => {
    render(<AppUpdateGroup version="1.0.1" store={createPwaUpdateStore()} />);
    expect(screen.getByLabelText('This install')).toHaveTextContent('Local build');
    expect(screen.getByTestId('install-address')).toHaveTextContent(window.location.origin);
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeDisabled();
  });

  it('runs a check through the store and then offers the update it found', async () => {
    const store = createPwaUpdateStore();
    const apply = vi.fn();
    store.attachChecker(() => {
      store.markUpdateReady(apply);
      return Promise.resolve('update-ready');
    });
    render(<AppUpdateGroup store={store} />);
    await userEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reload to update' }));
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('shows the outcome of a check that found nothing', async () => {
    const store = createPwaUpdateStore();
    store.attachChecker(() => Promise.resolve('current'));
    render(<AppUpdateGroup store={store} />);
    await userEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByText('You have the newest version.')).toBeInTheDocument();
    await act(async () => {
      store.markUpdateReady(vi.fn());
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Reload to update' })).toBeInTheDocument();
  });

  it('runs the reset after the confirmation and reports it when offline', async () => {
    const store = createPwaUpdateStore();
    store.attachChecker(() => Promise.resolve('current'));
    const reset = vi.fn().mockResolvedValue('offline');
    render(<AppUpdateGroup store={store} reset={reset} />);
    await userEvent.click(screen.getByRole('button', { name: 'Force UI Update (Preserve Save)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Force update' }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('You are offline, so nothing was changed.')).toBeInTheDocument();
  });

  it('reads the recorded install time and the last check time of the running app', () => {
    window.localStorage.setItem(
      INSTALL_RECORD_KEY,
      JSON.stringify({ version: '1.0.1', since: 1_700_000_000_000 })
    );
    const store = createPwaUpdateStore();
    store.recordCheck(1_700_003_600_000);
    render(<AppUpdateGroup version="1.0.1" store={store} />);
    const facts = screen.getByLabelText('This install');
    expect(facts).toHaveTextContent(formatStamp(1_700_000_000_000));
    expect(facts).toHaveTextContent(formatStamp(1_700_003_600_000));
    window.localStorage.removeItem(INSTALL_RECORD_KEY);
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MinigameDebugGame } from '@/lib/minigameDebug.types';
import { MinigameExportButton } from './MinigameExportButton';

const shareOrDownload = vi.hoisted(() => vi.fn<(file: File) => void>());
vi.mock('@/lib/shareOrDownload', () => ({ shareOrDownload }));

const game = (value: number): MinigameDebugGame => ({
  kind: 'SIGNAL_JAMMER',
  title: 'Pirate Ambush',
  tuned: value !== 10,
  params: [
    {
      id: 'tolerancePercent',
      label: 'Tolerance',
      unit: '%',
      min: 1,
      max: 50,
      default: 10,
      value,
      effect: 'Wider locks sooner.',
    },
  ],
});

const FILE = new File(['{}'], 'minigame-pirate-ambush.json');

beforeEach(() => {
  shareOrDownload.mockClear();
});

describe('MinigameExportButton', () => {
  it('is named for the game and disabled until the file is built', async () => {
    let finish: (file: File) => void = () => undefined;
    const prepareExport = vi.fn(() => new Promise<File>((resolve) => (finish = resolve)));
    render(<MinigameExportButton game={game(10)} prepareExport={prepareExport} />);
    const button = screen.getByRole('button', { name: 'Export Minigame Pirate Ambush logs' });
    expect(button).toBeDisabled();
    finish(FILE);
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    expect(prepareExport).toHaveBeenCalledWith('SIGNAL_JAMMER');
  });

  it('hands the prebuilt file to the share function in the tap, with nothing awaited', async () => {
    render(<MinigameExportButton game={game(10)} prepareExport={() => Promise.resolve(FILE)} />);
    const button = screen.getByRole('button', { name: /Export Minigame/ });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await userEvent.click(button);
    expect(shareOrDownload).toHaveBeenCalledExactlyOnceWith(FILE);
  });

  it('builds the file again when the tuning changes', async () => {
    const prepareExport = vi.fn(() => Promise.resolve(FILE));
    const { rerender } = render(
      <MinigameExportButton game={game(10)} prepareExport={prepareExport} />
    );
    await waitFor(() => {
      expect(prepareExport).toHaveBeenCalledTimes(1);
    });
    rerender(<MinigameExportButton game={game(25)} prepareExport={prepareExport} />);
    await waitFor(() => {
      expect(prepareExport).toHaveBeenCalledTimes(2);
    });
  });

  it('stays disabled when the file cannot be built', async () => {
    const prepareExport = vi.fn(() => Promise.reject(new Error('no storage')));
    render(<MinigameExportButton game={game(10)} prepareExport={prepareExport} />);
    await waitFor(() => {
      expect(prepareExport).toHaveBeenCalled();
    });
    expect(screen.getByRole('button', { name: /Export Minigame/ })).toBeDisabled();
  });
});

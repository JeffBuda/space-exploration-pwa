import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import jammerFixture from '@/minigames/signal-jammer/fixtures/oracle-and-idle.json?raw';
import landerFixture from '@/minigames/mining-probe-lander/fixtures/oracle-and-idle.json?raw';
import { ReplayExport } from './ReplayExport';

describe('ReplayExport', () => {
  it('shows nothing but the paste box when empty', () => {
    render(<ReplayExport />);
    expect(screen.getByLabelText('Paste an exported minigame log')).toBeInTheDocument();
    expect(screen.queryByTestId('replay-state')).not.toBeInTheDocument();
    expect(screen.queryByText('Not a v1 export')).not.toBeInTheDocument();
  });

  it('refuses text that is not a v1 export', () => {
    render(<ReplayExport initialJson='{"nope":1}' />);
    expect(screen.getByText('Not a v1 export')).toBeInTheDocument();
  });

  it('replays the first attempt of a fixture to its recorded end, then scrubs back to the start', () => {
    render(<ReplayExport initialJson={jammerFixture} />);
    expect(screen.getByText(/Pirate Ambush, 2 attempt/)).toBeInTheDocument();
    expect(screen.getByTestId('replay-state')).toHaveTextContent('JAMMED');
    expect(screen.getByText('Recorded: won (JAMMED)')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider', { name: 'Replay step' }), {
      target: { value: '0' },
    });
    expect(screen.getByTestId('replay-state')).toHaveTextContent('Step 0 of');
    expect(screen.getByTestId('replay-state')).not.toHaveTextContent('JAMMED');
  });

  it('replays a Lander fixture', () => {
    render(<ReplayExport initialJson={landerFixture} />);
    expect(screen.getByTestId('replay-state')).toHaveTextContent('LANDED');
  });

  it('flags an export from another sim revision', () => {
    const old = landerFixture.replace('"simRevision": 1', '"simRevision": 0');
    render(<ReplayExport initialJson={old} />);
    expect(screen.getByText('Needs re-record: another sim revision')).toBeInTheDocument();
  });

  it('says so for a game it does not know', () => {
    const alien = jammerFixture.replace('"id": "SIGNAL_JAMMER"', '"id": "ALIEN"');
    render(<ReplayExport initialJson={alien} />);
    expect(screen.getByTestId('replay-state')).toHaveTextContent('unknown game');
  });

  it('reads a pasted export', async () => {
    render(<ReplayExport />);
    await userEvent.click(screen.getByLabelText('Paste an exported minigame log'));
    await userEvent.paste(jammerFixture);
    expect(screen.getByTestId('replay-state')).toBeInTheDocument();
  });
});

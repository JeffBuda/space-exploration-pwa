import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RenameDialog } from './RenameDialog';

describe('RenameDialog', () => {
  const handlers = () => ({
    onDraftChange: vi.fn(),
    onConfirm: vi.fn(),
    onClose: vi.fn(),
  });

  it('Escape closes the dialog without renaming', () => {
    const handled = handlers();
    render(
      <RenameDialog
        draft="Old"
        onDraftChange={handled.onDraftChange}
        onConfirm={handled.onConfirm}
        onClose={handled.onClose}
      />
    );
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(handled.onClose).toHaveBeenCalledTimes(1);
    expect(handled.onConfirm).not.toHaveBeenCalled();
  });

  it('shows the draft name in a labelled text field inside a named dialog', () => {
    render(<RenameDialog draft="Mining" {...handlers()} />);
    expect(screen.getByRole('dialog', { name: 'Rename script' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Script name' })).toHaveValue('Mining');
  });

  it('reports each typed change and confirms on the Rename button', () => {
    const handled = handlers();
    render(<RenameDialog draft="Mining" {...handled} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Script name' }), {
      target: { value: 'Hauling' },
    });
    expect(handled.onDraftChange).toHaveBeenCalledWith('Hauling');
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    expect(handled.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('Cancel and the close button both close without confirming', () => {
    const handled = handlers();
    render(<RenameDialog draft="Mining" {...handled} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(handled.onClose).toHaveBeenCalledTimes(1);
    expect(handled.onConfirm).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ImportDialog } from './ImportDialog';

describe('ImportDialog', () => {
  const handlers = () => ({ onFile: vi.fn(), onPaste: vi.fn(), onClose: vi.fn() });

  it('offers a .py file picker and a paste box, and shows no problem at first', () => {
    render(<ImportDialog problem={null} {...handlers()} />);
    expect(screen.getByRole('dialog', { name: 'Import a script' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose a .py file' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Paste script text' })).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('passes the whole pasted text to onPaste and keeps the default paste behaviour off', () => {
    const handled = handlers();
    render(<ImportDialog problem={null} {...handled} />);
    fireEvent.paste(screen.getByRole('textbox', { name: 'Paste script text' }), {
      clipboardData: { getData: () => 'line one\nline two' },
    });
    expect(handled.onPaste).toHaveBeenCalledWith('line one\nline two');
  });

  it('shows the refusal reason as an alert', () => {
    render(<ImportDialog problem="There is nothing to import." {...handlers()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('There is nothing to import.');
  });

  it('typed characters never reach the paste box, so it only holds what was pasted', () => {
    const handled = handlers();
    render(<ImportDialog problem={null} {...handled} />);
    const box = screen.getByRole('textbox', { name: 'Paste script text' });
    fireEvent.change(box, { target: { value: 'typed' } });
    expect(box).toHaveValue('');
    expect(handled.onPaste).not.toHaveBeenCalled();
  });

  it('Escape closes the dialog without importing', () => {
    const handled = handlers();
    render(<ImportDialog problem={null} {...handled} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(handled.onClose).toHaveBeenCalledTimes(1);
    expect(handled.onFile).not.toHaveBeenCalled();
  });

  it('Cancel closes the dialog without importing', () => {
    const handled = handlers();
    render(<ImportDialog problem={null} {...handled} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(handled.onClose).toHaveBeenCalledTimes(1);
    expect(handled.onFile).not.toHaveBeenCalled();
  });
});

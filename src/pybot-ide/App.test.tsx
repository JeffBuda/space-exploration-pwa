import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PyBotIde } from './App';
import { DEFAULT_SEED, LANGUAGE_VERSION, type ScriptRecord } from './library/schema';
import type { OpenedLibrary, ScriptShell, ScriptStore } from './library/scriptStore';
import { STARTER_SOURCE } from './samples/starter';

const record = (id: string, name: string, source = STARTER_SOURCE, order = 1): ScriptRecord => ({
  id,
  name,
  source,
  order,
  languageVersion: LANGUAGE_VERSION,
  seed: DEFAULT_SEED,
  lastMemory: {},
});

function storeWith(overrides: Partial<ScriptStore> = {}): ScriptStore {
  return {
    create: vi.fn(() => Promise.resolve()),
    update: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

function libraryWith(overrides: Partial<OpenedLibrary> = {}): OpenedLibrary {
  return {
    store: storeWith(),
    scripts: [record('a', 'Mining'), record('b', 'Trade', 'x = 1\n', 2)],
    persistent: true,
    notices: [],
    ...overrides,
  };
}

function shellWith(overrides: Partial<ScriptShell> = {}): ScriptShell {
  return {
    readText: vi.fn(() => Promise.resolve('')),
    download: vi.fn(),
    newId: vi.fn(() => 'new-id'),
    copyText: vi.fn(() => Promise.resolve()),
    loadGameSave: vi.fn(() => Promise.resolve(null)),
    ...overrides,
  };
}

/** The library opens through `use`, so the first render suspends; it resolves inside the same act scope. */
async function renderIde(library: OpenedLibrary, shell: ScriptShell = shellWith()) {
  const opening = Promise.resolve(library);
  const result = await act(() =>
    Promise.resolve(render(<PyBotIde opening={opening} shell={shell} />))
  );
  return { ...result, library, shell };
}

function editorView(container: HTMLElement): EditorView | null {
  const content = container.querySelector<HTMLElement>('.cm-content');
  return content === null ? null : EditorView.findFromDOM(content);
}

function typeIntoEditor(container: HTMLElement, text: string): void {
  const view = editorView(container);
  if (view !== null) {
    act(() => {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    });
  }
}

const tabList = () => screen.getByRole('tablist', { name: 'Open scripts' });
const tab = (name: string) => within(tabList()).getByRole('tab', { name });
const header = () => screen.getByRole('banner');

describe('PyBotIDE library workspace', () => {
  it('shows the first script as a tab, marks it selected and shows its Check result in the header', async () => {
    await renderIde(libraryWith());
    expect(tab('Mining')).toHaveAttribute('aria-selected', 'true');
    expect(within(tabList()).queryByRole('tab', { name: 'Trade' })).not.toBeInTheDocument();
    expect(within(header()).getByText('Check passes')).toBeInTheDocument();
  });

  it('shows the open script text in CodeMirror', async () => {
    const { container } = await renderIde(libraryWith());
    expect(container.querySelector('.cm-content')?.textContent).toContain('def main():');
  });

  it('an edit marks the tab unsaved and counts its problems; Save writes the text and clears the mark', async () => {
    const { container, library } = await renderIde(libraryWith());
    typeIntoEditor(container, 'def main():\n    return 2\n');
    expect(within(tabList()).getByRole('img', { name: 'Unsaved changes' })).toBeInTheDocument();
    expect(library.store.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(library.store.update).toHaveBeenCalledWith('a', {
      source: 'def main():\n    return 2\n',
    });
    expect(
      within(tabList()).queryByRole('img', { name: 'Unsaved changes' })
    ).not.toBeInTheDocument();
    expect(within(header()).getByText('Check passes')).toBeInTheDocument();
    typeIntoEditor(container, 'def main(:\n');
    expect(within(header()).getByText(/to fix/)).toBeInTheDocument();
  });

  it('typing keeps the same CodeMirror view: the editor is not rebuilt after each keystroke', async () => {
    const { container } = await renderIde(libraryWith());
    const before = container.querySelector('.cm-content');
    typeIntoEditor(container, 'x = 1\n');
    typeIntoEditor(container, 'x = 2\n');
    expect(container.querySelector('.cm-content')).toBe(before);
  });

  it('a closed script comes back from the Open script list and shows its text', async () => {
    const { container } = await renderIde(libraryWith());
    fireEvent.change(screen.getByRole('combobox', { name: 'Open a closed script' }), {
      target: { value: 'b' },
    });
    expect(container.querySelector('.cm-content')?.textContent).toContain('x = 1');
    expect(tab('Trade')).toHaveAttribute('aria-selected', 'true');
  });

  it('New script adds a starter script, opens it and stores it', async () => {
    const { container, library } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'New script' }));
    expect(library.store.create).toHaveBeenCalledWith(
      record('new-id', 'Script 3', STARTER_SOURCE, 3)
    );
    expect(tab('Script 3')).toHaveAttribute('aria-selected', 'true');
    expect(container.querySelector('.cm-content')?.textContent).toContain('def main():');
  });

  it('Rename saves the cleaned name and closes the dialog', async () => {
    const { library } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename script' });
    const field = within(dialog).getByRole('textbox', { name: 'Script name' });
    expect(field).toHaveValue('Mining');
    fireEvent.change(field, { target: { value: '  Hauling   loop ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
    expect(library.store.update).toHaveBeenCalledWith('a', { name: 'Hauling loop' });
    expect(tab('Hauling loop')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Rename script' })).not.toBeInTheDocument();
  });

  it('Cancel in the rename dialog changes nothing', async () => {
    const { library } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(library.store.update).not.toHaveBeenCalled();
  });

  it('Import by paste adds the pasted text as a new script', async () => {
    const { library } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    const field = screen.getByRole('textbox', { name: 'Paste script text' });
    fireEvent.paste(field, { clipboardData: { getData: () => 'def main():\n    return 9\n' } });
    expect(library.store.create).toHaveBeenCalledWith(
      record('new-id', 'Pasted script', 'def main():\n    return 9\n', 3)
    );
    expect(screen.queryByRole('dialog', { name: 'Import a script' })).not.toBeInTheDocument();
  });

  it('a paste that is not a script stays in the import dialog with the reason', async () => {
    const { library } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    fireEvent.paste(screen.getByRole('textbox', { name: 'Paste script text' }), {
      clipboardData: { getData: () => '\u0000' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This file is not text, so it cannot be a script.'
    );
    expect(library.store.create).not.toHaveBeenCalled();
  });

  it('Import of a .py file adds it under its name', async () => {
    const text = 'def main():\n    return 4\n';
    const shell = shellWith({ readText: vi.fn(() => Promise.resolve(text)) });
    const { library } = await renderIde(libraryWith(), shell);
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    const input = document.body.querySelector<HTMLInputElement>('input[type="file"]');
    const file = new File([text], 'extra_loop.py', { type: 'text/x-python' });
    fireEvent.change(input ?? document.body, { target: { files: [file] } });
    await waitFor(() => {
      expect(library.store.create).toHaveBeenCalledWith(record('new-id', 'extra loop', text, 3));
    });
  });

  it('Export downloads the open script as a .py file named after it', async () => {
    const { shell } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(shell.download).toHaveBeenCalledWith('mining.py', STARTER_SOURCE);
  });

  it('says when the library is not kept between visits', async () => {
    await renderIde(libraryWith({ persistent: false }));
    expect(within(header()).getByText('Not saved')).toBeInTheDocument();
  });

  it('shows the notices from opening the library, and Dismiss clears them', async () => {
    await renderIde(
      libraryWith({ notices: ['A saved script could not be opened: not a saved script'] })
    );
    expect(screen.getByRole('status')).toHaveTextContent('A saved script could not be opened');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status', { name: '' })).not.toBeInTheDocument();
    expect(screen.queryByText(/could not be opened/)).not.toBeInTheDocument();
  });

  it('a failed save shows a notice that says to export a copy', async () => {
    const library = libraryWith({
      store: storeWith({ update: vi.fn(() => Promise.reject(new Error('quota'))) }),
    });
    const { container } = await renderIde(library);
    typeIntoEditor(container, 'x = 1\n');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Export it to keep a copy.');
  });

  it('shows the state panes, run controls, trial result, reference pane and the load-save dialog', async () => {
    const { container } = await renderIde(libraryWith());
    expect(screen.getByRole('region', { name: 'What the script sees' })).toBeInTheDocument();
    expect(screen.getByText('scripts cannot see this')).toBeInTheDocument();

    typeIntoEditor(
      container,
      'from pybot.v1 import enter_market\nfrom pybot.v1 import memory\ndef main():\n    memory["k"] = 5\n    return enter_market()\n'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Trial run' }));
    expect(screen.getByText('Trial run: ok')).toBeInTheDocument();
    expect(screen.getByLabelText('Memory JSON')).toHaveTextContent('"k": 5');

    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    expect(screen.getByRole('region', { name: 'Reference' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Load game save…' }));
    expect(
      screen.getByRole('dialog', { name: 'Load a game save into the test game' })
    ).toBeInTheDocument();
  });

  it('closing a saved tab closes it at once and the next tab takes over', async () => {
    const { container } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'New script' }));
    fireEvent.click(screen.getByLabelText('Close Script 3'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(tabList()).queryByRole('tab', { name: 'Script 3' })).not.toBeInTheDocument();
    expect(tab('Mining')).toHaveAttribute('aria-selected', 'true');
    expect(container.querySelector('.cm-content')?.textContent).toContain('def main():');
  });

  it('pressing Delete on a saved tab closes it, for keyboard users', async () => {
    await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'New script' }));
    fireEvent.keyDown(tab('Script 3'), { key: 'Delete' });
    expect(within(tabList()).queryByRole('tab', { name: 'Script 3' })).not.toBeInTheDocument();
    fireEvent.keyDown(tab('Mining'), { key: 'a' });
    expect(tab('Mining')).toBeInTheDocument();
  });

  it('closing an unsaved tab asks first; Cancel keeps the tab and its edits', async () => {
    const { container } = await renderIde(libraryWith());
    typeIntoEditor(container, 'x = 9\n');
    fireEvent.click(screen.getByLabelText('Close Mining'));
    const dialog = screen.getByRole('dialog', { name: 'Save changes to Mining?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(tab('Mining')).toBeInTheDocument();
    expect(container.querySelector('.cm-content')?.textContent).toContain('x = 9');
  });

  it('Save in the close dialog writes the text and closes the tab', async () => {
    const { container, library } = await renderIde(libraryWith());
    typeIntoEditor(container, 'x = 9\n');
    fireEvent.click(screen.getByLabelText('Close Mining'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    expect(library.store.update).toHaveBeenCalledWith('a', { source: 'x = 9\n' });
    expect(within(tabList()).queryByRole('tab', { name: 'Mining' })).not.toBeInTheDocument();
  });

  it('Don’t save closes the tab and brings the saved text back when it is reopened', async () => {
    const { container, library } = await renderIde(libraryWith());
    typeIntoEditor(container, 'x = 9\n');
    fireEvent.click(screen.getByLabelText('Close Mining'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Don’t save' }));
    expect(library.store.update).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Open a closed script' }), {
      target: { value: 'a' },
    });
    expect(container.querySelector('.cm-content')?.textContent).toContain('def main():');
  });

  it('with every tab closed the editor offers a new script from the default AutoPylot script', async () => {
    const { container } = await renderIde(libraryWith());
    fireEvent.click(screen.getByLabelText('Close Mining'));
    expect(container.querySelector('.cm-content')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /New script from the default/ }));
    expect(container.querySelector('.cm-content')?.textContent).toContain('def main():');
  });

  it('every pane has a help button that explains the pane', async () => {
    await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'About Game log' }));
    const dialog = screen.getByRole('dialog', { name: 'Game log' });
    expect(within(dialog).getByText('What it is')).toBeInTheDocument();
    expect(within(dialog).getByText('How to use it')).toBeInTheDocument();
    expect(within(dialog).getByText('Why it helps')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a Step writes what the engine did into the game log, and Reset game clears it', async () => {
    const { container } = await renderIde(libraryWith());
    const log = screen.getByRole('region', { name: 'Game log' });
    expect(within(log).getByText('Log Empty')).toBeInTheDocument();
    typeIntoEditor(
      container,
      'from pybot.v1 import enter_market\ndef main():\n    return enter_market()\n'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Step' }));
    expect(within(log).getAllByTestId('log-entry').length).toBeGreaterThan(0);
    expect(within(log).getAllByTestId('log-entry')[0]).toHaveTextContent(/^T\+/);
    fireEvent.click(screen.getByRole('button', { name: 'Reset game' }));
    expect(within(log).getByText('Log Empty')).toBeInTheDocument();
  });

  it('lists each Trial run under the PythonVM filter, opens its trace, copies it and clears on Reset', async () => {
    const { container, shell } = await renderIde(libraryWith());
    const log = screen.getByRole('region', { name: 'Game log' });
    fireEvent.change(within(log).getByLabelText('Filter by type'), {
      target: { value: 'pythonvm' },
    });
    expect(within(log).getByText(/No runs yet/)).toBeInTheDocument();

    typeIntoEditor(
      container,
      'from pybot.v1 import enter_market\ndef main():\n    return enter_market()\n'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Trial run' }));
    expect(within(log).getByTestId('vm-run')).toHaveTextContent(/^#1 Trial ok enter_market\(\)/);
    fireEvent.click(within(log).getByRole('button', { name: /^Show \d+ trace entries$/ }));
    expect(within(log).getByLabelText('Instruction trace')).toHaveTextContent('#00001');

    fireEvent.click(within(log).getByRole('button', { name: 'Copy' }));
    expect(shell.copyText).toHaveBeenCalledWith(expect.stringContaining('#1 Trial ok'));

    fireEvent.click(screen.getByRole('button', { name: 'Reset game' }));
    expect(within(log).getByText(/No runs yet/)).toBeInTheDocument();
  });

  it('the log pane copies its visible lines through the shell', async () => {
    const { container, shell } = await renderIde(libraryWith());
    typeIntoEditor(
      container,
      'from pybot.v1 import enter_market\ndef main():\n    return enter_market()\n'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Step' }));
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Game log' })).getByRole('button', { name: 'Copy' })
    );
    expect(shell.copyText).toHaveBeenCalledWith(expect.stringContaining('T+'));
  });
});

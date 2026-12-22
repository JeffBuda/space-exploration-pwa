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

const scriptList = () => screen.getByRole('list', { name: 'Scripts' });
const header = () => screen.getByRole('banner');

describe('PyBotIDE library workspace', () => {
  it('lists every saved script, marks the open one and shows the open script Check result in the header', async () => {
    await renderIde(libraryWith());
    expect(within(scriptList()).getByRole('button', { name: /Mining/ })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(within(scriptList()).getByRole('button', { name: /Trade/ })).not.toHaveAttribute(
      'aria-current'
    );
    expect(within(header()).getByText('Check passes')).toBeInTheDocument();
  });

  it('shows the open script text in CodeMirror', async () => {
    const { container } = await renderIde(libraryWith());
    expect(container.querySelector('.cm-content')?.textContent).toContain('def main():');
  });

  it('an edit saves the open script as a source patch and the header counts its problems', async () => {
    const { container, library } = await renderIde(libraryWith());
    typeIntoEditor(container, 'def main():\n    return 2\n');
    await waitFor(() => {
      expect(library.store.update).toHaveBeenCalledWith('a', {
        source: 'def main():\n    return 2\n',
      });
    });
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

  it('choosing another script shows its text and marks it open', async () => {
    const { container } = await renderIde(libraryWith());
    fireEvent.click(within(scriptList()).getByRole('button', { name: /Trade/ }));
    expect(container.querySelector('.cm-content')?.textContent).toContain('x = 1');
    expect(within(scriptList()).getByRole('button', { name: /Trade/ })).toHaveAttribute(
      'aria-current',
      'true'
    );
  });

  it('New script adds a starter script, opens it and stores it', async () => {
    const { container, library } = await renderIde(libraryWith());
    fireEvent.click(screen.getByRole('button', { name: 'New script' }));
    expect(library.store.create).toHaveBeenCalledWith(
      record('new-id', 'Script 3', STARTER_SOURCE, 3)
    );
    expect(within(scriptList()).getByRole('button', { name: /Script 3/ })).toHaveAttribute(
      'aria-current',
      'true'
    );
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
    expect(within(scriptList()).getByRole('button', { name: /Hauling loop/ })).toBeInTheDocument();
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
    expect(await screen.findByRole('status')).toHaveTextContent('Export it to keep a copy.');
  });

  it('shows State Viewer, Run controls, Trial run result, Reference toggle and Fork save dialog', async () => {
    const { container } = await renderIde(libraryWith());
    expect(screen.getByRole('region', { name: 'What the script sees' })).toBeInTheDocument();
    expect(screen.getByText('scripts cannot see this')).toBeInTheDocument();

    typeIntoEditor(
      container,
      'from pybot.commands import enter_market\nfrom pybot.state import memory\ndef main():\n    memory["k"] = 5\n    return enter_market()\n'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Trial run' }));
    expect(screen.getByText('Trial run: ok')).toBeInTheDocument();
    expect(screen.getByLabelText('Memory JSON')).toHaveTextContent('"k": 5');

    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    expect(screen.getByRole('region', { name: 'Reference' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fork save' }));
    expect(screen.getByRole('dialog', { name: 'Fork from save' })).toBeInTheDocument();
  });

  it('runs VS-style debugger breakpoint, frame switching, Next Step, StarBot chat, and Log filtering', async () => {
    const { container } = await renderIde(libraryWith());
    typeIntoEditor(
      container,
      [
        'from pybot.debug import breakpoint',
        'from pybot.memory import set',
        'def double(n):',
        '    doubled = n * 2',
        '    breakpoint()',
        '    return doubled',
        'def main():',
        '    x = 7',
        '    set("last", x)',
        '    y = double(x)',
        '    return None',
        '',
      ].join('\n')
    );

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    const locals = screen.getByRole('region', { name: 'Locals' });
    const stack = screen.getByRole('region', { name: 'Call Stack' });
    expect(locals).toHaveTextContent('doubled');
    expect(locals).toHaveTextContent('14');
    expect(stack).toHaveTextContent('#0 double — Mining:L5:5');
    expect(stack).toHaveTextContent('#1 main — Mining:L10:9');
    expect(container.querySelector('.cm-debug-active-line')).toHaveAttribute(
      'data-debug-active-line',
      '5'
    );

    fireEvent.click(within(stack).getByRole('button', { name: /#1 main/ }));
    expect(locals).toHaveTextContent('x');
    expect(locals).not.toHaveTextContent('doubled');
    expect(container.querySelector('.cm-debug-active-line')).toHaveAttribute(
      'data-debug-active-line',
      '10'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next Step' }));
    expect(container.querySelector('.cm-debug-active-line')).toHaveAttribute(
      'data-debug-active-line',
      '6'
    );

    const chatInput = screen.getByRole('textbox', { name: 'StarBot command' });
    fireEvent.change(chatInput, { target: { value: 'market' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByLabelText('Engine truth JSON')).toHaveTextContent(
      '"gamePhase": "SPACEPORT_MARKET"'
    );

    fireEvent.change(chatInput, { target: { value: 'buy 1 recon probe' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    const logFilter = screen.getByLabelText('Log category filter');
    fireEvent.change(logFilter, { target: { value: 'pythonvm' } });
    expect(screen.getByRole('log', { name: 'Log entries' })).toHaveTextContent('debug.breakpoint');
    fireEvent.change(logFilter, { target: { value: 'probe' } });
    expect(screen.getByRole('log', { name: 'Log entries' })).toHaveTextContent('BUY_PROBE');
  });
});

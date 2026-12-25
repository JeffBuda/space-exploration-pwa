import { defaultHighlightStyle, HighlightStyle } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

const DARK_COLOR_MAP: Readonly<Record<string, string>> = Object.freeze({
  '#404740': '#94a3b8', // meta / punctuation
  '#708': '#c084fc', // keywords (from, import, def, if, return)
  '#219': '#fb923c', // atoms / booleans / None
  '#164': '#fbbf24', // numbers
  '#a11': '#6ee7b7', // strings
  '#e40': '#34d399', // special strings / escapes
  '#00f': '#38bdf8', // variable definitions / functions
  '#30a': '#f472b6', // local variables / types
  '#085': '#2dd4bf', // class / type names
  '#167': '#67e8f9', // properties / attributes
  '#256': '#93c5fd', // standard names
  '#00c': '#60a5fa', // builtins / operators
  '#940': '#64748b', // comments
  '#f00': '#f87171', // invalid tokens
});

export const DARK_PYTHON_HIGHLIGHT = HighlightStyle.define(
  defaultHighlightStyle.specs.map((spec) => {
    const rawColor = typeof spec.color === 'string' ? spec.color : undefined;
    const mappedColor = rawColor !== undefined ? DARK_COLOR_MAP[rawColor] : undefined;
    if (rawColor === '#708') {
      return { ...spec, color: mappedColor ?? '#c084fc', fontWeight: '600' };
    }
    if (rawColor === '#940') {
      return { ...spec, color: mappedColor ?? '#64748b', fontStyle: 'italic' };
    }
    return mappedColor !== undefined ? { ...spec, color: mappedColor } : spec;
  })
);

export function darkEditorTheme(): Extension {
  return EditorView.theme(
    {
      '&': {
        color: '#e2e8f0',
        backgroundColor: 'rgba(2, 6, 23, 0.72)',
        fontSize: '12px',
        lineHeight: '1.6',
      },
      '.cm-scroller': {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        maxHeight: '18rem',
        overflow: 'auto',
      },
      '.cm-content': {
        caretColor: '#38bdf8',
        padding: '8px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: '#38bdf8',
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(148, 163, 184, 0.08)',
      },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
        backgroundColor: 'rgba(56, 189, 248, 0.24)',
      },
      '.cm-gutters': {
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        color: '#64748b',
        borderRight: '1px solid rgba(148, 163, 184, 0.16)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'rgba(148, 163, 184, 0.14)',
        color: '#cbd5e1',
      },
      '.cm-matchingBracket': {
        backgroundColor: 'rgba(56, 189, 248, 0.22)',
        outline: '1px solid rgba(56, 189, 248, 0.5)',
      },
    },
    { dark: true }
  );
}

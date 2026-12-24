import {
  MAP_READOUT_MAX_ELEMENTS,
  type ElementKnowledge,
  type MapBodyColony,
  type MapBodyDetail,
  type MapElementReadout,
  type MapPortDetail,
} from '@/lib/mapDetail';

/** Map text size and its width per character, shared by the drawing and the label placement. */
export const READOUT_FONT_PX = 11.5;
export const READOUT_CHAR_PX = 6.4;
export const READOUT_LINE_PX = 13.5;
const BODY_TOKENS_PER_ROW = 3;
const PORT_TOKENS_PER_ROW = 2;

/** A mark per state, so held / discovered / unseen differ without relying on colour. */
export const KNOWLEDGE_MARK: Readonly<Record<ElementKnowledge, string>> = {
  held: '●',
  discovered: '✓',
  undiscovered: '?',
};

export interface ReadoutToken {
  readonly text: string;
  readonly knowledge: ElementKnowledge;
}

/** The text block under a body or beside a port: a few lines, each a list of coloured tokens. */
export interface ReadoutBlock {
  readonly title: string;
  /** Red line under the title, e.g. `⚠ Unsafe`; null when there is nothing to warn about. */
  readonly warning: string | null;
  /** Colony line under the warning, e.g. `⚑ Colony 3%`; null when the body has no colony. */
  readonly colony: string | null;
  /** Element tokens, wrapped into short rows so a block stays narrow on a phone. */
  readonly rows: readonly (readonly ReadoutToken[])[];
  /** More elements exist than the readout shows. */
  readonly truncated: boolean;
  /** Characters in the widest line; the width the placement reserves. */
  readonly widthChars: number;
  readonly lineCount: number;
}

function tokenOf(element: MapElementReadout, suffix = ''): ReadoutToken {
  return {
    text: `${KNOWLEDGE_MARK[element.knowledge]}${element.symbol}${suffix}`,
    knowledge: element.knowledge,
  };
}

function wrapRows(tokens: readonly ReadoutToken[], perRow: number): ReadoutToken[][] {
  return Array.from({ length: Math.ceil(tokens.length / perRow) }, (_, i) =>
    tokens.slice(i * perRow, (i + 1) * perRow)
  );
}

function rowChars(row: readonly ReadoutToken[]): number {
  return row.reduce((sum, token) => sum + token.text.length + 1, 0);
}

interface BlockHeader {
  readonly title: string;
  readonly warning: string | null;
  readonly colony: string | null;
}

function blockOf(
  { title, warning, colony }: BlockHeader,
  tokens: readonly ReadoutToken[],
  truncated: boolean,
  perRow: number
): ReadoutBlock {
  const rows = wrapRows(tokens, perRow);
  const widest =
    Math.max(title.length, warning?.length ?? 0, colony?.length ?? 0, ...rows.map(rowChars)) +
    (truncated ? 1 : 0);
  // An ellipsis with no tokens still needs a row to sit on.
  const lines = rows.length === 0 && truncated ? 1 : rows.length;
  return {
    title,
    warning,
    colony,
    rows,
    truncated,
    widthChars: widest,
    lineCount: 1 + (warning ? 1 : 0) + (colony ? 1 : 0) + lines,
  };
}

/** Colony line of a body's readout: `⚑ Colony 3%` once active, `⚒ Building 2%` while under way. */
export function colonyLine(colony: MapBodyColony | null): string | null {
  if (colony === null) return null;
  return colony.state === 'active' ? `⚑ Colony ${colony.pct}%` : `⚒ Building ${colony.pct}%`;
}

/** Name, an Unsafe warning only on scanned unsafe bodies, the colony line, then the capped element list. */
export function bodyReadout(body: MapBodyDetail): ReadoutBlock {
  const shown = body.elements.slice(0, MAP_READOUT_MAX_ELEMENTS);
  return blockOf(
    {
      title: body.name,
      warning: body.unsafe ? '⚠ Unsafe' : null,
      colony: colonyLine(body.colony),
    },
    shown.map((element) => tokenOf(element)),
    body.elements.length > shown.length,
    BODY_TOKENS_PER_ROW
  );
}

/** The port's stock the player knows of, each with the port's bid, capped with an ellipsis. */
export function portReadout(port: MapPortDetail): ReadoutBlock {
  const tokens = port.elements.map((element) => tokenOf(element, ` ${element.bid}`));
  return blockOf(
    { title: 'PORT STOCK', warning: null, colony: null },
    tokens,
    port.hiddenCount > 0,
    PORT_TOKENS_PER_ROW
  );
}

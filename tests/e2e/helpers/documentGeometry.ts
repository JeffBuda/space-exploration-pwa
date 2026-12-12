/**
 * Document-level invariants (BT-2): on supported phone layouts the shell is
 * viewport-contained (`h-dvh`, `overflow-hidden`), so the *document* must never
 * overflow or scroll — only explicitly designated descendants may scroll internally.
 * Split from layoutAudit.ts so each helper stays within the line budgets;
 * layoutAudit re-exports these names for existing callers.
 */
import { expect, type Page } from '@playwright/test';

/**
 * Document-level invariants (BT-2): on supported phone layouts the shell is
 * viewport-contained (`h-dvh`, `overflow-hidden`), so the *document* must never
 * overflow or scroll — only explicitly designated descendants may scroll internally.
 * `auditLayout` cannot express this: every control can be unclipped inside its
 * scroller while the page itself grows past the viewport.
 */
export interface ShellBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface DocumentGeometry {
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly scrollX: number;
  readonly scrollY: number;
  readonly docScrollWidth: number;
  readonly docScrollHeight: number;
  readonly docClientWidth: number;
  readonly docClientHeight: number;
  readonly bodyScrollWidth: number;
  readonly bodyScrollHeight: number;
  readonly shell: ShellBox | null;
}

/** Same 1px subpixel-rounding allowance the control audit uses; anything larger is real overflow. */
const DOCUMENT_TOLERANCE = 1;

const roundPx = (n: number): number => Math.round(n);

/** Pure: dimensions in, human-readable violations out. `requireShell` asserts the app shell was found. */
export function documentGeometryViolations(g: DocumentGeometry, requireShell = false): string[] {
  const violations: string[] = [];
  const scrollWidth = Math.max(g.docScrollWidth, g.bodyScrollWidth);
  const scrollHeight = Math.max(g.docScrollHeight, g.bodyScrollHeight);
  if (scrollWidth > g.docClientWidth + DOCUMENT_TOLERANCE) {
    violations.push(
      `horizontal document overflow: scrollWidth ${roundPx(scrollWidth)} exceeds ` +
        `clientWidth ${roundPx(g.docClientWidth)} by ${roundPx(scrollWidth - g.docClientWidth)}px`
    );
  }
  if (scrollHeight > g.docClientHeight + DOCUMENT_TOLERANCE) {
    violations.push(
      `vertical document overflow: scrollHeight ${roundPx(scrollHeight)} exceeds ` +
        `clientHeight ${roundPx(g.docClientHeight)} by ${roundPx(scrollHeight - g.docClientHeight)}px`
    );
  }
  if (Math.abs(g.scrollX) > DOCUMENT_TOLERANCE) {
    violations.push(`document scrolled horizontally: scrollX=${roundPx(g.scrollX)}`);
  }
  if (Math.abs(g.scrollY) > DOCUMENT_TOLERANCE) {
    violations.push(`document scrolled vertically: scrollY=${roundPx(g.scrollY)}`);
  }
  if (g.shell === null) {
    if (requireShell) violations.push('app shell not found (no element with the shell test id)');
  } else if (
    g.shell.left < -DOCUMENT_TOLERANCE ||
    g.shell.top < -DOCUMENT_TOLERANCE ||
    g.shell.right > g.innerWidth + DOCUMENT_TOLERANCE ||
    g.shell.bottom > g.innerHeight + DOCUMENT_TOLERANCE
  ) {
    violations.push(
      `app shell exceeds the viewport: box ${roundPx(g.shell.left)},${roundPx(g.shell.top)} → ` +
        `${roundPx(g.shell.right)},${roundPx(g.shell.bottom)} vs inner ${roundPx(g.innerWidth)}x${roundPx(g.innerHeight)}`
    );
  }
  return violations;
}

/** Runs inside the page. Self-contained: `page.evaluate` serializes only this function. */
function measureInPage(shellTestId: string): DocumentGeometry {
  const de = document.documentElement;
  const r = document.querySelector(`[data-testid="${shellTestId}"]`)?.getBoundingClientRect();
  return {
    innerWidth,
    innerHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    docScrollWidth: de.scrollWidth,
    docScrollHeight: de.scrollHeight,
    docClientWidth: de.clientWidth,
    docClientHeight: de.clientHeight,
    bodyScrollWidth: document.body?.scrollWidth ?? 0,
    bodyScrollHeight: document.body?.scrollHeight ?? 0,
    shell: r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null,
  };
}

export async function measureDocumentGeometry(
  page: Page,
  shellTestId = 'app-shell'
): Promise<DocumentGeometry> {
  return page.evaluate(measureInPage, shellTestId);
}

/**
 * Asserts the document itself neither overflows nor scrolled, and the app shell fits
 * the viewport. Descendant scrollers are deliberately not looked at: internal
 * scrolling is legitimate, document scrolling is not.
 */
export async function expectNoDocumentOverflow(
  page: Page,
  where: string,
  options?: { readonly shellTestId?: string; readonly requireShell?: boolean }
): Promise<void> {
  const shellTestId = options?.shellTestId ?? 'app-shell';
  const g = await measureDocumentGeometry(page, shellTestId);
  const diagnostics =
    `inner ${roundPx(g.innerWidth)}x${roundPx(g.innerHeight)}, ` +
    `scroll offsets ${roundPx(g.scrollX)},${roundPx(g.scrollY)}, ` +
    `document scroll ${roundPx(g.docScrollWidth)}x${roundPx(g.docScrollHeight)} vs ` +
    `client ${roundPx(g.docClientWidth)}x${roundPx(g.docClientHeight)}, ` +
    `shell ${g.shell ? `${roundPx(g.shell.right - g.shell.left)}x${roundPx(g.shell.bottom - g.shell.top)}` : 'missing'}`;
  expect(
    documentGeometryViolations(g, options?.requireShell ?? true),
    `${where}: document-level overflow — ${diagnostics}`
  ).toEqual([]);
}

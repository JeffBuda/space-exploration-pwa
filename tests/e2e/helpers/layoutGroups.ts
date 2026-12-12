/**
 * Spacing contracts (BT-8): sibling relationships inside an explicit
 * `data-ux-layout-group`, used by `storybook-spacing.spec.ts` (Storybook tier)
 * and the app HUD geometry test. Split from `componentContracts.ts` (BT-7) to
 * keep both helpers under the file-size budget.
 */
import { expect, type Locator } from '@playwright/test';
import { boxesOverlap, type ContractBox } from './componentContracts';

const TOLERANCE = 1;
const right = (b: ContractBox): number => b.x + b.width;
const bottom = (b: ContractBox): number => b.y + b.height;

interface LayoutChild {
  readonly label: string;
  readonly box: ContractBox;
  readonly marginTop: number;
  readonly marginRight: number;
  readonly marginBottom: number;
  readonly marginLeft: number;
}

interface LayoutGroupMeasure {
  readonly box: ContractBox;
  readonly justifyContent: string;
  readonly rowGap: number;
  readonly columnGap: number;
  readonly paddingTop: number;
  readonly paddingRight: number;
  readonly paddingBottom: number;
  readonly paddingLeft: number;
  readonly borderTop: number;
  readonly borderRight: number;
  readonly borderBottom: number;
  readonly borderLeft: number;
  readonly children: readonly LayoutChild[];
}

interface SiblingGap {
  readonly between: string;
  readonly axis: 'horizontal' | 'vertical';
  readonly actual: number;
  readonly expected: number;
}

/** Direct, in-flow children of a layout group with their boxes and margins, plus the group's computed spacing. */
export async function measureLayoutGroup(locator: Locator): Promise<LayoutGroupMeasure> {
  return locator.evaluate((el) => {
    const num = (value: string): number => {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const boxOf = (node: Element): { x: number; y: number; width: number; height: number } => {
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const style = getComputedStyle(el);
    const children: LayoutChild[] = [];
    for (const child of Array.from(el.children)) {
      const childStyle = getComputedStyle(child);
      const rect = child.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (childStyle.display === 'none' || childStyle.visibility === 'hidden') continue;
      if (childStyle.position === 'absolute') continue;
      if (child.closest('[aria-hidden="true"], [inert]')) continue;
      children.push({
        label: child.getAttribute('aria-label') ?? (child.textContent ?? '').trim().slice(0, 36),
        box: boxOf(child),
        marginTop: num(childStyle.marginTop),
        marginRight: num(childStyle.marginRight),
        marginBottom: num(childStyle.marginBottom),
        marginLeft: num(childStyle.marginLeft),
      });
    }
    return {
      box: boxOf(el),
      justifyContent: style.justifyContent,
      rowGap: num(style.rowGap),
      columnGap: num(style.columnGap),
      paddingTop: num(style.paddingTop),
      paddingRight: num(style.paddingRight),
      paddingBottom: num(style.paddingBottom),
      paddingLeft: num(style.paddingLeft),
      borderTop: num(style.borderTopWidth),
      borderRight: num(style.borderRightWidth),
      borderBottom: num(style.borderBottomWidth),
      borderLeft: num(style.borderLeftWidth),
      children,
    };
  });
}

/**
 * Consecutive-neighbour gaps along both axes: each child's nearest right-hand
 * and below neighbours on an overlapping cross-axis line. Expected = the
 * group's computed gap token plus the margins between the pair.
 */
function siblingGaps(measure: LayoutGroupMeasure): SiblingGap[] {
  const { children } = measure;
  const overlapsOn = (a: ContractBox, b: ContractBox, axis: 'x' | 'y'): boolean =>
    axis === 'y'
      ? Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y) > TOLERANCE
      : Math.min(right(a), right(b)) - Math.max(a.x, b.x) > TOLERANCE;
  const gaps: SiblingGap[] = [];
  children.forEach((a) => {
    let rightNeighbour: LayoutChild | null = null;
    let belowNeighbour: LayoutChild | null = null;
    for (const b of children) {
      if (b === a) continue;
      if (
        overlapsOn(a.box, b.box, 'y') &&
        b.box.x >= right(a.box) - TOLERANCE &&
        (rightNeighbour === null || b.box.x < rightNeighbour.box.x)
      ) {
        rightNeighbour = b;
      }
      if (
        overlapsOn(a.box, b.box, 'x') &&
        b.box.y >= bottom(a.box) - TOLERANCE &&
        (belowNeighbour === null || b.box.y < belowNeighbour.box.y)
      ) {
        belowNeighbour = b;
      }
    }
    if (rightNeighbour) {
      gaps.push({
        between: `"${a.label}" → "${rightNeighbour.label}"`,
        axis: 'horizontal',
        actual: rightNeighbour.box.x - right(a.box),
        expected: measure.columnGap + a.marginRight + rightNeighbour.marginLeft,
      });
    }
    if (belowNeighbour) {
      gaps.push({
        between: `"${a.label}" ↓ "${belowNeighbour.label}"`,
        axis: 'vertical',
        actual: belowNeighbour.box.y - bottom(a.box),
        expected: measure.rowGap + a.marginBottom + belowNeighbour.marginTop,
      });
    }
  });
  return gaps;
}

export interface LayoutGroupOptions {
  /** Spacing-token floor in px: every measured sibling gap must reach it. */
  readonly minGap?: number;
  /** Group-boundary sides where the outermost child must sit exactly one padding+border+margin inset inside the box. */
  readonly paddingSides?: readonly ('left' | 'right' | 'top' | 'bottom')[];
}

/**
 * The BT-8 group contract: direct children never overlap, consecutive-sibling
 * gaps match the computed gap/margin tokens (distributing `justify-content`
 * groups only promise at least the token), and opted-in boundary sides keep
 * their padding inset.
 */
export async function expectLayoutGroup(
  locator: Locator,
  where: string,
  options?: LayoutGroupOptions
): Promise<void> {
  const measure = await measureLayoutGroup(locator);
  const { children } = measure;
  expect(children.length, `${where}: at least two in-flow children`).toBeGreaterThanOrEqual(2);
  for (let i = 0; i < children.length; i++) {
    for (let j = i + 1; j < children.length; j++) {
      expect(
        boxesOverlap(children[i].box, children[j].box),
        `${where}: siblings "${children[i].label}" and "${children[j].label}" must not overlap`
      ).toBe(false);
    }
  }
  const gaps = siblingGaps(measure);
  expect(gaps.length, `${where}: at least one measurable sibling gap`).toBeGreaterThan(0);
  const distributing = /space-(between|around|evenly)/.test(measure.justifyContent);
  for (const gap of gaps) {
    expect(
      gap.actual,
      `${where}: ${gap.axis} gap ${gap.between} meets its computed spacing token (${gap.expected}px)`
    ).toBeGreaterThanOrEqual(gap.expected - 2);
    if (!distributing) {
      expect(
        Math.abs(gap.actual - gap.expected),
        `${where}: ${gap.axis} gap ${gap.between} equals its computed spacing token (${gap.expected}px)`
      ).toBeLessThanOrEqual(2);
    }
    if (options?.minGap !== undefined) {
      expect(
        gap.actual,
        `${where}: ${gap.axis} gap ${gap.between} reaches the ${options.minGap}px spacing-token floor`
      ).toBeGreaterThanOrEqual(options.minGap - TOLERANCE);
    }
  }
  for (const side of options?.paddingSides ?? []) {
    const inset = (child: LayoutChild): { actual: number; expected: number } => {
      if (side === 'left')
        return {
          actual: child.box.x - measure.box.x,
          expected: measure.paddingLeft + measure.borderLeft + child.marginLeft,
        };
      if (side === 'right')
        return {
          actual: right(measure.box) - right(child.box),
          expected: measure.paddingRight + measure.borderRight + child.marginRight,
        };
      if (side === 'top')
        return {
          actual: child.box.y - measure.box.y,
          expected: measure.paddingTop + measure.borderTop + child.marginTop,
        };
      return {
        actual: bottom(measure.box) - bottom(child.box),
        expected: measure.paddingBottom + measure.borderBottom + child.marginBottom,
      };
    };
    const outermost = children.reduce((best, child) => {
      const key = (c: LayoutChild): number =>
        side === 'left'
          ? c.box.x
          : side === 'right'
            ? -right(c.box)
            : side === 'top'
              ? c.box.y
              : -bottom(c.box);
      return key(child) < key(best) ? child : best;
    });
    const { actual, expected } = inset(outermost);
    expect(
      Math.abs(actual - expected),
      `${where}: "${outermost.label}" keeps the ${side} padding inset (${expected}px)`
    ).toBeLessThanOrEqual(2);
  }
}

export interface PaddingExpectation {
  readonly top?: number;
  readonly right?: number;
  readonly bottom?: number;
  readonly left?: number;
}

/** Computed padding equals the named spacing tokens (Tailwind scale: 1=4px, 1.5=6px, 2=8px, 3=12px, 4=16px, 6=24px). */
export async function expectComputedPadding(
  locator: Locator,
  where: string,
  expectedPadding: PaddingExpectation
): Promise<void> {
  const actual = await locator.evaluate((el) => {
    const style = getComputedStyle(el);
    const num = (value: string): number => Number.parseFloat(value) || 0;
    return {
      top: num(style.paddingTop),
      right: num(style.paddingRight),
      bottom: num(style.paddingBottom),
      left: num(style.paddingLeft),
    };
  });
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const expected = expectedPadding[side];
    if (expected === undefined) continue;
    expect(
      Math.abs(actual[side] - expected),
      `${where}: padding-${side} = ${expected}px spacing token`
    ).toBeLessThanOrEqual(TOLERANCE);
  }
}

export interface GapExpectation {
  readonly row?: number;
  readonly column?: number;
}

/** Computed `gap` equals the named spacing tokens (the token itself, not just its rendered effect). */
export async function expectComputedGap(
  locator: Locator,
  where: string,
  expectedGap: GapExpectation
): Promise<void> {
  const actual = await locator.evaluate((el) => {
    const style = getComputedStyle(el);
    const num = (value: string): number => Number.parseFloat(value) || 0;
    return { row: num(style.rowGap), column: num(style.columnGap) };
  });
  for (const axis of ['row', 'column'] as const) {
    const expected = expectedGap[axis];
    if (expected === undefined) continue;
    expect(
      Math.abs(actual[axis] - expected),
      `${where}: ${axis}-gap = ${expected}px spacing token`
    ).toBeLessThanOrEqual(TOLERANCE);
  }
}

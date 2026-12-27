/**
 * The hub dock keeps one row for "Back to Spaceport" and shows a single "Deliver N · +X CR" cue
 * beside it only while a delivery is due. Probes launch from Comms ▸ Probes, and a due delivery is
 * handed in from Missions ▸ Next (where the NEXT bar points). Geometry and roles only.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed } from './helpers/phaseScenarios';
import { dueDeliveryRun } from './helpers/dueDelivery';
import { pressDrawerTab, pressSubTab } from './helpers/drawer';
import { expectCleanLayout } from './helpers/layoutAudit';

const PHONE = { width: 393, height: 852 } as const;
const MIN_TARGET_PX = 44;

async function dockHeight(page: Page): Promise<number> {
  const box = await page.getByTestId('screen-action-dock').boundingBox();
  if (!box) throw new Error('action dock has no box');
  return box.height;
}

async function seedHub(page: Page, state: unknown): Promise<void> {
  await page.setViewportSize(PHONE);
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('hub-dock-actions')).toBeVisible();
}

const cue = (page: Page, count: number) =>
  page.getByRole('button', { name: new RegExp(`^Deliver ${count} · \\+\\d[\\d,]* CR$`) });

test.describe('hub dock: nothing due', () => {
  test('shows Back to Spaceport alone: no cue, no tray toggle, no probe control', async ({
    page,
  }) => {
    await seedHub(page, hubSeed);
    const dock = page.getByTestId('hub-dock-actions');
    await expect(dock.getByRole('button', { name: /Back to Spaceport/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Deliver / })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Probes/ })).toHaveCount(0);
    await expect(page.getByTestId('hub-tools-tray')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Launch Probe' })).toHaveCount(0);
    await expect(dock.getByRole('button')).toHaveCount(1);
  });
});

test.describe('hub dock: a delivery is due', () => {
  test('adds one cue beside Back to Spaceport and not a pixel of dock height', async ({ page }) => {
    await seedHub(page, { ...hubSeed, activeRoute: [] });
    const withoutCue = await dockHeight(page);
    const { state, payoutCredits } = dueDeliveryRun(1);
    await seedHub(page, state);
    const button = cue(page, 1);
    await expect(button).toBeVisible();
    await expect(button).toContainText(`+${payoutCredits.toLocaleString('en-US')} CR`);
    expect(Math.abs((await dockHeight(page)) - withoutCue)).toBeLessThanOrEqual(1);

    const cueBox = await button.boundingBox();
    const portBox = await page.getByRole('button', { name: /Back to Spaceport/ }).boundingBox();
    expect(cueBox?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(Math.abs((cueBox?.y ?? 0) - (portBox?.y ?? -1))).toBeLessThanOrEqual(1);
    expect((cueBox?.x ?? 0) + (cueBox?.width ?? 0)).toBeLessThanOrEqual(PHONE.width);
    await expectCleanLayout(page, 'hub with a delivery due');
  });

  test('counts every due delivery in the one cue and hands them all in with one tap', async ({
    page,
  }) => {
    const { state, payoutCredits } = dueDeliveryRun(2);
    await seedHub(page, state);
    await expect(page.getByRole('button', { name: /^Deliver / })).toHaveCount(1);
    await expect(cue(page, 2)).toContainText(`+${payoutCredits.toLocaleString('en-US')} CR`);
    await cue(page, 2).click();
    await expect(page.getByRole('button', { name: /^Deliver / })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Back to Spaceport/ })).toBeVisible();
  });
});

test.describe('Probes', () => {
  test('the Hold tab only names the probes aboard; Comms ▸ Probes launches them', async ({
    page,
  }) => {
    await seedHub(page, {
      ...hubSeed,
      probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 },
    });
    await pressDrawerTab(page, 'Hold');
    await expect(page.getByTestId('hold-probe-summary')).toContainText('Mk I ×1');
    await expect(page.getByRole('region', { name: 'Launch Probe' })).toHaveCount(0);
    await pressDrawerTab(page, 'Comms');
    await pressSubTab(page, 'Probes');
    const launch = page.getByRole('region', { name: 'Launch Probe' });
    await expect(launch).toBeVisible();
    const box = await launch.getByRole('button', { name: /^Launch Probe/ }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    await expect(launch.getByRole('button', { name: /^Launch N/ })).toBeVisible();
  });
});

test.describe('Missions ▸ Next', () => {
  test('hands in a due delivery, which the Milestones sub-tab never offers', async ({ page }) => {
    const { state, contracts } = dueDeliveryRun(1);
    await seedHub(page, state);
    await pressDrawerTab(page, 'Missions');
    await pressSubTab(page, 'Milestones');
    await expect(page.getByRole('button', { name: /^Complete Delivery/ })).toHaveCount(0);
    await pressSubTab(page, 'Next');
    const complete = page.getByRole('button', { name: /^Complete Delivery/ });
    await expect(complete).toBeVisible();
    expect((await complete.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    await complete.click();
    await expect(page.getByTestId(`active-contract-${contracts[0]?.id ?? ''}`)).toHaveCount(0);
    await expect(page.getByText('Active Contracts (0 / 4)')).toBeVisible();
  });

  test('is where the NEXT bar sends a player who has a delivery to hand in', async ({ page }) => {
    const { state } = dueDeliveryRun(1);
    await seedHub(page, state);
    await page.getByRole('button', { name: /^Next step: Deliver your contract/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Deliver your contract' });
    await expect(sheet).toContainText('Open Missions, then Next');
    await sheet.getByRole('button', { name: 'Open Missions' }).click();
    await expect(page.getByRole('radio', { name: 'Next', exact: true })).toBeChecked();
    await expect(page.getByRole('button', { name: /^Complete Delivery/ })).toBeVisible();
  });
});

/* Windows that are small, which is also what zooming in by 400 % comes down to, or that change their size. */

import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

/** @typedef {import('@playwright/test').Page} Page */

/** @param {Page} page */
const isInWindow = (page) =>
  page.locator('dialog').evaluate((dialog) => {
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
  });

/** Scrolls to each button and looks whether it could be clicked. @param {Page} page */
async function expectAllInReach(page) {
  await expect(page.locator('dialog')).toHaveCount(1);
  expect(await isInWindow(page)).toBe(true);
  const buttons = await page.locator('dialog button').all();
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) await button.click({ trial: true });
}

test('a menu stays in the window when a phone is turned', async ({ app, page }) => {
  const width = () => page.locator('dialog').evaluate((menu) => menu.getBoundingClientRect().width);
  await page.setViewportSize({ width: 839, height: 412 });
  await app.open(sampleMap());
  await page.mouse.click(830, 300, { button: 'right' });
  await expectAllInReach(page);
  const naturalWidth = await width();

  await page.setViewportSize({ width: 412, height: 839 });
  await expect.poll(() => isInWindow(page)).toBe(true);
  expect(await width()).toBeCloseTo(naturalWidth, 0);
  await expectAllInReach(page);
  await page.keyboard.press('Escape');

  await page.mouse.click(390, 740, { button: 'right' });
  await page.setViewportSize({ width: 839, height: 412 });
  await expect.poll(() => isInWindow(page)).toBe(true);
  await expectAllInReach(page);

  await page.setViewportSize({ width: 320, height: 256 });
  await expect.poll(() => isInWindow(page)).toBe(true);
  await expectAllInReach(page);
});

test.describe('in a very small window', () => {
  test.use({ viewport: { width: 320, height: 256 } });

  test('everything on the page of a map is in reach', async ({ app, page }) => {
    await app.open(sampleMap());
    for (const button of await page.locator('#editor-page button:visible:enabled').all()) {
      await button.click({ trial: true });
    }
    await app.click('b');
    await page.keyboard.press('F2');
    await expectAllInReach(page);
    await page.keyboard.press('Escape');
    await app.click('a', { button: 'right' });
    await expectAllInReach(page);
    await page.getByRole('menuitem', { name: 'Màu' }).click();
    await expectAllInReach(page);
    await page.keyboard.press('Escape');
    await app.click('a');
    await page.keyboard.press('Delete');
    await expectAllInReach(page);
  });

  test('everything in the list is in reach', async ({ app, page }) => {
    await app.openList(sampleMap());
    for (const button of await page.locator('#list-page button:visible:enabled').all()) {
      await button.click({ trial: true });
    }
    for (const button of await page.locator('#list-page button:visible:enabled').all()) {
      await button.click();
      if ((await page.locator('dialog').count()) > 0) {
        await expectAllInReach(page);
        await page.keyboard.press('Escape');
      }
    }
    await app.drop({ name: 'a.json', text: JSON.stringify({ ...sampleMap({ b: { text: 'other' } }) }) });
    await expectAllInReach(page);
  });
});

/* Windows that are small, which is also what zooming in by 400 % comes down to, or that change their size. */

import { sampleMap } from '../unit/maps.js';
import { agedMap, expect, test } from './app.js';

/** @typedef {import('@playwright/test').Page} Page */

/** @param {Page} page */
const isInWindow = (page) =>
  page.locator('dialog[open]').evaluate((dialog) => {
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
  });

/** Scrolls to each button and looks whether it could be clicked. @param {Page} page */
async function expectAllInReach(page) {
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  expect(await isInWindow(page)).toBe(true);
  const buttons = await page.locator('dialog[open] button').all();
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) await button.click({ trial: true });
}

test('a menu stays in the window when a phone is turned', async ({ app, page }) => {
  const width = () => page.locator('dialog[open]').evaluate((menu) => menu.getBoundingClientRect().width);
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
      if ((await page.locator('dialog[open]').count()) > 0) {
        await expectAllInReach(page);
        await page.keyboard.press('Escape');
      }
    }
    await app.drop({ name: 'a.json', text: JSON.stringify({ ...sampleMap({ b: { text: 'other' } }) }) });
    await expectAllInReach(page);
  });
});

for (const [width, height] of [
  [568, 320],
  [375, 553],
  [320, 256],
]) {
  test.describe(`an empty list of ${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('shows the first steps below the offer to install', async ({ app, page }) => {
      await app.openList();
      await page.evaluate(() => dispatchEvent(new Event('beforeinstallprompt')));
      const offer = await page.locator('#install-offer').boundingBox();
      const hint = await page.locator('#empty-hint p').boundingBox();
      expect(hint?.y).toBeGreaterThanOrEqual((offer?.y ?? 0) + (offer?.height ?? 0));
      await page.locator('#load-first').click({ trial: true });
      await app.button('Cài ứng dụng').click({ trial: true });
      await app.button('Sơ đồ tư duy mới').click({ trial: true });
    });
  });
}

test('the last map of a long list is not under the button for new ones', async ({ app, page }) => {
  await app.openList(...Array.from({ length: 12 }, (_, i) => agedMap(`map-${i}`, `Map ${i}`, i)));
  await page.locator('.scroller').evaluate((element) => element.scrollTo(0, element.scrollHeight));
  const last = await page.locator('li.card').last().boundingBox();
  const button = await app.button('Sơ đồ tư duy mới').boundingBox();
  expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThanOrEqual(button?.y ?? 0);
});

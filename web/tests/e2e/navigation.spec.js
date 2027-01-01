import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

const otherMap = () => ({ ...sampleMap(), id: 'other', title: 'Other', updatedAt: 2 });

/** Goes straight to another address, like a bookmark. @param {import('@playwright/test').Page} page @param {string} id */
const goTo = (page, id) => page.evaluate((address) => void (location.hash = address), `#/map/${id}`);

test('goes back to the list only, however often the button is pressed', async ({ app, page }) => {
  await app.open(sampleMap());
  await page.locator('[data-command="back"]').evaluate((/** @type {HTMLButtonElement} */ button) => {
    button.click();
    button.click();
  });
  await expect(page.getByRole('link')).toBeVisible();
  await expect(page).toHaveURL(/mindmap\/(#\/)?$/);
});

test('goes back to the list only, while the last change is still being saved', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('c');
  const release = await app.holdStore();
  await page.keyboard.press('Space');
  await app.button('Quay lại').click();
  await expect(page).toHaveURL(/mindmap\/(#\/)?$/);
  await app.button('Quay lại').click();
  await release();
  await expect(page.getByRole('link')).toBeVisible();
  await expect(page).toHaveURL(/mindmap\/(#\/)?$/);
});

test('saves what changes in a map that was opened straight after another', async ({ app, page }) => {
  await app.openList(sampleMap(), otherMap());
  await goTo(page, 'sample-id');
  await expect(page).toHaveTitle('Sample - MindFlow');
  await app.click('c');

  // The first map changes while the second one is being read, so it is saved after that.
  const releaseReading = await app.holdStore();
  await goTo(page, 'other');
  const releaseSaving = await app.holdStore();
  await page.keyboard.press('Space');
  await releaseReading();
  await page.waitForTimeout(300);
  await app.click('c');
  await page.keyboard.press('Space');
  await releaseSaving();

  await expect(page).toHaveTitle('Other - MindFlow');
  await expect.poll(() => app.asksBeforeClosing()).toBe(false);
});

test('stays at the map that the user went back to', async ({ app, page }) => {
  await app.openList(sampleMap(), otherMap());
  await goTo(page, 'sample-id');
  await expect(page).toHaveTitle('Sample - MindFlow');
  const release = await app.holdStore();
  await goTo(page, 'other');
  await page.goBack();
  await expect(page).toHaveURL(/sample-id$/);
  await release();
  await page.waitForTimeout(300);
  await expect(page).toHaveTitle('Sample - MindFlow');
});

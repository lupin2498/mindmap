import { findTopic } from '../../app/js/model.js';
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

test('goes back to the list with the keyboard, however the map was opened', async ({ app, page }) => {
  await app.openList(sampleMap());
  await page.goto('about:blank');
  await page.goto('./#/map/sample-id');
  await expect(page).toHaveTitle('Sample - MindFlow');
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page.getByRole('link')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('Sample - MindFlow');
  // Buttons keep other keys for themselves.
  await app.button('Quay lại').focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page.getByRole('link')).toBeFocused();
});

test('closes a dialog with the page that it belongs to', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('c');
  await page.keyboard.press('F2');
  await expect(page.locator('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#list-page')).toBeVisible();
  await expect(page.locator('dialog')).toHaveCount(0);

  await page.locator('.card').getByRole('button').click();
  await app.menuItem('Đổi tên').click();
  await expect(page.locator('dialog')).toBeVisible();
  await page.goForward();
  await expect(page).toHaveTitle('Sample - MindFlow');
  await expect(page.locator('dialog')).toHaveCount(0);
});

test('opens a new map without asking for one more', async ({ app, page }) => {
  await app.openList();
  await page.keyboard.press('Tab');
  await page.locator('#list-page [data-command="create"]').click();
  await page.keyboard.type('Kế hoạch');
  const release = await app.holdStore();
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.keyboard.press('Enter'); // On the button, which has the focus again.
  await release();
  await expect(page).toHaveTitle('Kế hoạch - MindFlow');
  await expect(page.locator('dialog')).toHaveCount(0);
});

test('stops asking about changes that the user gave up', async ({ app, page }) => {
  await app.open(sampleMap());
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new Error('Hết chỗ');
    };
  });
  await app.click('c');
  await page.keyboard.press('Space');
  await expect(app.message).toContainText('Hết chỗ');
  expect(await app.asksBeforeClosing()).toBe(true);
  await app.button('Quay lại').click();
  await app.button('Vẫn đóng').click();
  await expect(page.locator('#list-page')).toBeVisible();
  expect(await app.asksBeforeClosing()).toBe(false);
  app.errors.length = 0;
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

for (const isFirst of [true, false]) {
  const when = isFirst ? 'just before' : 'while it was still loading';
  test(`opens a map with the name that it was given ${when}`, async ({ app, page }) => {
    await app.openList(sampleMap());
    const release = await app.holdStore();
    if (!isFirst) await page.getByRole('link').click();
    await page.getByRole('listitem').getByRole('button').click();
    await app.menuItem('Đổi tên').click();
    await app.answer('Renamed');
    if (isFirst) await page.getByRole('link').click();
    await release();
    await expect(page).toHaveTitle('Renamed - MindFlow');

    await app.click('c');
    await page.keyboard.press('Space');
    await app.expectTopic('c', { collapsed: true });
    expect((await app.stored('sample-id')).title).toBe('Renamed');
  });
}

test('opens what another window saved while the user was asked about the last map', async ({ app, page }) => {
  await app.open(sampleMap());
  const next = { ...sampleMap(), id: 'next', title: 'Before' };
  await app.put(next);
  await page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = function (/** @type {{ id: string }} */ map) {
      if (map.id === 'sample-id') throw new Error('Hết chỗ');
      return put.call(this, map);
    };
  });
  await app.click('c');
  await page.keyboard.press('Space');
  await expect(app.message).toContainText('Hết chỗ');
  await page.evaluate(() => (location.hash = '#/map/next'));
  await expect(app.button('Vẫn đóng')).toBeVisible();

  await app.put({ ...next, title: 'After', updatedAt: 12 });
  await app.button('Vẫn đóng').click();
  await expect(page).toHaveTitle('After - MindFlow');
  app.errors.length = 0;
});

test('says why a map cannot be opened', async ({ app, page }) => {
  await app.openList(sampleMap());
  await page.evaluate(() => {
    IDBObjectStore.prototype.get = () => {
      throw new Error('Ổ đĩa hỏng');
    };
  });
  await page.getByRole('link').click();
  await expect(app.message).toHaveText('Không mở được sơ đồ: Ổ đĩa hỏng');
  await expect(page.getByRole('link')).toBeVisible();
});

test('shows a new name from another window without a step to undo', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('c');
  await page.keyboard.press('Space');
  await page.keyboard.press('Control+z');
  await expect(app.button('Làm lại')).toBeEnabled();
  await expect.poll(() => app.asksBeforeClosing()).toBe(false);

  await app.put({ ...(await app.stored('sample-id')), title: 'Tên mới', updatedAt: Date.now() + 1000 });
  await expect(page.locator('#map-title')).toHaveText('Tên mới');
  await expect(app.button('Hoàn tác')).toBeDisabled();
  await expect(app.button('Làm lại')).toBeEnabled();
  await page.keyboard.press('Control+y');
  await expect.poll(async () => findTopic((await app.stored('sample-id')).root, 'c')?.collapsed).toBe(true);
  expect((await app.stored('sample-id')).title).toBe('Tên mới');
});

test('takes over a change that another window made just after this one saved', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('c');
  // The news of its own saving reaches a busy window late.
  await page.evaluate(() => {
    const { set } = /** @type {PropertyDescriptor} */ (
      Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')
    );
    let isFirst = true;
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      set(listener) {
        const delay = isFirst ? 600 : 0;
        isFirst = false;
        set?.call(this, () => setTimeout(listener, delay));
      },
    });
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  const changed = { ...sampleMap(), title: 'Từ cửa sổ kia', updatedAt: Date.now() + 1000 };
  await app.put(changed);
  await expect(page.locator('#map-title')).toHaveText('Từ cửa sổ kia');
});

/** Like a browser that blocks cookies. @param {import('@playwright/test').Page} page @param {string[]} names */
const refuse = (page, ...names) =>
  page.addInitScript((list) => {
    const get = () => {
      throw new DOMException('Access is denied.', 'SecurityError');
    };
    for (const name of list) Object.defineProperty(window, name, { get });
  }, names);

test('works without the small settings that a browser can refuse to keep', async ({ app, page }) => {
  await refuse(page, 'localStorage');
  await app.open(sampleMap());
  await app.button('Quay lại').click();
  await page.locator('#language').click();
  await expect(app.button('New mind map')).toBeVisible();
});

test('starts and says so when the browser refuses to keep anything', async ({ app, page }) => {
  await refuse(page, 'localStorage', 'indexedDB');
  await page.goto('./');
  await expect(app.message).toHaveText('Không mở được sơ đồ: Access is denied.');
  await page.locator('#language').click();
  await expect(app.button('New mind map')).toBeVisible();
});

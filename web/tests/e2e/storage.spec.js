import { sampleMap } from '../unit/maps.js';
import { App, expect, test } from './app.js';

/** @import { BrowserContext } from '@playwright/test' */

/** Another window of the app. @param {BrowserContext} context @param {string} [address] */
async function openWindow(context, address = './') {
  const page = await context.newPage();
  await page.goto(address);
  return new App(page);
}

/** What the window shows, as text that is easy to compare. @param {App} app */
async function pictureIn(app) {
  return app.page.evaluate(
    async (script) => {
      const { editor } = await import(script);
      return (await editor.view.toPng()).text();
    },
    await app.script('main.js'),
  );
}

test('keeps a change when the window closes right after it', async ({ app, page, context }) => {
  await app.open(sampleMap());
  await app.click('c');
  await page.keyboard.press('Space');
  await page.close();

  await (await openWindow(context)).expectTopic('c', { collapsed: true });
});

test('keeps a change when the page goes away in the same moment', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('c');
  page.on('dialog', (dialog) => dialog.accept());
  await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', cancelable: true }));
    location.reload();
  });

  await page.waitForEvent('load');
  await expect(page).toHaveTitle('Sample - MindFlow');
  await app.expectTopic('c', { collapsed: true });
});

test('keeps the last of many changes that come faster than they are saved', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('c');
  const release = await app.holdStore();
  for (let i = 0; i < 7; i++) await page.keyboard.press('Space');
  expect(await app.asksBeforeClosing()).toBe(true);
  await release();

  await expect.poll(() => app.asksBeforeClosing()).toBe(false);
  await app.expectTopic('c', { collapsed: true });
});

test('saves everything once a full device has room again', async ({ app, page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chrome lets tests fill the device.');
  await page.goto('./');
  const session = await context.newCDPSession(page);
  const { origin } = new URL(page.url());
  await session.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 100_000 });
  await app.open(sampleMap());
  const text = 'dài '.repeat(50_000).trim();
  await app.click('c');
  await page.keyboard.press('F2');
  await app.answer(text);
  await expect(app.message).toContainText('Không lưu được sơ đồ: ');
  await page.keyboard.press('Space');
  expect(await app.asksBeforeClosing()).toBe(true);

  await session.send('Storage.overrideQuotaForOrigin', { origin });
  await page.keyboard.press('Control+s');
  await expect(app.message).toContainText('Đã lưu.');
  await app.expectTopic('c', { text, collapsed: true });
  app.errors.length = 0;
});

test('brings a map back with the next change after all data was cleared', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('c');
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase('mindflow');
        request.onsuccess = resolve;
        request.onerror = request.onblocked = reject;
      }),
  );
  await page.keyboard.press('Space');

  await app.expectTopic('c', { collapsed: true });
  await app.button('Quay lại').click();
  await expect(page.locator('.card a')).toHaveCount(1);
});

test('brings a map back with the next change after another window deleted it', async ({
  app,
  page,
  context,
}) => {
  await app.open(sampleMap());
  const other = await openWindow(context);
  const maps = other.page.locator('li.card a');
  await other.page.locator('li.card button').click();
  await other.menuItem('Xóa').click();
  await other.button('Xóa').click();
  await expect(maps).toHaveCount(0);

  await app.click('c');
  await page.keyboard.press('Space');
  await expect(maps).toHaveCount(1);
  await app.expectTopic('c', { collapsed: true });
});

test('a stored map that cannot be read does not hide the others', async ({ app, page }) => {
  await app.openList(sampleMap());
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('mindflow');
        opening.onerror = reject;
        opening.onsuccess = () => {
          const transaction = opening.result.transaction('maps', 'readwrite');
          const maps = transaction.objectStore('maps');
          maps.put({ id: 'no-root', title: 'Broken', updatedAt: 5, root: null, links: [] });
          maps.put({ id: 'no-title' });
          transaction.onerror = reject;
          transaction.oncomplete = () => {
            opening.result.close();
            resolve(null);
          };
        };
      }),
  );
  await page.reload();
  await expect(page.locator('li.card a')).toHaveText([/^Sample/]);

  await page.goto('./#/map/no-root');
  await expect(app.message).toHaveText('Không tìm thấy sơ đồ');
  await page.locator('li.card a').click();
  await app.click('c');
  await page.keyboard.press('Space');
  await app.expectTopic('c', { collapsed: true });
});

test('shows the newest version when another window saves twice in a row', async ({ app, page }) => {
  await app.open(sampleMap());
  // On a busy device the app gets to see a stored map late, after it has heard of the next version.
  await page.evaluate(
    async (script) => {
      const { MapStore } = await import(script);
      const { load } = MapStore.prototype;
      MapStore.prototype.load = async function (/** @type {string} */ id) {
        const map = await load.call(this, id);
        await new Promise((resolve) => setTimeout(resolve, 300));
        return map;
      };
    },
    await app.script('store.js'),
  );

  await app.put({ ...sampleMap(), title: 'First', updatedAt: 11 });
  await app.put({ ...sampleMap(), title: 'Second', updatedAt: 12 });
  await expect(page.locator('#map-title')).toHaveText('Second');
});

test('shows the same in two windows that change the same map in the same moment', async ({
  app,
  page,
  context,
}) => {
  await app.open(sampleMap());
  const other = await openWindow(context, page.url());
  await expect(other.page).toHaveTitle('Sample - MindFlow');
  await app.click('c');
  await other.click('a');

  const keys = ['Space', 'Control+z', 'Control+y', 'Space', 'Control+s'];
  for (let i = 0; i < 40; i++) {
    await Promise.all([
      page.keyboard.press(keys[(i * 2) % keys.length]),
      other.page.keyboard.press(keys[(i * 3) % keys.length]),
    ]);
    if (i % 5 === 4)
      await expect.poll(async () => (await pictureIn(app)) === (await pictureIn(other))).toBe(true);
  }
});

test('shows the last change of a window that goes away before it has heard that it is stored', async ({
  app,
  page,
  context,
}) => {
  await app.open(sampleMap());
  const other = await openWindow(context, page.url());
  await expect(other.page).toHaveTitle('Sample - MindFlow');
  const before = await pictureIn(other);
  await app.click('c');
  await app.delayNextSaved();
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);

  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('about:blank');
  await expect.poll(async () => (await pictureIn(other)) === before).toBe(false);
});

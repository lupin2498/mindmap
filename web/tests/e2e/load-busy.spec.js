import { toPlain } from '../../app/js/json.js';
import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

/** @import { Page } from '@playwright/test' */
/** @import { MindMap } from '../../app/js/model.js' */
/** @import { App } from './app.js' */

const loaded = fileOf(sampleMap({ a: { text: 'Từ file' } }));
const other = fileOf({ ...sampleMap(), id: 'other' });

test.describe('while files take long to read', () => {
  test('what the user types does not replace the map that is loaded', async ({ app, page }) => {
    await app.open(sampleMap());
    const release = await holdFiles(page);
    await app.drop(fileOf(sampleMap({ a: { text: 'Từ file' }, b: { text: 'Cũng từ file' } })));

    await app.click('b');
    await page.keyboard.press('F2');
    await page.getByRole('dialog').getByRole('textbox').fill('Đang gõ');
    await release();
    await page.waitForTimeout(300);
    await expect(page.locator('dialog')).toHaveCount(1);
    await app.button('OK').click();
    await app.button('Thay thế').click();
    await expect(page.locator('dialog')).toHaveCount(0);
    await app.expectTopic('a', { text: 'Từ file' });
    await app.expectTopic('b', { text: 'Cũng từ file' });

    await page.keyboard.press('Control+z');
    await app.expectTopic('b', { text: 'Đang gõ' });
  });
});

test.describe('while the version from a file is being stored', () => {
  /** @param {App} app @param {{ name: string, text: string }[]} files */
  async function replaceSlowly(app, ...files) {
    await app.open(sampleMap());
    await app.click('c');
    await app.drop(...files);
    await expect(app.button('Thay thế')).toBeVisible();
    const release = await app.holdStore();
    await app.button('Thay thế').click();
    await expect(app.page.locator('dialog')).toHaveCount(0);
    return release;
  }

  test('a change of the old one does not replace it', async ({ app, page }) => {
    const release = await replaceSlowly(app, loaded);
    await page.keyboard.press('Space');
    await release();
    await app.expectTopic('a', { text: 'Từ file' });
    await app.expectTopic('c', { collapsed: false });

    await page.keyboard.press('Control+z');
    await app.expectTopic('a', { text: 'a' });
    await app.expectTopic('c', { collapsed: true });
  });

  for (const [count, files] of Object.entries({ 'one file': [loaded], 'several files': [loaded, other] })) {
    test(`what the user types goes into it, with ${count}`, async ({ app, page }) => {
      const release = await replaceSlowly(app, ...files);
      await page.keyboard.press('Tab');
      await expect(page.getByRole('dialog')).toBeVisible();
      await release();
      await app.expectTopic('a', { text: 'Từ file' });
      await app.answer('Mới');
      await app.expectChildren('c', ['c1', 'Mới']);
      await app.expectTopic('a', { text: 'Từ file' });
    });
  }
});

test.describe('a change that could not be saved does not replace what is loaded later', () => {
  test.beforeEach(async ({ app, page }) => {
    await app.open(sampleMap());
    await page.evaluate(() => {
      const { put } = IDBObjectStore.prototype;
      let tries = 0;
      IDBObjectStore.prototype.put = () => {
        if (++tries === 2) IDBObjectStore.prototype.put = put;
        throw new Error('Hết chỗ');
      };
    });
    await app.click('c');
    await page.keyboard.press('Space');
    await expect(app.message).toContainText('Không lưu được sơ đồ');
    app.errors.length = 0;
  });

  test('from one file', async ({ app, page }) => {
    await app.drop(loaded);
    await app.button('Thay thế').click();
    await expect(page.locator('dialog')).toHaveCount(0);
    await page.keyboard.press('Control+s');
    await expect(app.message).toContainText('Đã lưu');
    await app.expectTopic('a', { text: 'Từ file' });

    await page.keyboard.press('Control+z');
    await app.expectTopic('a', { text: 'a' });
    await app.expectTopic('c', { collapsed: true });
  });

  test('from several files', async ({ app, page }) => {
    await app.drop(loaded, other);
    await app.button('Thay thế').click();
    await expect(page).toHaveTitle('MindFlow');
    await app.expectTopic('a', { text: 'Từ file' });
  });
});

/** @param {MindMap} map */
function fileOf(map) {
  return { name: `${map.id}.json`, text: JSON.stringify(toPlain(map)) };
}

/**
 * As if the files were on a slow drive, or still had to come from the cloud.
 * @param {Page} page
 * @returns {Promise<() => Promise<void>>} Lets the app have them.
 */
async function holdFiles(page) {
  await page.evaluate(() => {
    const { text } = Blob.prototype;
    const held = new Promise((resolve) => Object.assign(window, { releaseFiles: resolve }));
    Blob.prototype.text = function () {
      return held.then(() => text.call(this));
    };
  });
  return () => page.evaluate(() => /** @type {any} */ (window).releaseFiles());
}

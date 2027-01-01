import { sampleMap } from '../unit/maps.js';
import { agedMap, expect, test } from './app.js';

test.describe('a key that stays down does not answer what it opened', () => {
  /** @param {import('@playwright/test').Page} page */
  const holdEnter = async (page) => {
    for (let i = 0; i < 6; i++) {
      await page.keyboard.down('Enter'); // All but the first are repeats.
      await page.waitForTimeout(i < 3 ? 0 : 50);
    }
  };

  test('before a map is deleted', async ({ app, page }) => {
    await app.openList(agedMap('a', 'Sơ đồ A', 1), agedMap('b', 'Sơ đồ B', 2));
    await page.getByRole('listitem').first().getByRole('button').click();
    await page.keyboard.press('End');
    await expect(app.menuItem('Xóa')).toBeFocused();
    await holdEnter(page);
    await expect(page.getByText('Hành động này không thể hoàn tác.')).toBeVisible();
    await page.keyboard.up('Enter');
    await expect(page.getByRole('link')).toHaveCount(2);

    await page.keyboard.press('Enter');
    await expect(page.getByRole('link')).toHaveText([/^Sơ đồ B/]);
  });

  test('before changes are given up', async ({ app, page }) => {
    await app.open(sampleMap());
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new Error('Hết chỗ');
      };
    });
    await app.click('c');
    await page.keyboard.press('Space');
    await expect(app.message).toContainText('Không lưu được sơ đồ');
    await app.button('Quay lại').focus();
    await holdEnter(page);
    await expect(page.getByText('Chưa lưu được các thay đổi cuối.')).toBeVisible();
    await page.keyboard.up('Enter');
    await expect(page.locator('#map-title')).toBeVisible();

    await page.keyboard.press('Enter');
    await expect(page.getByRole('link')).toHaveCount(1);
    app.errors.length = 0;
  });

  test('before a map has a name', async ({ app, page }) => {
    await app.openList();
    await app.button('Sơ đồ tư duy mới').focus();
    await holdEnter(page);
    await expect(page.locator('dialog input')).toBeFocused();
    await page.keyboard.up('Enter');
    await page.keyboard.type('Huế');
    await page.keyboard.press('Enter');
    await expect(page.locator('#map-title')).toHaveText('Huế');
  });
});

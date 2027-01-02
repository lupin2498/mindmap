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

test.describe('the second click of a double click', () => {
  // In a window of this height, the button that deletes comes up where the menu had its item.
  test.use({ viewport: { width: 400, height: 340 } });

  test('does not delete the map that the first one asks about', async ({ app, page }) => {
    await app.openList(agedMap('a', 'Sơ đồ A', 1));
    await page.getByRole('listitem').getByRole('button').click();
    const item = await app.menuItem('Xóa').boundingBox();
    const [x, y] = item ? [item.x + item.width - 40, item.y + item.height / 2] : [0, 0];
    await page.mouse.dblclick(x, y, { delay: 50 });
    await expect(page.getByText('Hành động này không thể hoàn tác.')).toBeVisible();

    await app.button('Xóa').click({ trial: true });
    await page.mouse.click(x, y);
    await expect(page.getByRole('link')).toHaveCount(0);
  });
});

test.describe('Enter that finishes a word of an input method does not finish the topic', () => {
  test('as Chrome tells it', async ({ app, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chrome and Edge let tests use an input method.');
    await app.open(sampleMap());
    await app.click('b');
    await page.keyboard.press('F2');
    await expect(page.locator('dialog textarea')).toBeFocused();
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 });
    await session.send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown', // Nothing but this arrives of a key that the input method takes.
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 229,
    });
    await expect(page.locator('dialog textarea')).toHaveValue('にほん');
    await session.send('Input.insertText', { text: '日本' });
    await page.keyboard.press('Enter');
    await app.expectTopic('b', { text: '日本' });
  });

  test('as Safari tells it', async ({ app, page }) => {
    await app.open(sampleMap());
    await app.click('b');
    await page.keyboard.press('F2');
    const box = page.locator('dialog textarea');
    await box.fill('日本');
    // There the word is already finished, and only this code tells that the key was for the input method.
    await box.evaluate((node) => {
      const options = { key: 'Enter', code: 'Enter', keyCode: 229, bubbles: true, cancelable: true };
      node.dispatchEvent(new KeyboardEvent('keydown', options));
    });
    await expect(box).toBeVisible();
    await page.keyboard.press('Enter');
    await app.expectTopic('b', { text: '日本' });
  });
});

test.describe('an answer counts at once, however fast the user goes on', () => {
  test('a text stays when the user goes back right after it', async ({ app, page }) => {
    await app.open(sampleMap());
    await app.click('b');
    await page.keyboard.press('Tab');
    await page.locator('dialog textarea').fill('Vừa nhập');
    await page.evaluate(async () => {
      /** @type {HTMLElement} */ (document.querySelector('dialog [type=submit]')).click();
      await new Promise((resolve) => setTimeout(resolve)); // less than the time until the next frame
      history.back();
    });
    await expect(page.getByRole('link')).toHaveCount(1);
    await app.expectChildren('b', ['Vừa nhập']);
  });

  test('the first letters go into the box that a menu opens', async ({ app, page }) => {
    await app.open(sampleMap());
    await app.click('b', { button: 'right' });
    await page.keyboard.press('ArrowDown');
    await expect(app.menuItem('Thêm chủ đề con')).toBeFocused();
    await Promise.all(['Enter', 'H', 'o', 'a'].map((key) => page.keyboard.press(key)));
    await expect(page.locator('dialog textarea')).toHaveValue('Hoa');
  });
});

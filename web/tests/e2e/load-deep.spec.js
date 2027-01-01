/* Files that are valid, but no app ever made them. */

import { newMap } from '../../app/js/model.js';
import { toPlain } from '../../app/js/json.js';
import { expect, test } from './app.js';

/**
 * @param {number} levels Counts the central topic too.
 * @returns {{ name: string, text: string }} A file with a map whose topics have one child each.
 */
function fileWith(levels) {
  const map = toPlain({ ...newMap(`Sâu ${levels}`, 'Gốc'), id: `deep-${levels}` });
  let children = '[]'; // As text, because JSON.stringify does not get that deep on Windows.
  for (let level = levels; level > 1; level--) {
    children = `[{"id":"${level}","text":"Tầng ${level}","children":${children}}]`;
  }
  return {
    name: `${levels}.json`,
    text: JSON.stringify(map).replace('"children":[]', `"children":${children}`),
  };
}

test('a map with more levels than a browser can store does not stop the others', async ({ app, page }) => {
  await app.openList();
  await app.drop(fileWith(3), fileWith(2000), fileWith(500));
  await expect(app.message).toHaveText('Đã nạp 2 sơ đồ. “2000.json” không phải là file sơ đồ MindFlow');
  await expect(page.locator('li.card')).toHaveCount(2);

  await page.getByRole('link', { name: 'Sâu 500' }).click();
  await expect(page).toHaveTitle('Sâu 500 - MindFlow');
  await page.keyboard.press('Tab');
  await app.answer('Thêm được');
  await app.button('Quay lại').click();
  await expect(page.locator('li.card', { hasText: 'Sâu 500' })).toContainText('501 chủ đề');
});

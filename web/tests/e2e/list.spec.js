import { readFile } from 'node:fs/promises';
import { agedMap, expect, test } from './app.js';

const A = agedMap('a', 'Sơ đồ A', 1);
const B = agedMap('b', 'Sơ đồ B', 120);
const C = agedMap('c', 'Sơ đồ C', 3 * 24 * 60);

test('starts with an empty list and makes a map', async ({ app, page }) => {
  await app.openList();
  await expect(page.getByText('Chưa có sơ đồ nào.')).toBeVisible();

  await app.button('Sơ đồ tư duy mới').click();
  await expect(page.locator('dialog input')).toHaveValue('Sơ đồ tư duy mới');
  await app.answer('Đà Lạt');
  await expect(page).toHaveTitle('Đà Lạt - MindFlow');

  await app.button('Quay lại').click();
  await expect(page).toHaveTitle('MindFlow');
  const card = page.getByRole('link');
  await expect(card).toHaveText('Đà Lạt1 chủ đề · vừa xong');
  await expect(card).toBeFocused();
  await expect(page.getByText('Chưa có sơ đồ nào.')).toBeHidden();
});

test('shows the newest maps first, with their age', async ({ app, page }) => {
  await app.openList(C, A, B);
  await expect(page.getByRole('link')).toHaveText([
    'Sơ đồ A8 chủ đề · 1 phút trước',
    'Sơ đồ B8 chủ đề · 2 giờ trước',
    'Sơ đồ C8 chủ đề · 3 ngày trước',
  ]);
});

test('renames and deletes with the menu', async ({ app, page }) => {
  await app.openList(A, B);
  await page.getByRole('listitem').first().getByRole('button').click();
  await app.menuItem('Đổi tên').click();
  await app.answer('Tên mới');
  await expect(page.getByRole('link').first()).toHaveText('Tên mới8 chủ đề · vừa xong');

  await page.getByRole('link').first().click({ button: 'right' });
  await app.menuItem('Xóa').click();
  await expect(page.getByText('Xóa “Tên mới”? Hành động này không thể hoàn tác.')).toBeVisible();
  await app.button('Xóa').click();
  await expect(page.getByRole('link')).toHaveText(['Sơ đồ B8 chủ đề · 2 giờ trước']);
  expect(await app.stored('a')).toBeNull();
});

test('works without a mouse', async ({ app, page }) => {
  await app.openList(A, B, C);
  const cards = page.getByRole('link');
  await cards.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(cards.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown'); // Nothing is there, as all three fit side by side.
  await expect(cards.nth(1)).toBeFocused();

  await page.keyboard.press('F2');
  await app.answer('B');
  await expect(cards.first()).toHaveText('B8 chủ đề · vừa xong');
  await expect(cards.first()).toBeFocused();

  await page.keyboard.press('Delete');
  await page.keyboard.press('Enter');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('Sơ đồ A - MindFlow');
  await expect(page.locator('#map')).toBeFocused();
  await expect(page.locator('dialog')).toHaveCount(0);
});

test('a cancelled dialog changes nothing', async ({ app, page }) => {
  await app.openList(A);
  for (const cancel of [() => page.keyboard.press('Escape'), () => app.button('Hủy').click()]) {
    await page.getByRole('link').focus();
    await page.keyboard.press('F2');
    await page.keyboard.type('khác');
    await cancel();
    await expect(page.locator('dialog')).toHaveCount(0);
    await page.keyboard.press('Delete');
    await cancel();
    await expect(page.locator('dialog')).toHaveCount(0);
  }
  await expect(page.getByRole('link')).toHaveText('Sơ đồ A8 chủ đề · 1 phút trước');
});

test('speaks two languages and remembers the choice', async ({ app, page }) => {
  await app.openList(A);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading')).toHaveText('My Mind Maps');
  await expect(page.getByRole('link')).toHaveText('Sơ đồ A8 topics · 1 minute ago');

  await page.reload();
  await expect(page.getByRole('heading')).toHaveText('My Mind Maps');
  await expect(app.button('New mind map')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test.describe('elsewhere', () => {
  test.use({ locale: 'en-US', timezoneId: 'America/New_York' });

  test('starts in English', async ({ app, page }) => {
    await app.openList();
    await expect(page.getByText('No mind maps yet.')).toBeVisible();
  });
});

test('saves a map as a file and opens it again', async ({ app, page }) => {
  await app.openList(A);
  await page.getByRole('listitem').getByRole('button').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    app.menuItem('Lưu thành file').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^MindFlow_Sơ đồ A_\d{8}_\d{6}\.json$/);
  await expect(app.message).toContainText('Đã tải file về máy');
  const content = await readFile(await download.path());

  await page.keyboard.press('Escape');
  await page.getByRole('link').focus();
  await page.keyboard.press('Delete');
  await app.button('Xóa').click();
  await expect(page.getByRole('link')).toHaveCount(0);

  await app.chooseFiles({ name: 'a.json', mimeType: 'application/json', buffer: content });
  await expect(page).toHaveTitle('Sơ đồ A - MindFlow');
  expect(await app.stored('a')).toEqual(A);
});

test('backs up all maps and brings them back', async ({ app, page }) => {
  await app.openList(A, B);
  await page.locator('#list-more').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    app.menuItem('Sao lưu tất cả').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^MindFlow_sao lưu_/);
  const text = await readFile(await download.path(), 'utf8');

  await page.getByRole('link').first().focus();
  await page.keyboard.press('Delete');
  await app.button('Xóa').click();
  await expect(page.getByRole('link')).toHaveCount(1);
  await app.drop({ name: 'backup.json', text });
  await expect(page.getByRole('link')).toHaveCount(2);
  await expect(app.message).toHaveText('Đã nạp 1 sơ đồ. 1 sơ đồ đã có sẵn');
  expect(await app.stored('a')).toEqual(A);
});

test('offers to be installed where the browser can do that', async ({ app, page }) => {
  await app.openList(A);
  const offer = page.locator('#install-offer');
  await expect(offer).toBeHidden();
  /** What browsers send when the app can be installed. */
  const announce = () =>
    page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      dispatchEvent(Object.assign(event, { prompt: async () => (document.title = 'Asked') }));
      return event.defaultPrevented;
    });
  expect(await announce()).toBe(true);
  await app.button('Cài ứng dụng').click();
  await expect(page).toHaveTitle('Asked');
  await expect(offer).toBeHidden();

  await announce(); // After the user has declined.
  await app.button('Đóng').click();
  await page.reload();
  await announce();
  await expect(offer).toBeHidden();
  await page.locator('#list-more').click();
  await app.menuItem('Cài ứng dụng').click();
  await expect(page).toHaveTitle('Asked');
});

test('leaves it to the browser to ask about installing, however often the button is pressed', async ({
  app,
  page,
}) => {
  await app.openList(A);
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    // The user has not answered yet.
    dispatchEvent(Object.assign(event, { prompt: () => new Promise(() => {}) }));
  });
  await app.button('Cài ứng dụng').dblclick({ delay: 100 });
  await page.waitForTimeout(100);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('shows what another window does', async ({ app, page, context }) => {
  await app.openList(A);
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('link').focus();
  await other.keyboard.press('Delete');
  await other.keyboard.press('Enter');
  await expect(page.getByText('Chưa có sơ đồ nào.')).toBeVisible();
});

test('says so when another window has deleted the map that gets a new name', async ({
  app,
  page,
  context,
}) => {
  await app.openList(A);
  await page.getByRole('link').focus();
  await page.keyboard.press('F2');
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('link').focus();
  await other.keyboard.press('Delete');
  await other.keyboard.press('Enter');
  await expect(other.getByRole('link')).toHaveCount(0);

  await app.answer('Tên mới');
  await expect(app.message).toHaveText('Không tìm thấy sơ đồ');
  await expect(page.getByRole('link')).toHaveCount(0);
  expect(await app.stored('a')).toBeNull();
});

test.describe('what comes from elsewhere does not move the user', () => {
  /** @param {import('@playwright/test').Page} page */
  const comeBack = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

  test('away from the part of the list in view', async ({ app, page }) => {
    const maps = Array.from({ length: 40 }, (_, i) => agedMap(`map-${i}`, `Map ${i}`, 60 + i));
    await app.openList(...maps);
    await page.getByRole('link', { name: 'Map 0' }).click();
    await app.button('Quay lại').click();
    await expect(page.getByRole('link', { name: 'Map 0' })).toBeFocused();
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 5000);
    const last = page.getByRole('link', { name: 'Map 39' });
    await expect(last).toBeInViewport();

    await comeBack(page);
    await page.waitForTimeout(300);
    await expect(last).toBeInViewport();

    await app.put(agedMap('new', 'New', 0));
    await expect(page.getByRole('link')).toHaveCount(41);
    await expect(last).toBeInViewport();
  });

  test('away from the button that has the focus', async ({ app, page }) => {
    await app.openList(A, B);
    const button = page.getByRole('listitem').last().getByRole('button');
    await button.focus();
    await comeBack(page);
    await page.waitForTimeout(300);
    await expect(button).toBeFocused();
  });
});

test('texts in maps are never taken for HTML', async ({ app, page }) => {
  const nasty = '<img src=x onerror="document.title=1"><b>x</b>';
  await app.openList({ ...A, title: nasty });
  await expect(page.getByRole('link').locator('strong')).toHaveText(nasty);
  await expect(page.locator('img, b')).toHaveCount(0);
});

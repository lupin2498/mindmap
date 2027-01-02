import { readFile } from 'node:fs/promises';
import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

test('adds and edits topics with the keyboard alone', async ({ app, page }) => {
  await app.open(sampleMap());
  await page.keyboard.press('ArrowRight'); // Nothing is selected, so this selects the central topic.
  await page.keyboard.press('ArrowRight');
  expect((await app.state()).topicId).toBe('a');

  await page.keyboard.press('Tab');
  await page.keyboard.type('con');
  await page.keyboard.press('Enter');
  await app.expectChildren('a', ['a1', 'a2', 'con']);
  await page.keyboard.press('Enter');
  await page.keyboard.type('dòng 1');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('dòng 2');
  await page.keyboard.press('Enter');
  await app.expectChildren('a', ['a1', 'a2', 'con', 'dòng 1\ndòng 2']);

  await page.keyboard.press('F2');
  await page.keyboard.type('khác');
  await page.keyboard.press('Enter');
  await app.expectChildren('a', ['a1', 'a2', 'con', 'khác']);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await app.expectChildren('a', ['a1', 'a2', 'con', 'khác', 'Chủ đề mới']);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');

  await page.keyboard.press('Delete');
  await app.expectChildren('a', ['a1', 'a2', 'con', 'khác']);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await app.expectChildren('a', ['a1', 'a2', 'con', 'dòng 1\ndòng 2']);
  await page.keyboard.press('Control+Shift+Z');
  await app.expectChildren('a', ['a1', 'a2', 'con', 'khác']);
  await page.keyboard.press('Control+y');
  await app.expectChildren('a', ['a1', 'a2', 'con', 'khác', 'Chủ đề mới']);
});

test('does not delete a topic because UniKey puts signs on letters', async ({ app, page }) => {
  const press = async (/** @type {string[]} */ ...keys) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  await app.open(sampleMap());
  await app.click('b');
  // This is how it makes "ươ" of "uow", except that the last two would have their signs.
  await press('u', 'o', 'Backspace', 'Backspace', 'u', 'o');
  expect((await app.state()).topicId).toBe('b');

  // And "ấ" of "aas" if it is set to use the clipboard, except that it does not type an "x".
  await app.click('b');
  await press('a', 'x', 'Backspace', 'Backspace', 'Control+V', 'x', 'Backspace', 'Backspace', 'Control+V');
  expect((await app.state()).topicId).toBe('b');

  // A key or a click that does something to the map ends the typing.
  await press('ArrowUp', 'ArrowDown', 'Backspace');
  await app.expectChildren('root', ['a', 'c']);
  await press('Control+Z');
  await app.click('b');
  await press('x');
  await app.click('b');
  await press('Backspace');
  await app.expectChildren('root', ['a', 'c']);
});

test('deletes one topic for a double click on the button', async ({ app }) => {
  await app.open(sampleMap());
  await app.click('c1');
  await app.button('Xóa').dblclick({ delay: 50 });
  await app.expectChildren('c', []);
  expect(await app.state()).toMatchObject({ topicId: 'c' });

  await app.button('Xóa').click();
  await app.expectChildren('root', ['a', 'b']);
});

test('folds, deletes and colours a branch', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('a');
  await page.keyboard.press('Space');
  await app.expectTopic('a', { collapsed: true });
  const { x, y } = await app.positionOf('a');
  const { zoom } = await app.state();
  await page.mouse.click(x + zoom * (19 + 13), y); // Half the topic, and then the middle of the "+3" badge.
  await app.expectTopic('a', { collapsed: false });

  await app.button('Màu nhánh').click();
  await expect(app.button('Tự động')).toBeFocused();
  await app.button('Hồng').click();
  await app.expectTopic('a', { colorIndex: 6 });
  await app.button('Màu nhánh').click();
  await expect(app.button('Hồng')).toBeFocused();
  await app.button('Tự động').click();
  await app.expectTopic('a', { colorIndex: -1 });

  await page.keyboard.press('Delete');
  await expect(page.locator('dialog')).toContainText('Xóa nhánh này (4 chủ đề)?');
  await page.keyboard.press('Enter');
  await app.expectChildren('root', ['b', 'c']);
  expect(await app.state()).toMatchObject({ topicId: 'root' });

  await page.keyboard.press('Delete');
  await expect(app.message).toContainText('Không thể xóa chủ đề trung tâm');
  await expect(app.button('Xóa')).toBeDisabled();
  await app.button('Hoàn tác').click();
  await app.expectChildren('root', ['a', 'b', 'c']);
  expect((await app.stored('sample-id')).links).toHaveLength(1);
});

test('connects topics and labels the lines', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('b');
  await page.keyboard.press('Control+l');
  await expect(app.message).toContainText('Chọn chủ đề đích để nối');
  await app.click('c1');
  await expect(app.message).toHaveCount(0);
  const links = async () =>
    (await app.stored('sample-id')).links.map(({ fromId, toId, label }) => [fromId, toId, label]);
  await expect.poll(links).toEqual([['a2', 'b', ''], ['b', 'c1', '']]); // prettier-ignore

  await page.keyboard.press('F2'); // The new link is selected.
  await app.answer('vì vậy');
  await expect.poll(links).toEqual([['a2', 'b', ''], ['b', 'c1', 'vì vậy']]); // prettier-ignore

  await app.click('c1');
  await app.button('Nối chủ đề').click();
  await app.click('b');
  await expect(app.message).toContainText('Hai chủ đề này đã được nối');

  for (const cancel of [
    () => page.keyboard.press('Escape'),
    () => app.button('Hủy').click(),
    () => page.mouse.click(30, 300),
  ]) {
    await app.click('c1');
    await page.keyboard.press('Control+l');
    expect(await app.state()).toMatchObject({ isLinking: true });
    await cancel();
    expect(await app.state()).toMatchObject({ isLinking: false });
    await expect(app.message).toHaveCount(0);
  }

  const [root, a] = [await app.rectOf('root'), await app.rectOf('a')];
  await page.mouse.dblclick((root.right + a.left) / 2, (root.top + root.bottom + a.top + a.bottom) / 4);
  await app.answer('ghi chú');
  await app.expectTopic('a', { edgeLabel: 'ghi chú' });
});

test('moves topics with the mouse', async ({ app }) => {
  await app.open(sampleMap());
  const b = await app.positionOf('b');
  const { zoom } = await app.state();
  await app.drag(b, { x: b.x + 140, y: b.y + 70 });
  await expect.poll(async () => Math.round((await app.positionOf('b')).x)).toBe(Math.round(b.x + 140));
  await expect
    .poll(async () => (await app.stored('sample-id')).root.children[1].offsetX)
    .toBeCloseTo(140 / zoom, 1);

  await app.drag(await app.positionOf('a1'), await app.positionOf('c'));
  await app.expectChildren('c', ['c1', 'a1']);
  await app.expectChildren('a', ['a2']);

  await app.button('Tự động sắp xếp lại').click();
  await app.expectTopic('b', { offsetX: 0, offsetY: 0 });
});

test('moves and zooms the view with the mouse', async ({ app, page }) => {
  await app.open(sampleMap());
  const start = await app.positionOf('root');
  await app.drag({ x: 60, y: 200 }, { x: 160, y: 150 });
  expect(await app.positionOf('root')).toEqual({ x: start.x + 100, y: start.y - 50 });
  await app.drag(await app.positionOf('root'), { x: start.x, y: start.y }); // The central topic does not come off.
  expect(await app.positionOf('root')).toEqual(start);

  await page.mouse.move(start.x, start.y);
  await page.mouse.wheel(30, 40);
  await expect.poll(() => app.positionOf('root')).toEqual({ x: start.x - 30, y: start.y - 40 });

  await app.button('Phóng to').click();
  const { zoom } = await app.state();
  await expect(page.locator('#zoom-reset')).toHaveText(`${Math.round(zoom * 100)}%`);
  await page.keyboard.press('Control+-');
  expect((await app.state()).zoom).toBeCloseTo(zoom / 1.25, 6);
  await page.locator('#zoom-reset').click();
  expect((await app.state()).zoom).toBe(1);
  await page.keyboard.press('Control+0');
  await expect.poll(async () => (await app.positionOf('root')).y).toBeCloseTo(start.y, 6);

  await page.mouse.move(start.x, start.y);
  const before = await app.state();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -10);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await app.state()).zoom).toBeCloseTo(before.zoom * Math.exp(0.1), 6);
  const root = await app.positionOf('root');
  expect(Math.hypot(root.x - start.x, root.y - start.y)).toBeLessThan(0.5);
});

test('has a menu for everything on the map', async ({ app, page }) => {
  await app.open(sampleMap());
  const items = page.getByRole('menuitem');
  await app.click('a', { button: 'right' });
  await expect(items).toHaveText([
    'Thêm chủ đề conTab',
    'Thêm chủ đề ngang cấpEnter',
    'Sửa chủ đềF2',
    'Màu nhánh',
    /^Nối chủ đề/,
    'Thu gọn / mở rộngSpace',
    'Xóa chủ đềDelete',
  ]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await app.answer('mới');
  await app.expectChildren('a', ['a1', 'a2', 'mới']);

  await app.click('root', { button: 'right' });
  await expect(items).toHaveCount(5);
  await page.mouse.click(30, 300);
  await expect(items).toHaveCount(0);
  await page.mouse.click(30, 300, { button: 'right' });
  await expect(items.first()).toHaveText('Thêm chủ đề conTab');
  await app.menuItem('Tự động sắp xếp lại').click();
  await expect(items).toHaveCount(0);

  await app.button('Tùy chọn khác').click();
  await app.menuItem('Đổi tên').click();
  await app.answer('Tên khác');
  await expect(page).toHaveTitle('Tên khác - MindFlow');
  await expect.poll(async () => (await app.stored('sample-id')).title).toBe('Tên khác');
});

test('exports the whole map as a picture', async ({ app, page }) => {
  await app.open(sampleMap());
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control++');
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+e')]);
  expect(download.suggestedFilename()).toMatch(/^MindFlow_Sample_\d{8}_\d{6}\.png$/);
  await expect(app.message).toContainText('Đã tải ảnh về máy');

  const png = await readFile(await download.path());
  const size = await page.evaluate(
    async ([bytes, map, layoutScript, textScript]) => {
      const { layOut } = await import(layoutScript);
      const { TextPainter } = await import(textScript);
      const { width, height } = layOut(map.root, new TextPainter()).bounds;
      const picture = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
      return {
        picture: [picture.width, picture.height],
        expected: [Math.floor(2 * width), Math.floor(2 * height)],
      };
    },
    /** @type {const} */ ([
      Array.from(png),
      sampleMap(),
      await app.script('layout.js'),
      await app.script('text.js'),
    ]),
  );
  expect(size.picture).toEqual(size.expected);
});

test('keeps everything and has an address for each map', async ({ app, page }) => {
  await app.open(sampleMap());
  await app.click('b');
  await page.keyboard.press('F2');
  await app.answer('đã sửa');
  await page.reload();
  await expect(page).toHaveTitle('Sample - MindFlow');
  await app.expectTopic('b', { text: 'đã sửa' });

  await page.goBack();
  await expect(page.getByRole('link')).toBeVisible();
  await page.goForward();
  await expect(page).toHaveTitle('Sample - MindFlow');
  await app.button('Quay lại').click();
  await expect(page).toHaveURL(/#?\/?$/);

  await page.goto('./#/map/unknown');
  await expect(app.message).toContainText('Không tìm thấy sơ đồ');
  await expect(page.getByRole('link')).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
});

test('goes back to the list after being opened by its address', async ({ app, page }) => {
  await app.openList(sampleMap());
  await page.goto('about:blank');
  await page.goto('./#/map/sample-id');
  await expect(page).toHaveTitle('Sample - MindFlow');
  await app.button('Quay lại').click();
  await expect(page.getByRole('link')).toBeFocused();
});

test('shows what another window changes in the same map', async ({ app, page, context }) => {
  await app.open(sampleMap());
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other).toHaveTitle('Sample - MindFlow');
  await other.keyboard.press('ArrowRight');
  await other.keyboard.press('F2');
  await other.keyboard.type('từ cửa sổ kia');
  await other.keyboard.press('Enter');

  await expect(app.button('Hoàn tác')).toBeEnabled();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#selection')).toHaveText('từ cửa sổ kia');
  await page.keyboard.press('Control+z');
  await expect(other.locator('#selection')).toHaveText('root');
});

test('says so when a change cannot be saved, and asks before losing it', async ({ app, page }) => {
  await app.open(sampleMap());
  await page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    Object.assign(window, { repair: () => (IDBObjectStore.prototype.put = put) });
    IDBObjectStore.prototype.put = () => {
      throw new Error('Hết chỗ');
    };
  });
  await app.click('b');
  await page.keyboard.press('F2');
  await app.answer('chưa lưu');
  await expect(app.message).toContainText('Không lưu được sơ đồ: Hết chỗ');

  await app.button('Quay lại').click();
  await expect(page.locator('dialog')).toContainText('Chưa lưu được các thay đổi cuối.');
  await app.button('Hủy').click();
  await expect(page).toHaveURL(/#\/map\/sample-id$/);
  await expect(page).toHaveTitle('Sample - MindFlow');

  await page.evaluate(() => /** @type {any} */ (window).repair());
  await app.button('Quay lại').click();
  await expect(page.getByRole('link')).toBeVisible();
  await app.expectTopic('b', { text: 'chưa lưu' });
  app.errors.length = 0;
});

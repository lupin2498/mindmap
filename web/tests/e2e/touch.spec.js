import { devices } from '@playwright/test';
import { sampleMap } from '../unit/maps.js';
import { agedMap, expect, test } from './app.js';

/** @import { CDPSession, Page } from '@playwright/test' */

const LONG_PRESS = 550;

test('a tap selects and two edit', async ({ app, page }) => {
  await app.open(sampleMap());
  const a = await app.positionOf('a');
  await page.touchscreen.tap(a.x, a.y);
  expect((await app.state()).topicId).toBe('a');
  await page.touchscreen.tap(30, 300);
  expect((await app.state()).topicId).toBeNull();

  await page.waitForTimeout(400);
  await page.touchscreen.tap(a.x, a.y);
  await page.touchscreen.tap(a.x, a.y);
  await expect(page.locator('dialog')).toContainText('Sửa chủ đề');
  await expect(page.locator('dialog')).not.toContainText('Shift+Enter');
  await app.answer('chạm');
  await app.expectTopic('a', { text: 'chạm' });
});

test('the buttons do all the work', async ({ app, page }) => {
  await app.open(sampleMap());
  const tap = async (/** @type {string} */ id) => {
    const { x, y } = await app.positionOf(id);
    await page.touchscreen.tap(x, y);
  };
  await tap('b');
  await app.button('Thêm chủ đề con').tap();
  const box = page.locator('dialog textarea');
  await box.pressSequentially('hai');
  await box.press('Enter'); // A keyboard on the screen has no Shift+Enter.
  await box.pressSequentially('dòng');
  await app.button('OK').tap();
  await app.expectChildren('b', ['hai\ndòng']);

  await tap('b');
  await app.button('Thu gọn / mở rộng').tap();
  await app.expectTopic('b', { collapsed: true });

  await app.button('Nối chủ đề').tap();
  await expect(app.message).toContainText('Chọn chủ đề đích để nối');
  await tap('c');
  await expect.poll(async () => (await app.stored('sample-id')).links.length).toBe(2);
  await app.button('Xóa').tap();
  await expect.poll(async () => (await app.stored('sample-id')).links.length).toBe(1);

  await app.button('Tùy chọn khác').tap();
  await app.menuItem('Đổi tên').tap();
  await app.answer('Trên điện thoại');
  await app.button('Quay lại').tap();
  await expect(page.getByRole('link')).toHaveText('Trên điện thoại9 chủ đề · vừa xong');
});

test('goes straight to the files to load maps', async ({ app, page }) => {
  await app.openList();
  const maps = [agedMap('a', 'Sơ đồ A', 1), agedMap('b', 'Sơ đồ B', 120)];
  for (const [index, button] of [page.locator('#load-first'), page.locator('#load')].entries()) {
    const chooser = page.waitForEvent('filechooser');
    await button.tap();
    await (
      await chooser
    ).setFiles({ name: 'tải về', mimeType: '', buffer: Buffer.from(JSON.stringify(maps[index])) });
    await expect(page).toHaveTitle(`${maps[index].title} - MindFlow`);
    await app.button('Quay lại').tap();
    await expect(page.getByRole('link')).toHaveCount(index + 1);
  }
});

test('asks for files only once after a double tap', async ({ app, page }) => {
  await app.openList();
  let count = 0;
  page.on('filechooser', () => count++);
  const button = await page.locator('#load').boundingBox();
  const [x, y] = button ? [button.x + button.width / 2, button.y + button.height / 2] : [0, 0];
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(300);
  expect(count).toBe(1);
});

test('nothing is cut off, whichever way the phone is held', async ({ app, page }) => {
  await app.open(sampleMap());
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  for (const size of [
    { width, height },
    { width: height, height: width },
    { width: 320, height: 480 },
  ]) {
    await page.setViewportSize(size);
    for (const button of await page.locator('#editor-page button:visible').all()) {
      await expect(button).toBeInViewport({ ratio: 0.99 }); // Positions can be fractions of a pixel.
    }
    const { left, right, top, bottom } = await app.rectOf('root');
    expect(left > 0 && right < size.width && top > 0 && bottom < size.height).toBe(true);
  }
});

test('two taps on “Xóa” in the menu of a map only ask', async ({ app, page }) => {
  // In a window of this height, the button that deletes comes up where the menu had its item.
  await page.setViewportSize({ width: 390, height: 420 });
  await app.openList(agedMap('a', 'Sơ đồ A', 1));
  await page.getByRole('listitem').getByRole('button').tap();
  const item = await app.menuItem('Xóa').boundingBox();
  const [x, y] = item ? [item.x + item.width - 40, item.y + item.height / 2] : [0, 0];
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await expect(page.getByText('Hành động này không thể hoàn tác.')).toBeVisible();

  await app.button('Xóa').tap();
  await expect(page.getByRole('link')).toHaveCount(0);
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: devices['iPhone 14'].userAgent });

  test('tells how to install the app', async ({ app, page }) => {
    await app.openList();
    await expect(page.locator('#install-offer')).toContainText('Hãy thêm MindFlow vào Màn hình chính');
    await app.button('Xem cách cài').tap();
    await expect(page.getByRole('listitem')).toHaveCount(3);
    await app.button('OK').tap();
    await app.button('Đóng').tap();
    await page.reload();
    await app.button('Tùy chọn khác').tap();
    await expect(page.locator('#install-offer')).toBeHidden();
    await expect(app.menuItem('Cài ứng dụng')).toBeVisible();
  });
});

test.describe('gestures', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chrome lets tests move several fingers.');

  /** @type {CDPSession} */
  let session;
  test.beforeEach(async ({ page }) => {
    session = await page.context().newCDPSession(page);
  });

  /**
   * @param {'touchStart' | 'touchMove' | 'touchEnd'} type
   * @param {...({ x: number, y: number } | null)} fingers Null for one that does nothing. The end without any is the
   *   end for all.
   */
  const touch = (type, ...fingers) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: fingers.flatMap((at, id) => (at ? { x: Math.round(at.x), y: Math.round(at.y), id } : [])),
    });

  /** @param {{ x: number, y: number }} from @param {{ x: number, y: number }} to */
  const slide = async (from, to) => {
    for (let i = 1; i <= 5; i++) {
      await touch('touchMove', {
        x: from.x + ((to.x - from.x) * i) / 5,
        y: from.y + ((to.y - from.y) * i) / 5,
      });
    }
  };

  test('one finger moves the view, even when it starts on a topic', async ({ app }) => {
    await app.open(sampleMap());
    const a = await app.positionOf('a');
    await touch('touchStart', a);
    await slide(a, { x: a.x - 80, y: a.y + 120 });
    await touch('touchEnd');
    const moved = await app.positionOf('a');
    expect(moved.x).toBeCloseTo(a.x - 80, -0.3);
    expect(moved.y).toBeCloseTo(a.y + 120, -0.3);
    expect(await app.state()).toMatchObject({ topicId: null });
    expect(await app.stored('sample-id')).toEqual(sampleMap());
  });

  test('two fingers zoom', async ({ app }) => {
    await app.open(sampleMap());
    const { zoom } = await app.state();
    const [left, right] = [{ x: 150, y: 400 }, { x: 250, y: 400 }]; // prettier-ignore
    await touch('touchStart', { x: 130, y: 370 });
    await touch('touchMove', left); // One finger moves the view until the other one lands.
    await touch('touchStart', left, right);
    await touch('touchMove', { x: 100, y: 400 }, { x: 300, y: 400 });
    await touch('touchMove', { x: 100, y: 450 }, { x: 300, y: 450 });
    expect((await app.state()).zoom).toBeCloseTo(2 * zoom, 5);

    // The finger that is left goes on moving the view, without a jump.
    const before = await app.positionOf('root');
    await touch('touchEnd', { x: 100, y: 450 });
    await touch('touchMove', null, { x: 310, y: 420 });
    await touch('touchEnd');
    const after = await app.positionOf('root');
    expect(after.x - before.x).toBeCloseTo(10, 5);
    expect(after.y - before.y).toBeCloseTo(-30, 5);
    expect(await app.state()).toMatchObject({ topicId: null });
  });

  test('holding a topic opens its menu', async ({ app, page }) => {
    await app.open(sampleMap());
    await touch('touchStart', await app.positionOf('a'));
    await page.waitForTimeout(LONG_PRESS);
    expect(await app.state()).toMatchObject({ topicId: 'a' });
    await expect(page.locator('dialog')).toHaveCount(0);
    await touch('touchEnd');
    await expect(page.getByRole('menuitem')).toHaveCount(7);
    await app.menuItem('Sửa chủ đề').tap();
    await app.answer('giữ');
    await app.expectTopic('a', { text: 'giữ' });
  });

  test('a held topic can be dragged, to a place or to another topic', async ({ app, page }) => {
    await app.open(sampleMap());
    const b = await app.positionOf('b');
    const place = { x: b.x, y: b.y + 90 };
    await touch('touchStart', b);
    await page.waitForTimeout(LONG_PRESS);
    await slide(b, place);
    await touch('touchEnd');
    await expect.poll(async () => Math.round((await app.positionOf('b')).y - place.y)).toBe(0);

    const c = await app.positionOf('c');
    await touch('touchStart', place);
    await page.waitForTimeout(LONG_PRESS);
    await slide(place, c);
    await touch('touchEnd');
    await app.expectChildren('c', ['c1', 'b']);
    await expect(page.locator('dialog')).toHaveCount(0);
  });

  /**
   * Keeps the page from noticing what the fingers do for a while after this.
   * @param {Page} page
   * @param {'pointerdown' | 'pointerup'} type
   * @param {number} [time]
   */
  const beBusyAfter = (page, type, time = 500) =>
    page.evaluate(([name, duration]) => {
      const work = () => {
        const start = performance.now();
        while (performance.now() - start < duration);
      };
      addEventListener(name, () => setTimeout(work), { once: true });
    }, /** @type {const} */ ([type, time]));

  // Once the page has time again, it is up to the browser whether it tells of the finger or of the time first.
  const BUSY_TIMES = [460, 470, 480, 490, 500, 510];

  test('a swipe is no hold, even if the page is busy', async ({ app, page }) => {
    await app.open(sampleMap());
    for (const [index, time] of BUSY_TIMES.entries()) {
      const direction = index % 2 ? -1 : 1;
      const b = await app.positionOf('b');
      await beBusyAfter(page, 'pointerdown', time);
      const swipe = [touch('touchStart', b)];
      for (const distance of [20, 40, 60, 80]) {
        await page.waitForTimeout(20);
        swipe.push(touch('touchMove', { x: b.x + direction * distance, y: b.y - direction * distance }));
      }
      await Promise.all([...swipe, touch('touchEnd')]);
      expect(direction * ((await app.positionOf('b')).x - b.x)).toBeGreaterThan(40);
    }
    expect(await app.stored('sample-id')).toEqual(sampleMap());
  });

  test('a tap is no hold, even if the page is busy', async ({ app, page }) => {
    await app.open(sampleMap());
    const b = await app.positionOf('b');
    for (const time of BUSY_TIMES) {
      await page.touchscreen.tap(30, 300);
      expect((await app.state()).topicId).toBeNull();
      await beBusyAfter(page, 'pointerdown', time);
      const start = touch('touchStart', b);
      await page.waitForTimeout(50);
      await Promise.all([start, touch('touchEnd')]);
      expect((await app.state()).topicId).toBe('b');
      await expect(page.getByRole('menuitem')).toHaveCount(0);
    }
  });

  test('two taps edit, even if the page is busy', async ({ app, page }) => {
    await app.open(sampleMap());
    const a = await app.positionOf('a');
    await beBusyAfter(page, 'pointerup');
    await touch('touchStart', a);
    const first = touch('touchEnd');
    await page.waitForTimeout(50);
    await Promise.all([first, touch('touchStart', a), touch('touchEnd')]);
    await expect(page.locator('dialog')).toContainText('Sửa chủ đề');
  });

  test('a topic held at the edge of the screen moves the view along', async ({ app, page }) => {
    await app.open(sampleMap());
    const root = await app.positionOf('root');
    const b = await app.positionOf('b');
    const edge = { x: b.x, y: 75 };
    await touch('touchStart', b);
    await page.waitForTimeout(LONG_PRESS);
    await slide(b, edge);
    await expect.poll(async () => (await app.positionOf('root')).y).toBeGreaterThan(root.y + 60);
    await touch('touchEnd');
    await expect.poll(async () => Math.abs((await app.positionOf('b')).y - edge.y)).toBeLessThan(1);
  });
});

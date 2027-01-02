import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { backupToJson } from '../../app/js/json.js';
import { agedMap, expect, test as base } from './app.js';

/** @import { Page } from '@playwright/test' */
/** @import { MindMap } from '../../app/js/model.js' */

const A = agedMap('a', 'Sơ đồ A', 1);
const B = agedMap('b', 'Sơ đồ B', 120);
const C = agedMap('c', 'Sơ đồ C', 3 * 24 * 60);

/** Another version of a map. @param {MindMap} map @param {string} text @param {number} age In minutes. */
const changed = (map, text, age) => ({
  ...map,
  root: { ...map.root, text },
  updatedAt: Date.now() - age * 60_000,
});

/** @param {string} name @param {...MindMap} maps */
const fileOf = (name, ...maps) => ({
  name,
  text: maps.length === 1 ? JSON.stringify(maps[0]) : backupToJson(maps),
});

/** @param {{ name: string, text: string }} file */
const upload = ({ name, text }) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) });

const test = base.extend(
  /** @type {import('@playwright/test').Fixtures<{ folder: string }, {}, {}>} */ ({
    /** The data of MindFlow for Windows: maps, and other files that are none. */
    folder: async ({}, use) => {
      const folder = mkdtempSync(join(tmpdir(), 'mindflow-'));
      for (const [name, text] of Object.entries({
        'settings.json': '{"language":"vi"}',
        'error.log': 'Lỗi',
        'maps/a.json': JSON.stringify(A),
        'maps/b.JSON': JSON.stringify(B),
        'maps/b.json.tmp': JSON.stringify(B).slice(0, 99),
        'maps/Cũ/2026/c.json': JSON.stringify(C),
        'maps/hỏng.json': JSON.stringify(A).slice(0, 99),
      })) {
        mkdirSync(dirname(join(folder, name)), { recursive: true });
        writeFileSync(join(folder, name), text);
      }
      await use(folder);
      rmSync(folder, { recursive: true, maxRetries: 20 });
    },
  }),
);

test('can be found right at the start', async ({ app, page }) => {
  await app.openList();
  const heading = page.getByRole('heading', { name: 'Nạp sơ đồ từ máy' });
  for (const open of [
    () => page.keyboard.press('Control+O'),
    () => page.locator('#empty-hint').getByRole('button', { name: 'Nạp sơ đồ từ máy' }).click(),
    () => page.locator('#load').click(),
    async () => {
      await page.locator('#list-more').click();
      await app.menuItem('Nạp sơ đồ từ máy').click();
    },
  ]) {
    await open();
    await expect(heading).toBeVisible();
    await expect(app.button('Chọn file')).toBeFocused();
    await app.button('Hủy').click();
    await expect(heading).toHaveCount(0);
  }
});

test('has the same key everywhere', async ({ app, page }) => {
  await app.open(A);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+O');
  await page.keyboard.press('Control+O'); // Nothing more: the question is there already.
  await expect(page.locator('dialog')).toHaveCount(1);
  await app.button('Chọn file').click();
  await (await chooser).setFiles(upload(fileOf('b.json', B)));
  await expect(page).toHaveTitle('Sơ đồ B - MindFlow');
});

test('loads several files at once', async ({ app, page }) => {
  await app.openList();
  await app.chooseFiles([upload(fileOf('a.json', A)), upload(fileOf('sao lưu.json', B, C))]);
  await expect(app.message).toHaveText('Đã nạp 3 sơ đồ');
  await expect(page.getByRole('link')).toHaveText([/^Sơ đồ A/, /^Sơ đồ B/, /^Sơ đồ C/]);
  for (const map of [A, B, C]) expect(await app.stored(map.id)).toEqual(map);
});

test('opens the map if the file has only one', async ({ app, page }) => {
  await app.openList(B);
  await app.chooseFiles(upload(fileOf('a.json', A)));
  await expect(page).toHaveTitle('Sơ đồ A - MindFlow');
  await app.button('Quay lại').click();
  await expect(page.getByRole('link')).toHaveCount(2);

  // It is here already.
  await app.chooseFiles(upload(fileOf('a.json', A)));
  await expect(page).toHaveTitle('Sơ đồ A - MindFlow');
  await expect(page.locator('dialog')).toHaveCount(0);
});

test('loads everything in a folder', async ({ app, page, folder }) => {
  await app.openList();
  await app.chooseFolder(folder);
  await expect(app.message).toHaveText('Đã nạp 3 sơ đồ. Bỏ qua 2 file không phải sơ đồ MindFlow');
  await expect(page.getByRole('link')).toHaveText([/^Sơ đồ A/, /^Sơ đồ B/, /^Sơ đồ C/]);

  await app.chooseFolder(join(folder, 'maps'));
  await expect(app.message).toHaveText('3 sơ đồ đã có sẵn. “hỏng.json” không phải là file sơ đồ MindFlow');
  await expect(page.getByRole('link')).toHaveCount(3);
});

test('says so if a folder has no maps', async ({ app, page, folder }) => {
  await app.openList();
  rmSync(join(folder, 'maps'), { recursive: true });
  rmSync(join(folder, 'settings.json'));
  await app.chooseFolder(folder);
  await expect(app.message).toHaveText('Không tìm thấy sơ đồ MindFlow nào ở đó');
  await expect(page.getByRole('link')).toHaveCount(0);
});

test('files that are not maps do not stop the others', async ({ app, page }) => {
  await app.openList(A);
  const picture = { name: 'ảnh.png', text: 'PNG' };
  await app.drop(picture);
  await expect(app.message).toHaveText('“ảnh.png” không phải là file sơ đồ MindFlow');
  await app.drop(picture, { name: '', text: '' });
  await expect(app.message).toHaveText('Không tìm thấy sơ đồ MindFlow nào ở đó');
  await expect(page.getByRole('link')).toHaveCount(1);

  await app.drop(fileOf('b.json', B), picture);
  await expect(app.message).toHaveText('Đã nạp 1 sơ đồ. “ảnh.png” không phải là file sơ đồ MindFlow');
  await expect(page.getByRole('link')).toHaveText([/^Sơ đồ A/, /^Sơ đồ B/]);
});

test('asks what to do with a different version of a map', async ({ app, page }) => {
  await app.openList(A, B);
  const other = { ...changed(A, 'Khác', 5), links: [] };
  other.root = { ...other.root, children: [] };
  const file = fileOf('a.json', other);

  await app.drop(file);
  const dialog = page.locator('dialog');
  await expect(dialog).toContainText('“Sơ đồ A” trong file khác với bản đang có ở đây.');
  await expect(dialog).toContainText('Trong file: 1 chủ đề · 5 phút trước. Ở đây: 8 chủ đề · 1 phút trước.');
  await app.button('Hủy').click();
  await expect(dialog).toHaveCount(0);
  expect(await app.stored('a')).toEqual(A);
  await expect(page).toHaveTitle('MindFlow');

  await app.drop(file);
  await app.button('Giữ cả hai').click();
  await expect(page).toHaveTitle('Sơ đồ A (từ file) - MindFlow');
  expect(await app.stored('a')).toEqual(A);

  await app.button('Quay lại').click();
  await expect(page.getByRole('link')).toHaveCount(3);
  await app.drop(file);
  await app.button('Thay thế').click();
  await expect(page).toHaveTitle('Sơ đồ A - MindFlow');
  expect(await app.stored('a')).toEqual(other);
});

test('asks only once about many maps', async ({ app, page }) => {
  await app.openList(A, B);
  const files = [
    fileOf('a.json', changed(A, 'Cũ hơn', 9)),
    fileOf('b.json', changed(B, 'Mới hơn', 10)),
    fileOf('c.json', C),
  ];
  await app.drop(...files);
  const dialog = page.locator('dialog');
  await expect(dialog).toContainText('2 sơ đồ trong file khác với bản đang có ở đây.');
  await expect(dialog).toContainText('Bản trong file mới hơn: 1 sơ đồ. Cũ hơn hoặc cùng lúc: 1 sơ đồ.');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('link')).toHaveCount(2);
  expect(await app.stored('c')).toBeNull();

  await app.drop(...files);
  await app.button('Giữ cả hai').click();
  await expect(app.message).toHaveText('Đã nạp 3 sơ đồ');
  await expect(page.getByRole('link')).toHaveText([
    /^Sơ đồ A8/,
    /^Sơ đồ A \(từ file\)/,
    /^Sơ đồ B \(từ file\)/,
    /^Sơ đồ B8/,
    /^Sơ đồ C/,
  ]);
  await app.drop(...files);
  await app.button('Thay thế').click();
  await expect(app.message).toHaveText('Đã nạp 2 sơ đồ. 1 sơ đồ đã có sẵn');
  await expect(page.getByRole('link')).toHaveCount(5);
  expect((await app.stored('a')).root.text).toBe('Cũ hơn');
});

test('loads all or nothing if there is not enough space', async ({ app, page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chrome and Edge let tests limit the space.');
  await page.goto('./');
  const session = await page.context().newCDPSession(page);
  const { origin } = new URL(page.url());
  // Has to come before the first map, because browsers remember for a while how much space is left.
  await session.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 3_000_000 });
  await app.openList(A);

  // Browsers squeeze texts, which does not work with random ones.
  const big = changed(C, randomBytes(6_000_000).toString('base64'), 1);
  await app.drop(fileOf('b.json', B), fileOf('c.json', big));
  await expect(app.message).toContainText('Không lưu được sơ đồ:');
  await expect(page.getByRole('link')).toHaveCount(1);
  expect(await app.stored('b')).toBeNull();
  app.errors.length = 0; // The app reports what the browser said.
});

test('loads a folder that is dropped onto the page', async ({ app, page, folder, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chrome and Edge let tests drop real folders.');
  await app.openList();
  for (let i = 0; i < 250; i++) {
    // Browsers list a folder in parts.
    writeFileSync(join(folder, `maps/${i}.json`), JSON.stringify({ ...C, id: `c${i}` }));
  }
  const session = await page.context().newCDPSession(page);
  const data = { items: [], files: [folder], dragOperationsMask: 1 };
  for (const type of /** @type {const} */ (['dragEnter', 'dragOver', 'drop'])) {
    await session.send('Input.dispatchDragEvent', { type, x: 300, y: 300, data });
  }
  await expect(app.message).toHaveText('Đã nạp 253 sơ đồ. Bỏ qua 2 file không phải sơ đồ MindFlow');
});

test('lets texts be dragged into text boxes only', async ({ app, page }) => {
  await app.open(A);
  await page.keyboard.press('Tab');
  const isPrevented = (/** @type {string} */ selector) =>
    page.locator(selector).evaluate((target) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/plain', 'https://example.com/');
      const options = { dataTransfer, bubbles: true, cancelable: true };
      return !target.dispatchEvent(new DragEvent('dragover', options));
    });
  expect(await isPrevented('dialog textarea')).toBe(false);
  expect(await isPrevented('body')).toBe(true); // Browsers would go there.
});

test('goes where the user wants to go last', async ({ app, page }) => {
  await app.open(A);
  await app.put(B);
  const title = await page.evaluate(async () => {
    history.pushState(null, '', '#/map/b');
    dispatchEvent(new HashChangeEvent('hashchange'));
    history.pushState(null, '', '#/map/a');
    dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    return document.title;
  });
  expect(title).toBe('Sơ đồ A - MindFlow');
});

test.describe('opened with the installed app', () => {
  /** @typedef {{ name: string, getFile(): Promise<File> }} Handle */
  /** @typedef {Window & { launch: (params: { files: Handle[] }) => void }} LaunchWindow */

  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      // Not all browsers have this, and none lets a page fill it.
      const setConsumer = (/** @type {LaunchWindow['launch']} */ launch) => Object.assign(window, { launch });
      Object.defineProperty(window, 'launchQueue', { value: { setConsumer } });
    }),
  );

  /** What browsers do when the user opens files. @param {Page} page @param {...{ name: string, text: string }} files */
  const launch = (page, ...files) =>
    page.evaluate((list) => {
      const handles = list.map(({ name, text }) => ({ name, getFile: async () => new File([text], name) }));
      /** @type {LaunchWindow} */ (/** @type {unknown} */ (window)).launch({ files: handles });
    }, files);

  test('a file goes ahead of the map that is open', async ({ app, page }) => {
    await app.openList(A, B);
    await launch(page);
    await expect(page).toHaveTitle('MindFlow');
    await page.getByRole('link').first().click();
    await expect(page).toHaveTitle('Sơ đồ A - MindFlow');
    await launch(page, fileOf('b.json', B));
    await expect(page).toHaveTitle('Sơ đồ B - MindFlow');

    await app.button('Quay lại').click();
    await expect(page.getByRole('link')).toHaveCount(2);
  });

  test('many files lead back to the list', async ({ app, page }) => {
    await app.open(A);
    await launch(page, fileOf('b.json', B), fileOf('c.json', C));
    await expect(app.message).toHaveText('Đã nạp 2 sơ đồ');
    await expect(page).toHaveTitle('MindFlow');
    await expect(page.getByRole('link')).toHaveCount(3);
  });

  test('another version replaces the one that is open', async ({ app, page }) => {
    await app.open(A);
    for (const map of [changed(A, 'Từ file', 9), { ...changed(A, 'Cùng lúc', 9), updatedAt: A.updatedAt }]) {
      await launch(page, fileOf('a.json', map));
      await app.button('Thay thế').click();
      await expect.poll(async () => (await app.stored('a')).root.text).toBe(map.root.text);
      await page.locator('#map').press('Tab'); // The next change builds on it.
      await app.answer('Thêm');
      await expect.poll(async () => (await app.stored('a')).root.children.length).toBe(4);
      expect((await app.stored('a')).root.text).toBe(map.root.text);
      await app.button('Hoàn tác').click();
      await expect.poll(async () => (await app.stored('a')).root.children.length).toBe(3);
    }
  });

  for (const when of ['before', 'while']) {
    test(`lets the user finish what was begun ${when} the file is read`, async ({ app, page }) => {
      await app.open(A);
      const release = await app.holdStore();
      if (when === 'before') await page.keyboard.press('Tab');
      await launch(page, fileOf('b.json', B));
      if (when === 'while') await page.keyboard.press('Tab');
      await release();
      await page.waitForTimeout(300);
      await expect(page).toHaveTitle('Sơ đồ A - MindFlow');
      await app.answer('Ý mới');
      await expect(page).toHaveTitle('Sơ đồ B - MindFlow');
      expect((await app.stored('a')).root.children.at(-1)?.text).toBe('Ý mới');
    });
  }
});

test.describe('on Windows', () => {
  test.beforeEach(({ page }) =>
    page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Win32' })),
  );

  test('tells where MindFlow for Windows has its maps', async ({ app, page, context, browserName }) => {
    await app.openList();
    await page.locator('#load').click();
    const path = page.locator('dialog input');
    await expect(path).toHaveValue('%APPDATA%\\MindFlow\\maps');
    if (browserName !== 'chromium') return; // Others do not let tests use the clipboard.

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await app.button('Sao chép').click();
    await expect(app.button('Đã chép')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('%APPDATA%\\MindFlow\\maps');
  });
});

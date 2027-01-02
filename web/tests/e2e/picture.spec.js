import { readFile } from 'node:fs/promises';
import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

/** @import { Page } from '@playwright/test' */
/** @import { Topic } from '../../app/js/model.js' */

test.describe('the picture of a map', () => {
  test('has texts that can be read, however many topics there are', async ({ app, page }) => {
    const leaves = Array.from({ length: 900 }, (_, i) => topic(`leaf-${i}`, `Chủ đề ${i}`));
    const root = { ...topic('root', 'Lớn'), children: [{ ...topic('branch', 'Nhánh'), children: leaves }] };
    await app.open({ ...sampleMap(), root, links: [] });

    const { scale, darkest } = await page.evaluate(
      async ([bytes, root, layoutScript, textScript]) => {
        const { layOut } = await import(layoutScript);
        const { TextPainter } = await import(textScript);
        const { bounds, boxes } = layOut(root, new TextPainter());
        const picture = await createImageBitmap(
          new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))]),
        );
        const scale = picture.height / bounds.height;

        // The middle of the topic, where its text is.
        const { left, top, width, height } = boxes.at(-1).rect.inflate(-6);
        const canvas = new OffscreenCanvas(Math.ceil(width * scale), Math.ceil(height * scale));
        const context = /** @type {OffscreenCanvasRenderingContext2D} */ (canvas.getContext('2d'));
        context.drawImage(picture, (bounds.left - left) * scale, (bounds.top - top) * scale);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        return { scale, darkest: data.filter((_, i) => i % 4 === 0).reduce((a, b) => Math.min(a, b), 255) };
      },
      /** @type {const} */ ([
        await exportPicture(page),
        root,
        await app.script('layout.js'),
        await app.script('text.js'),
      ]),
    );
    expect(scale).toBeGreaterThan(0.6);
    expect(darkest).toBeLessThan(120);
  });

  test('has room for notes that stick out further than the topics', async ({ app, page }) => {
    // The left side is an edge of the map, with topics that are much narrower than the note between them.
    const leaves = Array.from({ length: 9 }, (_, i) => topic(`leaf-${i}`, `${i}`));
    const root = {
      ...topic('root', 'Gốc'),
      children: [topic('right', 'Phải'), { ...topic('left', 'Trái'), children: leaves }],
    };
    const link = { id: 'link', fromId: 'leaf-0', toId: 'leaf-8', label: 'Một ghi chú dài trên đường nối' };
    await app.open({ ...sampleMap(), root, links: [link] });

    const edgeColors = await page.evaluate(
      async (bytes) => {
        const picture = await createImageBitmap(
          new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))]),
        );
        const { width, height } = picture;
        const canvas = new OffscreenCanvas(width, height);
        const context = /** @type {OffscreenCanvasRenderingContext2D} */ (canvas.getContext('2d'));
        context.drawImage(picture, 0, 0);
        const edges = [
          [0, 0, width, 1],
          [0, 0, 1, height],
          [width - 1, 0, 1, height],
          [0, height - 1, width, 1],
        ].flatMap(([x, y, w, h]) => {
          const { data } = context.getImageData(x, y, w, h);
          return Array.from({ length: w * h }, (_, i) => data.slice(4 * i, 4 * i + 3).join());
        });
        return [...new Set(edges)];
      },
      await exportPicture(page),
    );
    expect(edgeColors).toEqual(['244,246,251']); // Nothing but background.
  });

  test('is made once, however often the button is pressed meanwhile', async ({ app, page }) => {
    await app.open(sampleMap());
    // As if it took long, like for a huge map on a phone.
    await page.evaluate(() => {
      const { toBlob } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.toBlob = function (/** @type {BlobCallback} */ callback) {
        setTimeout(() => toBlob.call(this, callback), 500);
      };
    });
    /** @type {string[]} */
    const downloads = [];
    page.on('download', (download) => downloads.push(download.suggestedFilename()));
    await app.button('Xuất ảnh PNG').dblclick();
    await app.button('Xuất ảnh PNG').click();
    await expect(app.message).toContainText('Đã tải ảnh về máy');
    await page.waitForTimeout(700);
    expect(downloads).toHaveLength(1);

    await app.button('Xuất ảnh PNG').click();
    await app.button('Quay lại').click();
    await expect.poll(() => downloads.length).toBe(2);
    await expect(app.message).toContainText('Đã tải ảnh về máy');
  });

  test('is made once for a double click, even if that takes no time', async ({ app, page }) => {
    await app.open(sampleMap());
    let downloads = 0;
    page.on('download', () => downloads++);
    await app.button('Xuất ảnh PNG').dblclick({ delay: 50 });
    await expect(app.message).toContainText('Đã tải ảnh về máy');
    await page.waitForTimeout(1500); // Chromium can take a second to get round to a picture.
    expect(downloads).toBe(1);
  });
});

/**
 * @param {string} id
 * @param {string} text
 * @returns {Topic}
 */
function topic(id, text) {
  return { id, text, colorIndex: -1, collapsed: false, offsetX: 0, offsetY: 0, children: [], edgeLabel: '' };
}

/** @param {Page} page @returns {Promise<string>} The PNG file of the map that is open, as Base64. */
async function exportPicture(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+e')]);
  return (await readFile(await download.path())).toString('base64');
}

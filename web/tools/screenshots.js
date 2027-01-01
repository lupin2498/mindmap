/* Takes the pictures that browsers show when they offer to install the app. Only needed when its look changes. */

import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';
import { newId, newMap, newTopic } from '../app/js/model.js';
import { BASE, serve } from './serve.js';

/** @import { BrowserContextOptions } from '@playwright/test' */
/** @import { MindMap, Topic } from '../app/js/model.js' */

const APP = new URL('../app/', import.meta.url);
const PORT = 8124;

/** @param {string} text @param {(string | Topic)[]} children @returns {Topic} */
const branch = (text, children) => ({
  ...newTopic(text),
  children: children.map((child) => (typeof child === 'string' ? newTopic(child) : child)),
});

const bus = { ...newTopic('Xe giường nằm'), edgeLabel: 'tối T6' };
const food = branch('Ăn uống', ['Lẩu gà lá é', 'Bánh tráng nướng', 'Chợ đêm']);
const luggage = { ...branch('Đồ mang theo', ['Áo ấm', 'Sạc dự phòng', 'Kem chống nắng']), collapsed: true };
/** @type {MindMap} */
const MAP = {
  ...newMap('Du lịch Đà Lạt', ''),
  root: branch('Đà Lạt\n3 ngày 2 đêm', [
    branch('Địa điểm', ['Hồ Tuyền Lâm', 'Thác Datanla', 'Đồi chè Cầu Đất', 'Quảng trường Lâm Viên']),
    food,
    branch('Đi lại', [bus, 'Thuê xe máy']),
    branch('Chi phí', ['Vé xe: 600k', 'Khách sạn: 1,2 triệu', 'Ăn chơi: 1,5 triệu']),
    luggage,
  ]),
  links: [{ id: newId(), fromId: luggage.id, toId: bus.id, label: 'xếp lên xe' }],
};

const server = serve(fileURLToPath(APP), PORT);
const browser = await chromium.launch();
await take('computer.png', { viewport: { width: 1280, height: 800 } }, 1);
// All of the map would be too small to read on a phone.
await take(
  'phone.png',
  { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
  1.9,
);
await browser.close();
server.close();

/**
 * @param {string} name
 * @param {BrowserContextOptions} device
 * @param {number} zoom
 */
async function take(name, device, zoom) {
  const page = await browser.newPage({ ...device, locale: 'vi-VN' });
  await page.goto(`http://localhost:${PORT}${BASE}`);
  await page.evaluate(async (map) => {
    const { MapStore } = await import(/** @type {string} */ ('./js/store.js'));
    await new MapStore().put(map);
  }, MAP);
  await page.getByRole('link').click();
  await page.locator('#map-title', { hasText: MAP.title }).waitFor();
  const { x, y } = await page.evaluate(async ([factor, id]) => {
    const { editor } = await import(/** @type {string} */ ('./js/main.js'));
    editor.view.zoomBy(factor);
    return editor.view.screenRectOf(id).center;
  }, /** @type {const} */ ([zoom, food.id]));
  await page.mouse.click(x, y);
  await page.mouse.move(0, 0);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.screenshot({ path: fileURLToPath(new URL(`screenshots/${name}`, APP)) });
  await page.close();
}

import { test as base, expect } from '@playwright/test';
import { findTopic } from '../../app/js/model.js';

export { expect };

/** @import { Page } from '@playwright/test' */
/** @import { MindMap } from '../../app/js/model.js' */

/** Drives the app in one browser window. */
export class App {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    /** @type {string[]} */
    this.errors = [];
    page.on('pageerror', (error) => this.errors.push(String(error.stack)));
    page.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text());
    });
  }

  /** Opens the list with these maps in it. @param {readonly MindMap[]} maps */
  async openList(...maps) {
    await this.page.goto('./');
    await this.page.evaluate(async (list) => {
      const { MapStore } = await import(/** @type {string} */ ('./js/store.js'));
      const store = new MapStore();
      for (const map of list) await store.put(map);
    }, maps);
    if (maps.length > 0) await expect(this.page.locator('.card a')).toHaveCount(maps.length);
  }

  /** @param {MindMap} map */
  async open(map) {
    await this.openList(map);
    await this.page.locator('.card a').click();
    await expect(this.page.locator('#map-title')).toHaveText(map.title);
  }

  /** The map as it is stored now. @param {string} id @returns {Promise<MindMap>} */
  stored(id) {
    return this.page.evaluate(async (mapId) => {
      const { MapStore } = await import(/** @type {string} */ ('./js/store.js'));
      return new MapStore().load(mapId);
    }, id);
  }

  /** Waits until the topic is stored with these values. @param {string} id @param {Record<string, unknown>} values */
  async expectTopic(id, values) {
    await expect.poll(async () => findTopic((await this.stored('sample-id')).root, id)).toMatchObject(values);
  }

  /** Waits until the topic has these children, by id. @param {string} id @param {string[]} children */
  async expectChildren(id, children) {
    await expect
      .poll(async () =>
        findTopic((await this.stored('sample-id')).root, id)?.children.map((child) => child.text),
      )
      .toEqual(children);
  }

  /** Where a topic is in the window. @param {string} topicId */
  async rectOf(topicId) {
    const rect = await this.page.evaluate(async (id) => {
      const { editor } = await import(/** @type {string} */ ('./js/main.js'));
      const { left, top, width, height } = editor.view.screenRectOf(id) ?? {};
      return { left, top, right: left + width, bottom: top + height };
    }, topicId);
    expect(rect.left, `"${topicId}" should be on the map`).toEqual(expect.any(Number));
    return rect;
  }

  /** The middle of a topic in the window. @param {string} topicId */
  async positionOf(topicId) {
    const { left, top, right, bottom } = await this.rectOf(topicId);
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  }

  /** What is selected, how far the map is zoomed, and so on. */
  state() {
    return this.page.evaluate(async () => {
      const { editor } = await import(/** @type {string} */ ('./js/main.js'));
      const { topicId, linkId, isLinking, zoom } = editor.view;
      return { topicId, linkId, isLinking, zoom };
    });
  }

  /** @param {string} topicId @param {Parameters<Page['mouse']['click']>[2]} [options] */
  async click(topicId, options) {
    const { x, y } = await this.positionOf(topicId);
    await this.page.mouse.click(x, y, options);
  }

  /**
   * Presses the mouse on one point and lets it go on another.
   * @param {{ x: number, y: number }} from
   * @param {{ x: number, y: number }} to
   */
  async drag(from, to) {
    const { mouse } = this.page;
    await mouse.move(from.x, from.y);
    await mouse.down();
    await mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 });
    await mouse.move(to.x, to.y, { steps: 3 });
    await mouse.up();
  }

  /** Types into the open dialog and accepts it. @param {string} text */
  async answer(text) {
    const box = this.page.locator('dialog input, dialog textarea');
    await expect(box).toBeFocused();
    await box.fill(text);
    await this.page.locator('dialog .primary-button').click();
    await expect(this.page.locator('dialog')).toHaveCount(0);
  }

  /** @param {string} name */
  button(name) {
    return this.page.getByRole('button', { name, exact: true });
  }

  /** @param {string} name */
  menuItem(name) {
    return this.page.getByRole('menuitem', { name });
  }

  get message() {
    return this.page.locator('#message.shown');
  }
}

/** Every test fails if the app reports an error, such as something that the security policy blocks. */
export const test = base.extend(
  /** @type {import('@playwright/test').Fixtures<{ app: App }, {}, import('@playwright/test').PlaywrightTestArgs>} */ ({
    app: async ({ page }, use) => {
      const app = new App(page);
      await use(app);
      expect(app.errors).toEqual([]);
    },
  }),
);

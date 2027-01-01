import { test as base, expect } from '@playwright/test';
import { findTopic } from '../../app/js/model.js';
import { sampleMap } from '../unit/maps.js';

export { expect };

/** @import { FileChooser, Page } from '@playwright/test' */
/** @import { MindMap } from '../../app/js/model.js' */

/**
 * @param {string} id
 * @param {string} title
 * @param {number} age In minutes.
 * @returns {MindMap}
 */
export const agedMap = (id, title, age) => ({
  ...sampleMap(),
  id,
  title,
  updatedAt: Date.now() - age * 60_000,
});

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

  /** The address of one of the app's scripts, which are in a folder named after the version. @param {string} name */
  script(name) {
    return this.page
      .locator('script[type="module"]')
      .evaluate((main, file) => new URL(file, /** @type {HTMLScriptElement} */ (main).src).href, name);
  }

  /** Stores maps like another window would. @param {MindMap[]} maps */
  async put(...maps) {
    await this.page.evaluate(
      async ([script, list]) => {
        const { MapStore } = await import(script);
        const store = new MapStore();
        for (const map of list) await store.put(map);
      },
      /** @type {const} */ ([await this.script('store.js'), maps]),
    );
  }

  /** Opens the list with these maps in it. @param {MindMap[]} maps */
  async openList(...maps) {
    await this.page.goto('./');
    await this.put(...maps);
    if (maps.length > 0) await expect(this.page.locator('.card a')).toHaveCount(maps.length);
  }

  /** @param {MindMap} map */
  async open(map) {
    await this.openList(map);
    await this.page.locator('.card a').click();
    await expect(this.page.locator('#map-title')).toHaveText(map.title);
  }

  /** The map as it is stored now. @param {string} id @returns {Promise<MindMap>} */
  async stored(id) {
    return this.page.evaluate(
      async ([script, mapId]) => {
        const { MapStore } = await import(script);
        return new MapStore().load(mapId);
      },
      /** @type {const} */ ([await this.script('store.js'), id]),
    );
  }

  /** Lets the page hear late that its next change is stored, as on a busy device. */
  async delayNextSaved() {
    await this.page.evaluate(() => {
      const { set } = /** @type {PropertyDescriptor} */ (
        Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')
      );
      let isFirst = true;
      Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
        set(listener) {
          const delay = isFirst ? 600 : 0;
          isFirst = false;
          set?.call(this, () => setTimeout(listener, delay));
        },
      });
    });
  }

  /**
   * Makes the app wait for the stored maps, like on a busy device: what it asks for from now on has its turn
   * after `release`, in the same order.
   * @returns {Promise<() => Promise<void>>} `release`
   */
  async holdStore() {
    const hold = await this.page.evaluateHandle(async () => {
      /** @type {IDBDatabase} */
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('mindflow');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction('maps', 'readwrite');
      const done = new Promise((resolve) => (transaction.oncomplete = resolve));
      let isHeld = true;
      // A transaction lasts for as long as there are requests in it.
      const keepOpen = () => {
        if (isHeld) transaction.objectStore('maps').count().onsuccess = keepOpen;
      };
      keepOpen();
      return {
        async release() {
          isHeld = false;
          await done;
          database.close();
        },
      };
    });
    return () => hold.evaluate(({ release }) => release());
  }

  /** Whether the browser would ask before it closes the window. */
  async asksBeforeClosing() {
    return this.page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));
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

  /** Where a topic is in the window, as soon as its map is open. @param {string} topicId */
  async rectOf(topicId) {
    const script = await this.script('main.js');
    const rectOf = () =>
      this.page.evaluate(async ([script, id]) => {
        const { editor } = await import(script);
        const { left, top, width, height } = editor.view.screenRectOf(id) ?? {};
        return { left, top, right: left + width, bottom: top + height };
      }, /** @type {const} */ ([script, topicId]));
    await expect
      .poll(async () => (await rectOf()).left, { message: `"${topicId}" should be on the map` })
      .toEqual(expect.any(Number));
    return rectOf();
  }

  /** The middle of a topic in the window. @param {string} topicId */
  async positionOf(topicId) {
    const { left, top, right, bottom } = await this.rectOf(topicId);
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  }

  /** What is selected, how far the map is zoomed, and so on. */
  async state() {
    return this.page.evaluate(
      async (script) => {
        const { editor } = await import(script);
        const { topicId, linkId, isLinking, zoom } = editor.view;
        return { topicId, linkId, isLinking, zoom };
      },
      await this.script('main.js'),
    );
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

  /** Chooses files to load. @param {Parameters<FileChooser['setFiles']>[0]} files */
  async chooseFiles(files) {
    await this.page.locator('#load').click();
    await this.#pick('Chọn file', files);
  }

  /** Chooses a folder to load. @param {string} path */
  async chooseFolder(path) {
    await this.page.locator('#load').click();
    await this.#pick('Chọn thư mục', path);
  }

  /** @param {string} button @param {Parameters<FileChooser['setFiles']>[0]} files */
  async #pick(button, files) {
    const chooser = this.page.waitForEvent('filechooser');
    await this.button(button).click();
    const isDone = (await chooser).setFiles(files);
    // For a folder, Playwright waits for an event that it sometimes misses in WebKit.
    if (typeof files === 'string') isDone.catch(() => {});
    else await isDone;
  }

  /** Drops files onto the page. @param {...{ name: string, text: string }} files */
  async drop(...files) {
    await this.page.evaluate((list) => {
      const dataTransfer = new DataTransfer();
      for (const { name, text } of list) dataTransfer.items.add(new File([text], name));
      const options = { dataTransfer, bubbles: true, cancelable: true };
      for (const type of ['dragover', 'drop']) document.body.dispatchEvent(new DragEvent(type, options));
    }, files);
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

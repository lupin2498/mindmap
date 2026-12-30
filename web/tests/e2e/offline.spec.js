import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from '../../tools/build.js';
import { BASE, serve } from '../../tools/serve.js';
import { sampleMap } from '../unit/maps.js';
import { App, expect, test as base } from './app.js';

/** @import { Server } from 'node:http' */
/** @import { Browser, Page } from '@playwright/test' */

const APP = fileURLToPath(new URL('../../app', import.meta.url));

/** A site of its own, which can go down and change. */
class Site {
  folder = mkdtempSync(join(tmpdir(), 'mindflow-'));
  #app = join(this.folder, 'app');
  #dist = join(this.folder, 'dist');
  /** @type {Server | null} */
  #server = null;
  port = 0;

  constructor() {
    cpSync(APP, this.#app, { recursive: true });
    build(this.#dist, this.#app);
  }

  get url() {
    return `http://localhost:${this.port}${BASE}`;
  }

  async start() {
    this.#server = serve(this.#dist, this.port);
    await new Promise((resolve) => this.#server?.once('listening', resolve));
    this.port = /** @type {import('node:net').AddressInfo} */ (this.#server.address()).port;
  }

  stop() {
    this.#server?.close();
    this.#server?.closeAllConnections();
  }

  /** Puts a version online that has another heading. @param {string} heading */
  release(heading) {
    const file = join(this.#app, 'js/i18n.js');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/'(Sơ đồ của tôi|Bản \d)'/, `'${heading}'`));
    build(this.#dist, this.#app);
  }
}

const test = base.extend(
  /** @type {import('@playwright/test').Fixtures<{ site: Site }, {}, {}>} */ ({
    site: async ({}, use) => {
      const site = new Site();
      await site.start();
      await use(site);
      site.stop();
      // On Windows, browsers let go of their files a little later than they close.
      rmSync(site.folder, { recursive: true, maxRetries: 20 });
    },
  }),
);

/** Waits until the service worker has everything. @param {Page} page */
const isKept = (page) => page.evaluate(async () => void (await navigator.serviceWorker.ready));

/** @param {Page} page */
const lookForUpdate = (page) =>
  page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()));

test('opens without a network and keeps working', async ({ site, page }) => {
  const app = new App(page);
  await page.goto(site.url);
  await isKept(page);
  site.stop();

  await page.reload();
  await expect(page.getByText('Chưa có sơ đồ nào.')).toBeVisible();
  await app.button('Sơ đồ tư duy mới').click();
  await app.answer('Không mạng');
  await expect(page).toHaveTitle('Không mạng - MindFlow');

  await page.goto('about:blank');
  await page.goto(`${site.url}?source=shortcut`);
  await expect(page.getByRole('link')).toHaveText('Không mạng1 chủ đề · vừa xong');
  await expect(page.locator('.toolbar').first()).toHaveCSS('background-color', 'rgb(76, 110, 245)');
});

test('offers a new version and moves on to it', async ({ site, page }) => {
  await page.goto(site.url);
  await isKept(page);
  await expect(page.getByRole('heading')).toHaveText('Sơ đồ của tôi');
  const message = page.locator('#message.shown');
  await expect(message).toHaveCount(0);

  site.release('Bản 2');
  await page.reload();
  await expect(page.getByRole('heading')).toHaveText('Sơ đồ của tôi');
  await expect(message).toContainText('Đã có bản mới');
  await page.getByRole('button', { name: 'Cập nhật' }).click();
  await expect(page.getByRole('heading')).toHaveText('Bản 2');
  await expect(message).toHaveCount(0);
  expect(await page.evaluate(() => caches.keys())).toHaveLength(1);
});

test('does not interrupt work on a map to offer a new version', async ({ site, page }) => {
  const app = new App(page);
  await page.goto(site.url);
  await isKept(page);
  await app.button('Sơ đồ tư duy mới').click();
  await app.answer('Đang làm');
  await expect(page).toHaveTitle('Đang làm - MindFlow');

  site.release('Bản 2');
  await lookForUpdate(page);
  await expect
    .poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting)))
    .toBe(true);
  await expect(app.message).toHaveCount(0);
  await app.button('Quay lại').click();
  await expect(app.message).toContainText('Đã có bản mới');
});

test('leaves the files of other sites alone', async ({ site, page }) => {
  await page.goto(site.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await caches.open('other-site');
    await caches.open('mindflow-old');
  });
  site.release('Bản 2');
  await page.reload();
  await page.getByRole('button', { name: 'Cập nhật' }).click();
  await expect(page.getByRole('heading')).toHaveText('Bản 2');
  const names = await page.evaluate(() => caches.keys());
  expect(names).toHaveLength(2);
  expect(names).toContain('other-site');
});

test('a half finished release never gets installed', async ({ site, page }) => {
  await page.goto(site.url);
  await isKept(page);
  site.release('Bản 2');
  const file = join(site.folder, 'dist/index.html');
  const content = readFileSync(file);
  writeFileSync(file, 'Something else');
  await lookForUpdate(page).catch(() => {});
  await page.reload();
  await expect(page.getByRole('heading')).toHaveText('Sơ đồ của tôi');
  await expect(page.locator('#message.shown')).toHaveCount(0);

  writeFileSync(file, content);
  await lookForUpdate(page);
  await expect(page.locator('#message.shown')).toContainText('Đã có bản mới');
});

test('installs and opens in a window of its own', async ({ site, browserName, channel }) => {
  test.skip(browserName !== 'chromium', 'Only Chrome and Edge let tests install an app.');
  // The windows of the other tests count as private ones, which never install anything.
  const context = await chromium.launchPersistentContext(join(site.folder, 'profile'), {
    channel: channel ?? 'chromium',
    // Without a screen, Edge on Windows does install apps but never opens them.
    headless: process.platform !== 'win32',
    args: ['--bypass-app-banner-engagement-checks', '--enable-devtools-pwa-handler'],
  });
  try {
    const [page] = context.pages();
    await page.goto(site.url);
    await expect(page.locator('#install-offer')).toBeVisible();
    const { errors } = await (await context.newCDPSession(page)).send('Page.getAppManifest');
    expect(errors).toEqual([]);

    const session = await /** @type {Browser} */ (context.browser()).newBrowserCDPSession();
    const app = { manifestId: site.url };
    await session.send('PWA.install', { ...app, installUrlOrBundleUrl: site.url });
    await session.send('PWA.changeAppUserSettings', { ...app, displayMode: 'standalone' });
    const [window] = await Promise.all([context.waitForEvent('page'), session.send('PWA.launch', app)]);
    await expect(window.locator('#empty-hint')).toBeVisible();
    expect(await window.evaluate(() => matchMedia('(display-mode: standalone)').matches)).toBe(true);
    await expect(window.locator('#install-offer')).toBeHidden();
  } finally {
    await context.close();
  }
});

test('the pictures in the manifest have the sizes that it tells', async ({ site, page }) => {
  await page.goto(site.url);
  const manifest = JSON.parse(readFileSync(join(site.folder, 'dist/manifest.webmanifest'), 'utf8'));
  for (const { src, sizes } of [...manifest.icons, ...manifest.screenshots]) {
    const size = await page.evaluate(async (path) => {
      const picture = await createImageBitmap(await (await fetch(path)).blob());
      return `${picture.width}x${picture.height}`;
    }, src);
    expect(size, src).toBe(sizes);
  }
});

test('opens a stored map after a new version', async ({ site, page }) => {
  const app = new App(page);
  await page.goto(site.url);
  await isKept(page);
  await app.put(sampleMap());
  site.release('Bản 2');
  await page.reload();
  await page.getByRole('button', { name: 'Cập nhật' }).click();
  await expect(page.getByRole('heading')).toHaveText('Bản 2');
  await page.getByRole('link').click();
  await expect(page).toHaveTitle('Sample - MindFlow');
  expect(await app.stored('sample-id')).toEqual(sampleMap());
});

for (let part = 1; part <= 5; part++) {
  test(`what happens on the first visit ${part}`, async ({ site, browser }) => {
    test.setTimeout(100_000);
    /** @type {Map<string, number>} */
    const seen = new Map();
    const end = Date.now() + 45_000;
    for (let i = 0; i < 60 && Date.now() < end; i++) {
      const context = await browser.newContext({ locale: 'vi-VN' });
      const page = await context.newPage();
      await page.addInitScript(() => {
        const { serviceWorker } = navigator;
        const all = /** @type {any} */ (window);
        all.trace = [];
        const note = (/** @type {string} */ what) => {
          const { installing, waiting, active } = all.registration ?? {};
          const states = [installing, waiting, active, serviceWorker.controller].map((w) => w?.state ?? '-');
          all.trace.push(`${what} ${states.join('/')}${waiting && waiting === active ? ' same' : ''}`);
        };
        const register = serviceWorker.register.bind(serviceWorker);
        serviceWorker.register = async (url) => {
          all.registration = await register(url);
          note('registered');
          all.registration.addEventListener('updatefound', () => {
            note('found');
            const worker = all.registration.installing;
            worker?.addEventListener('statechange', () => note(`is ${worker.state}`));
          });
          return all.registration;
        };
        serviceWorker.addEventListener('controllerchange', () => note('controller'));
        setTimeout(() => note('end'), 700);
      });
      await page.goto(site.url);
      await isKept(page);
      await page.waitForTimeout(700);
      const result = await page.evaluate(() => {
        const message = document.querySelector('#message.shown')?.textContent?.replace(/\s+/g, ' ').trim();
        return `${message ? `MESSAGE "${message}" ` : ''}${/** @type {any} */ (window).trace.join(' > ')}`;
      });
      seen.set(result, (seen.get(result) ?? 0) + 1);
      await context.close();
    }
    const lines = [...seen].sort(
      ([a, m], [b, n]) => Number(b.startsWith('M')) - Number(a.startsWith('M')) || n - m,
    );
    for (const [trace, count] of lines.slice(0, 2)) console.log(`\n::notice::x${count} ${trace}`);
  });
}

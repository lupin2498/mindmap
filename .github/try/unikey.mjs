// Types Vietnamese with the real UniKey, with and without a text box.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { argv, exit } from 'node:process';
import { chromium } from '../../web/node_modules/@playwright/test/index.mjs';
import { serve } from '../../web/tools/serve.js';

const [, , channel] = argv;
const lines = [];
const log = (text) => (console.log(text), lines.push(text));
const hands = (...args) => {
  const options = { encoding: 'utf8', timeout: 60_000 };
  const file = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '../.github/try/keys.ps1'];
  return execFileSync('powershell', [...file, ...args], options).trim();
};

const server = serve('dist', 8123);
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'try-')), {
  channel,
  headless: false,
  locale: 'vi-VN',
  viewport: null,
  args: ['--window-position=20,20', '--window-size=1000,700'],
});
try {
  const page = context.pages()[0];
  await page.addInitScript(() => {
    window.keys = [];
    addEventListener('keydown', (e) => window.keys.push(`${e.key}(${e.code || '-'},${e.keyCode})`), true);
  });
  await page.goto('http://localhost:8123/mindmap/');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const answer = async (text) => {
    await page.locator('dialog input, dialog textarea').fill(text);
    await page.locator('dialog .primary-button').click();
    await page.locator('dialog').waitFor({ state: 'detached' });
  };
  const topics = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const request = indexedDB.open('mindflow');
          request.onsuccess = () => {
            request.result.transaction('maps').objectStore('maps').getAll().onsuccess = ({ target }) => {
              request.result.close();
              resolve(target.result[0].root.children.map(({ text }) => text).join(', '));
            };
          };
        }),
    );
  const selected = () => page.locator('#selection').textContent();
  const keys = () => page.evaluate(() => window.keys.splice(0).join(' '));

  await button('Sơ đồ tư duy mới').click();
  await answer('Thử UniKey');
  await page.waitForFunction(() => document.title.startsWith('Thử UniKey'));
  await page.keyboard.press('Tab');
  await answer('Một');
  await page.keyboard.press('Enter');
  await answer('Hai');
  // Where "Hai" is on the screen.
  const at = await page.evaluate(async () => {
    const { editor } = await import(document.querySelector('script[type="module"]').src);
    const { left, top, width, height } = editor.view.screenRectOf(editor.view.topicId);
    const [x, y] = [screenX + (outerWidth - innerWidth) / 2 + left + width / 2, screenY + outerHeight - innerHeight + top + height / 2];
    return [Math.round(x), Math.round(y - (outerWidth - innerWidth) / 2)];
  });
  log(`"Hai" is at ${at}; ${hands('-X', String(at[0]), '-Y', String(at[1]))}; selected: ${await selected()}`);
  await keys();

  // First in a text box, to see that UniKey is on.
  for (const text of ['\\tdduwowngf', '^']) {
    if (text === '^') hands('-Text', '^');
    await page.keyboard.press('Tab');
    hands('-Text', 'dduwowngf');
    const value = await page.locator('dialog textarea').inputValue();
    log(`text box: "${value}" from ${await keys()}`);
    if (value === 'dduwowngf') {
      await page.keyboard.press('Escape');
      continue; // Once more after Ctrl+Shift, which turns it on.
    }
    hands('-Text', '\\n');
    await page.locator('dialog').waitFor({ state: 'detached' });
    break;
  }
  log(`topics below: ${await topics()}; selected: ${await selected()}`);
  await page.keyboard.press('ArrowLeft');

  for (const text of ['aa', 'aas', 'dduwowngf', 'nghieengf', 'toois']) {
    hands('-X', String(at[0]), '-Y', String(at[1]));
    const before = `${await topics()} / ${await selected()}`;
    await keys();
    hands('-Text', text);
    await page.waitForTimeout(500);
    const after = `${await topics()} / ${await selected()}`;
    const dialogs = await page.locator('dialog').count();
    const isKept = after === before && dialogs === 0;
    log(`${isKept ? 'kept' : 'LOST'} with "${text}": ${before} -> ${after}, dialogs ${dialogs}; ${await keys()}`);
    if (dialogs > 0) await page.keyboard.press('Escape');
  }
} catch (error) {
  log(`ERROR ${error.stack}`);
} finally {
  const text = lines.join('\n').replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A');
  console.log(`::notice title=UniKey web ${channel}::${text.slice(0, 60_000)}`);
  setTimeout(() => exit(0), 5000);
  await context.close();
  server.close();
  exit(0);
}

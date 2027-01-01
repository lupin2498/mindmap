// Loads the maps of MindFlow for Windows with the browser's real dialogs, like the app tells the user to.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { argv, env, exit } from 'node:process';
import { chromium } from '../../web/node_modules/@playwright/test/index.mjs';
import { sampleMap } from '../../web/tests/unit/maps.js';
import { serve } from '../../web/tools/serve.js';

const channel = argv[2];
const lines = [];
const log = (text) => (console.log(text), lines.push(text));
const ps = (...args) =>
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '../.github/try/dialog.ps1', ...args], {
    encoding: 'utf8',
    timeout: 60_000,
  }).trimEnd();
const step = (...args) => {
  try {
    log(ps(...args));
  } catch (error) {
    log(`FAILED ${args}: ${error.message}`);
  }
};

const folder = join(env.APPDATA, 'MindFlow', 'maps');
mkdirSync(folder, { recursive: true });
for (const [id, title] of Object.entries({ a: 'Kế hoạch', b: 'Ý tưởng', c: 'Việc nhà' })) {
  writeFileSync(join(folder, `${id}.json`), JSON.stringify({ ...sampleMap(), id, title }));
}
writeFileSync(join(folder, 'a.json.tmp'), 'half');
writeFileSync(join(env.APPDATA, 'MindFlow', 'settings.json'), '{"language":"vi"}');

const server = serve('dist', 8123);
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'try-')), {
  channel,
  headless: false,
  locale: 'vi-VN',
  viewport: { width: 900, height: 560 },
});
try {
  const page = context.pages()[0];
  await page.goto('http://localhost:8123/mindmap/');
  log(`${channel} ${context.browser()?.version() ?? ''} ${await page.evaluate(() => navigator.userAgent)}`);
  await page.locator('#load').click();
  log(`hint: ${await page.locator('dialog').innerText()}`.replaceAll('\n', ' | '));
  await page.getByRole('button', { name: 'Sao chép' }).click();
  await page.waitForTimeout(500);
  log(`button: ${await page.locator('.copy-box button').innerText()}`);
  log(`clipboard: ${execFileSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard'], { encoding: 'utf8' }).trim()}`);
  await page.getByRole('button', { name: 'Chọn thư mục' }).click({ noWaitAfter: true });
  await page.waitForTimeout(3000);
  log('opened:');
  step();
  step('-Keys', '^v');
  step('-Keys', '{ENTER}');
  const message = async () => (await page.locator('#message').innerText()).trim() || '(no message)';
  if (!/#32770/.test(lines.at(-1))) log('The folder dialog is closed.');
  else {
    step('-Keys', '{ENTER}');
  }
  step('-Button', 'Upload');
  await page.waitForTimeout(1500);
  log(`message: ${await message()}`);
  log(`maps: ${(await page.getByRole('link').allInnerTexts()).join(' ; ').replaceAll('\n', ' ')}`);
} catch (error) {
  log(`ERROR ${error.stack}`);
} finally {
  const text = lines.join('\n').replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A');
  console.log(`::notice title=dialog ${channel}::${text.slice(0, 60_000)}`);
  setTimeout(() => exit(0), 5000);
  await context.close();
  server.close();
  exit(0);
}

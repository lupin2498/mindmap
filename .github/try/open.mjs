// Opens files with the installed app, first through the browser's tools, then the way Windows does it.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { argv, exit } from 'node:process';
import { chromium } from '../../web/node_modules/@playwright/test/index.mjs';
import { sampleMap } from '../../web/tests/unit/maps.js';
import { serve } from '../../web/tools/serve.js';

const [, , channel, mode] = argv;
const lines = [];
const log = (text) => (console.log(text), lines.push(text));
const ps = (...args) => {
  try {
    const options = { encoding: 'utf8', timeout: 60_000 };
    log(execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '../.github/try/open.ps1', ...args], options).trimEnd());
  } catch (error) {
    log(`FAILED ${args}: ${error.message}`);
  }
};
const folder = mkdtempSync(join(tmpdir(), 'files-'));
const fileOf = (name, title) => {
  const path = join(folder, name);
  writeFileSync(path, JSON.stringify({ ...sampleMap(), id: title.toLowerCase().replace(/\W/g, ''), title }));
  return path;
};

const server = serve('dist', 8123);
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'try-')), {
  channel,
  headless: mode === 'headless',
  locale: 'vi-VN',
  args: ['--bypass-app-banner-engagement-checks', '--enable-devtools-pwa-handler'],
});
const titles = async () => (await Promise.all(context.pages().map((page) => page.title()))).join(' | ');
try {
  const page = context.pages()[0];
  const url = 'http://localhost:8123/mindmap/';
  await page.goto(url);
  await page.waitForTimeout(1000);
  const session = await context.browser().newBrowserCDPSession();
  const app = { manifestId: url };
  const send = async (method, params) => {
    try {
      const result = await session.send(method, params);
      log(`${method} ${JSON.stringify(params.files ?? '')}: ${JSON.stringify(result)}`);
    } catch (error) {
      log(`${method} ${JSON.stringify(params.files ?? '')} FAILED: ${error.message}`);
    }
    await page.waitForTimeout(2000);
    log(`  pages: ${await titles()}`);
  };
  await send('PWA.install', { ...app, installUrlOrBundleUrl: url });
  await send('PWA.changeAppUserSettings', { ...app, displayMode: 'standalone' });
  await send('PWA.getOsAppState', app);
  await send('PWA.launchFilesInApp', { ...app, files: [fileOf('plain.json', 'Plain')] });
  await send('PWA.launchFilesInApp', { ...app, files: [fileOf('Kế hoạch.json', 'Ke hoach')] });
  await send('PWA.launch', app);
  await send('PWA.launchFilesInApp', { ...app, files: [fileOf('open.json', 'Open')] });
  if (mode !== 'headless') {
    ps('-File', fileOf('windows.json', 'Windows'));
    log(`  pages: ${await titles()}`);
    for (const button of ['Open', 'Allow']) ps('-Press', button);
    await page.waitForTimeout(1500);
    log(`  pages: ${await titles()}`);
  }
} catch (error) {
  log(`ERROR ${error.stack}`);
} finally {
  const text = lines.join('\n').replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A');
  console.log(`::notice title=open ${channel} ${mode}::${text.slice(0, 60_000)}`);
  setTimeout(() => exit(0), 5000);
  await context.close();
  server.close();
  exit(0);
}

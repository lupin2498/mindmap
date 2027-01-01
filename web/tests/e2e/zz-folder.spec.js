/* Temporary: whether the app hears of a folder when Playwright does not. */
// @ts-nocheck
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agedMap, expect, test } from './app.js';

test('folder events', async ({ app, page }) => {
  test.setTimeout(150_000);
  const folder = mkdtempSync(join(tmpdir(), 'mindflow-'));
  mkdirSync(join(folder, 'sub/2026'), { recursive: true });
  writeFileSync(join(folder, 'a.json'), JSON.stringify(agedMap('a', 'A', 1)));
  writeFileSync(join(folder, 'b.JSON'), JSON.stringify(agedMap('b', 'B', 2)));
  writeFileSync(join(folder, 'sub/2026/c.json'), JSON.stringify(agedMap('c', 'C', 3)));
  await app.openList();
  const counts = {};
  for (let i = 0; i < 60; i++) {
    await page.evaluate(() => {
      const input = document.querySelector('#file-picker');
      window.seen = [];
      for (const type of ['input', 'change', 'cancel']) {
        input.addEventListener(type, () => window.seen.push(`${type} ${input.files.length}`), { once: true });
      }
    });
    await page.locator('#load').click();
    const chooser = page.waitForEvent('filechooser');
    await app.button('Chọn thư mục').click();
    const done = (await chooser).setFiles(folder).then(
      () => 'done',
      () => 'failed',
    );
    const outcome = await Promise.race([done, page.waitForTimeout(1200).then(() => 'hung')]);
    const seen = await page.evaluate(() => window.seen.join(', '));
    const shown = await app.message.textContent({ timeout: 2000 }).catch(() => 'nothing');
    const key = `${outcome} | ${seen} | ${shown.trim().split('\n')[0]}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  console.log(`::notice title=Folder events::${Object.entries(counts).map(([key, n]) => `${n}x ${key}`).join('%0A')}`);
  rmSync(folder, { recursive: true });
  await expect(page.locator('li.card')).toHaveCount(3);
});

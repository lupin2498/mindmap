/* Draws the PNG icons from app/icons/icon.svg. Only needed when that changes. */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const FOLDER = new URL('../app/icons/', import.meta.url);
const svg = readFileSync(new URL('icon.svg', FOLDER), 'utf8');

/** With a background beyond the borders, for systems that cut icons into a shape of their own. */
const full = svg.replace('x="18" y="18" width="72" height="72" rx="16"', 'width="108" height="108"');

const browser = await chromium.launch();
await draw('icon-192.png', 192, svg);
await draw('icon-512.png', 512, svg);
await draw('apple-touch-icon.png', 180, full);
// Android may cut off a tenth on each side and the corners, so the drawing gets smaller.
await draw('icon-maskable-512.png', 512, full.replace('viewBox="18 18 72 72"', 'viewBox="4 4 100 100"'));
await browser.close();

/**
 * @param {string} name
 * @param {number} size
 * @param {string} content
 */
async function draw(name, size, content) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${content}`);
  await page.screenshot({ path: fileURLToPath(new URL(name, FOLDER)), omitBackground: true });
  await page.close();
}

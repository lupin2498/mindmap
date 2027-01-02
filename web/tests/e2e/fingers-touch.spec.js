import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

/** @import { CDPSession } from '@playwright/test' */

/** @typedef {{ x: number, y: number }} Point */

test.describe('a finger that is down', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chrome lets tests move several fingers.');

  /** @type {CDPSession} */
  let session;
  test.beforeEach(async ({ page }) => {
    session = await page.context().newCDPSession(page);
  });

  /**
   * Puts down, moves and lifts fingers until just these are down.
   * @param {...(Point | null)} fingers Null for one that is not.
   */
  const fingers = (...fingers) => {
    const touchPoints = fingers.flatMap((at, id) =>
      at ? { x: Math.round(at.x), y: Math.round(at.y), id } : [],
    );
    const type = touchPoints.length > 0 ? 'touchMove' : 'touchEnd';
    return session.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  /** @param {Point} at */
  const put = (at) =>
    session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: Math.round(at.x), y: Math.round(at.y), id: 0 }],
    });

  test('does nothing more after going back to the list', async ({ app, page }) => {
    await app.openList(sampleMap());
    await page.getByRole('link').tap();
    await put(await app.positionOf('b'));
    await page.waitForTimeout(600);
    await page.goBack();
    await expect(page.locator('#list-page')).toBeVisible();
    await fingers();
    await page.waitForTimeout(300);
    await expect(page.locator('dialog')).toHaveCount(0);

    await page.getByRole('link').tap();
    await expect(page.locator('#editor-page')).toBeVisible();
    await expect(page.locator('dialog')).toHaveCount(0);
  });

  test('is forgotten once it is up, even if a dialog has opened meanwhile', async ({ app, page }) => {
    await app.open(sampleMap());
    const b = await app.positionOf('b');
    await page.touchscreen.tap(b.x, b.y);
    await put({ x: 40, y: 400 });
    await page.keyboard.press('F2');
    await expect(page.locator('dialog textarea')).toBeFocused();
    await fingers();
    await app.button('Hủy').tap();
    await expect(page.locator('dialog')).toHaveCount(0);

    const { zoom } = await app.state();
    const before = await app.positionOf('root');
    await put({ x: 40, y: 400 });
    await fingers({ x: 60, y: 400 });
    await fingers({ x: 80, y: 400 });
    await fingers();
    expect((await app.state()).zoom).toBe(zoom);
    expect((await app.positionOf('root')).x - before.x).toBeGreaterThan(20);
  });

  test('goes on zooming when a third one comes and goes', async ({ app }) => {
    await app.open(sampleMap());
    const { zoom } = await app.state();
    const [a, b, c] = [
      { x: 100, y: 300 },
      { x: 200, y: 300 },
      { x: 300, y: 500 },
    ];
    await put(a);
    await fingers(a, b);
    await fingers(a, b, c);
    await fingers(a, b);
    await fingers(a, { x: 300, y: 300 });
    expect((await app.state()).zoom / zoom).toBeCloseTo(2, 1);
    await fingers(a);
    await fingers();
    expect((await app.state()).topicId).toBeNull();
  });

  test('can be on the map while another one slides over the title', async ({ app, page }) => {
    await app.open(sampleMap());
    expect(await page.evaluate(() => document.elementFromPoint(150, 30)?.id)).toBe('map-title');
    await put({ x: 150, y: 30 });
    await fingers({ x: 250, y: 30 });
    await fingers({ x: 250, y: 30 }, await app.positionOf('b'));
    await fingers();
    expect((await app.state()).topicId).toBe('b');
    expect(app.errors).toEqual([]); // Chrome complains about attempts to stop touches that it scrolls with.
  });
});

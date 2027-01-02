import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

test.describe('a drag ends with the button of the mouse', () => {
  test('even if it goes up where the browser does not see it', async ({ app, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chrome and Edge let tests move a mouse without its buttons.');
    await app.open(sampleMap());
    const session = await page.context().newCDPSession(page);
    const from = await app.positionOf('b');
    const move = (/** @type {number} */ dx, /** @type {number} */ buttons) =>
      session.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: from.x + dx,
        y: from.y + dx,
        button: buttons ? 'left' : 'none',
        buttons,
      });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await move(30, 1);
    await move(60, 1);

    await move(90, 0);
    await move(120, 0);
    await page.mouse.click(from.x + 150, from.y + 150);
    await app.click('c');
    expect((await app.state()).topicId).toBe('c');
    await app.expectTopic('b', { offsetX: 0, offsetY: 0 });
  });

  test('even if a dialog has opened meanwhile', async ({ app, page }) => {
    await app.open(sampleMap());
    const from = await app.positionOf('b');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 40, { steps: 4 });
    await page.keyboard.press('F2');
    await expect(page.locator('dialog textarea')).toBeFocused();
    await page.mouse.up();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog')).toHaveCount(0);

    await expect
      .poll(async () => (await app.stored('sample-id')).root.children[1].offsetX)
      .toBeGreaterThan(20);
    const { offsetX, offsetY } = (await app.stored('sample-id')).root.children[1];
    await page.mouse.move(from.x + 200, from.y + 200, { steps: 4 });
    await app.click('c');
    await app.expectTopic('b', { offsetX, offsetY });
  });
});

test('a double click edits a topic once, even if its text is open by then', async ({ app, page }) => {
  await app.open(sampleMap());
  const { x, y } = await app.positionOf('b');
  await page.mouse.click(x, y);
  await page.mouse.down({ clickCount: 2 });
  await page.keyboard.press('F2');
  await expect(page.locator('dialog textarea')).toBeFocused();
  await page.mouse.up({ clickCount: 2 });
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
});

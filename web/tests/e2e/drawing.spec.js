import { sampleMap } from '../unit/maps.js';
import { expect, test } from './app.js';

const note = 'A note that is wider than the line that it is on';
const map = sampleMap({ c: { edgeLabel: note }, a1: { collapsed: true }, ab: { label: note } });

/**
 * Draws the map in a small view at many places, each time as on screen and then without leaving anything out.
 * @param {import('./app.js').App} app
 * @param {import('@playwright/test').Page} page
 */
const drawEverywhere = async (app, page) =>
  page.evaluate(
    async ([renderer, layout, geometry, map]) => {
      const { MapRenderer } = await import(renderer);
      const { layOut } = await import(layout);
      const { Rect } = await import(geometry);
      const painter = new MapRenderer();
      const placed = layOut(map.root, painter.text);
      const selection = { topicId: 'a', linkId: 'ab' };
      const [width, height] = [80, 60];
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('no canvas');

      /** @param {{ left: number, top: number }} view @param {object} visible */
      const draw = ({ left, top }, visible) => {
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, width, height);
        context.translate(-left, -top);
        painter.draw(context, placed, map.links, selection, visible);
        return new Uint32Array(context.getImageData(0, 0, width, height).data.buffer);
      };

      const everything = new Rect(-1e6, -1e6, 2e6, 2e6);
      const { left, top, right, bottom } = placed.bounds.inflate(150);
      const result = { views: 0, incomplete: /** @type {string[]} */ ([]) };
      for (let x = left; x < right; x += 10) {
        for (let y = top; y < bottom; y += 40) {
          const view = new Rect(x, y, width, height);
          const seen = draw(view, view);
          const complete = draw(view, everything);
          result.views++;
          if (seen.some((pixel, i) => pixel !== complete[i])) result.incomplete.push(`${x}, ${y}`);
        }
      }
      return result;
    },
    /** @type {const} */ ([
      await app.script('map-renderer.js'),
      await app.script('layout.js'),
      await app.script('geometry.js'),
      map,
    ]),
  );

test('draws a note that is wider than its line as soon as it is in view', async ({ app, page }) => {
  await app.openList();
  const { views, incomplete } = await drawEverywhere(app, page);
  expect(views).toBeGreaterThan(1000);
  expect(incomplete).toEqual([]);
});

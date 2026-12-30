import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rect } from '../../app/js/geometry.js';
import { MAX_SCALE, MIN_SCALE, Viewport } from '../../app/js/viewport.js';

const screen = { width: 800, height: 600 };
const origin = { x: 0, y: 0 };

test('fit centres the area and shows all of it', () => {
  const viewport = new Viewport();
  const area = new Rect(-1000, -100, 1600, 200);
  viewport.fit(area, screen);

  assert.equal(viewport.scale, 0.5);
  const { left, right, center } = viewport.toScreen(area);
  assert.deepEqual([left, right, center.y], [0, 800, 300]);
});

test('fit does not blow up a small map', () => {
  const viewport = new Viewport();
  viewport.fit(new Rect(-10, -10, 20, 20), screen);

  assert.equal(viewport.scale, 1.4);
});

test('zooming keeps the point under the pointer', () => {
  const viewport = new Viewport();
  const pointer = { x: 200, y: 100 };
  viewport.panBy(37, -12);
  const before = viewport.toCanvas(pointer);
  viewport.zoomAt(pointer, 1.7);
  const after = viewport.toCanvas(pointer);

  assert.equal(viewport.scale, 1.7);
  assert.ok(Math.abs(after.x - before.x) < 1e-9 && Math.abs(after.y - before.y) < 1e-9);
});

test('zoom has limits', () => {
  const viewport = new Viewport();
  viewport.zoomAt(origin, 100);
  assert.equal(viewport.scale, MAX_SCALE);
  viewport.zoomAt(origin, 0.0001);
  assert.equal(viewport.scale, MIN_SCALE);
});

test('zooming out of a huge fitted map does not jump', () => {
  const viewport = new Viewport();
  viewport.fit(new Rect(0, 0, 16000, 100), screen);
  assert.equal(viewport.scale, 0.05);
  viewport.zoomAt(origin, 0.5);
  assert.equal(viewport.scale, 0.05);
  viewport.zoomAt(origin, 2);
  assert.equal(viewport.scale, 0.1);
});

test('reveal pans no more than needed, and centres what does not fit', () => {
  for (const [area, x, y] of [
    [new Rect(100, 100, 100, 40), 0, 0],
    [new Rect(-50, 100, 100, 40), 74, 0],
    [new Rect(790, 590, 100, 40), -114, -54],
    [new Rect(0, 100, 1000, 40), -100, 0],
  ]) {
    const viewport = new Viewport();
    viewport.reveal(area, screen, 24);
    assert.deepEqual([viewport.x, viewport.y], [x, y]);
  }
});

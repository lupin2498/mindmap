import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRANCH_COLORS, layOut, ROOT_COLOR } from '../../app/js/layout.js';
import { findTopic, newTopic } from '../../app/js/model.js';
import { nextTopic } from '../../app/js/topic-navigator.js';
import { fixedMeasurer, layOutSample, sampleMap } from './maps.js';

test('the central topic sits at the origin', () => {
  const { left, top, width, height } = layOutSample().find('root').rect;

  // 4 characters of 10 plus 14 on each side; 20 plus 9 above and below.
  assert.deepEqual([left, top, width, height], [-34, -19, 68, 38]);
});

test('the first half of the branches goes right and the rest left', () => {
  const layout = layOutSample();
  const side = (id) => layout.find(id).side;
  const rect = (id) => layout.find(id).rect;

  assert.deepEqual(['a', 'b', 'c', 'a1x', 'c1'].map(side), [1, 1, -1, 1, -1]);
  assert.equal(rect('a').left, 34 + 48);
  assert.equal(rect('c').right, -34 - 48);
  assert.equal(rect('c1').right, rect('c').left - 48);
});

test('a parent is centred on its children', () => {
  const layout = layOutSample();
  const rect = (id) => layout.find(id).rect;

  assert.equal(rect('a').center.y, (rect('a1').center.y + rect('a2').center.y) / 2);
  assert.equal((rect('a1').top + rect('b').bottom) / 2, 0);
  assert.equal(rect('a2').top - rect('a1').bottom, 11);
});

test('branches have their own colour and topics can override it', () => {
  const layout = layOutSample({ a1: { colorIndex: 2 } });
  const color = (id) => layout.find(id).color;

  assert.equal(color('root'), ROOT_COLOR);
  assert.deepEqual(
    ['a', 'a2', 'b', 'a1', 'a1x'].map(color),
    [0, 0, 1, 2, 2].map((i) => BRANCH_COLORS[i]),
  );
});

test('a collapsed topic hides its branch and counts it', () => {
  const layout = layOutSample({ a: { collapsed: true } });
  const box = layout.find('a');

  assert.deepEqual(
    layout.boxes.map(({ id }) => id),
    ['root', 'a', 'b', 'c', 'c1'],
  );
  assert.equal(box.hiddenCount, 3);
  assert.equal(box.badgeCenter.x, box.rect.right + 13);
  assert.equal(layout.find('a1'), null);
  assert.equal(layOutSample({ c: { collapsed: true } }).find('c').badgeCenter.x, -34 - 48 - 38 - 13);
});

test('dragging a topic moves its whole branch and nothing else', () => {
  const before = layOutSample();
  const after = layOutSample({ a: { offsetX: 30, offsetY: -500 } });
  const branch = findTopic(sampleMap().root, 'a');

  for (const { id, rect } of after.boxes) {
    const isMoved = findTopic(branch, id) !== null;
    const old = before.find(id).rect;
    assert.deepEqual(
      [rect.left, rect.top],
      [old.left + (isMoved ? 30 : 0), old.top - (isMoved ? 500 : 0)],
      id,
    );
  }
});

test('the bounds hold every topic with a margin', () => {
  const { boxes, bounds } = layOutSample();

  assert.equal(bounds.left, Math.min(...boxes.map(({ rect }) => rect.left)) - 64);
  assert.equal(bounds.top, Math.min(...boxes.map(({ rect }) => rect.top)) - 64);
  assert.equal(bounds.right, Math.max(...boxes.map(({ rect }) => rect.right)) + 64);
  assert.equal(bounds.bottom, Math.max(...boxes.map(({ rect }) => rect.bottom)) + 64);
});

test('an empty topic still has room for a space', () => {
  assert.equal(layOut(newTopic(''), fixedMeasurer).boxes[0].rect.width, 10 + 28);
});

test('the arrow keys follow the picture', () => {
  const layout = layOutSample();
  const expected = [
    ['root', 'right', 'a'],
    ['root', 'left', 'c'],
    ['root', 'up', null],
    ['a', 'left', 'root'],
    ['a', 'right', 'a1'],
    ['a', 'down', 'b'],
    ['b', 'up', 'a'],
    ['b', 'right', null],
    ['a', 'up', null],
    ['a1x', 'left', 'a1'],
    ['c', 'right', 'root'],
    ['c', 'left', 'c1'],
    ['c', 'down', null],
  ];
  for (const [from, direction, to] of expected) {
    assert.equal(
      nextTopic(layout, layout.find(from), direction)?.id ?? null,
      to,
      `${direction} from ${from}`,
    );
  }
});

test('up and down get past topics at the same height', () => {
  const children = ['x', 'y', 'z'].map((id) => ({ ...newTopic(id), id }));
  // Dragged next to y.
  Object.assign(children[2], { offsetX: 100, offsetY: -49 });
  const layout = layOutSample({ a: { children } });
  assert.equal(layout.find('z').rect.center.y, layout.find('y').rect.center.y);

  const walk = (from, direction) => {
    const path = [];
    for (let box = layout.find(from); box && path.length < 9; box = nextTopic(layout, box, direction)) {
      path.push(box.id);
    }
    return path;
  };
  assert.deepEqual(walk('x', 'down'), ['x', 'y', 'z']);
  assert.deepEqual(walk('z', 'up'), ['z', 'y', 'x']);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { borderToward, distanceToSegment, EdgeCurve, LinkCurve, Rect } from '../../app/js/geometry.js';
import {
  badgeAt,
  dropTargetAt,
  edgeAt,
  edgeCurve,
  linkAt,
  linkCurve,
  topicAt,
} from '../../app/js/hit-test.js';
import { fixedMeasurer, layOutSample, sampleMap } from './maps.js';

const TOLERANCE = 8;
const center = Rect.around({ x: 0, y: 0 }, 100, 40);

test('a line leaves the parent towards the child', () => {
  for (const [childX, startX, endX] of [
    [200, 50, 150],
    [-200, -50, -150],
  ]) {
    const curve = new EdgeCurve(center, Rect.around({ x: childX, y: 80 }, 100, 40));

    assert.deepEqual(curve.start, { x: startX, y: 0 });
    assert.deepEqual(curve.end, { x: endX, y: 80 });
    assert.deepEqual(curve.at(0.5), curve.middle);
    assert.deepEqual(curve.at(1), curve.end);
  }
});

test('a link ends on the border facing the other topic', () => {
  for (const [x, y, borderX, borderY] of [
    [200, 0, 50, 0],
    [0, -90, 0, -20],
    [100, 40, 50, 20],
    [0, 0, 0, 0],
  ]) {
    assert.deepEqual(borderToward(center, { x, y }), { x: borderX, y: borderY });
  }
});

test('a link bows out a little', () => {
  const curve = LinkCurve.between(center, Rect.around({ x: 200, y: 0 }, 100, 40));

  assert.deepEqual([curve.start, curve.end], [{ x: 50, y: 0 }, { x: 150, y: 0 }]); // prettier-ignore
  assert.deepEqual(curve.control, { x: 100, y: 18 });
});

test('topics on top of each other have no link line', () => {
  assert.equal(LinkCurve.between(center, center), null);
});

test('measures the distance to a segment', () => {
  const [a, b] = [{ x: 0, y: 0 }, { x: 10, y: 0 }]; // prettier-ignore

  assert.equal(distanceToSegment({ x: 5, y: 3 }, a, b), 3);
  assert.equal(distanceToSegment({ x: 13, y: 4 }, a, b), 5);
  assert.equal(distanceToSegment({ x: 3, y: 4 }, a, a), 5);
});

test('finds the topic under a point, and the one drawn last if there are two', () => {
  const layout = layOutSample({ b: { offsetY: -40 } });
  const [a, b] = [layout.find('a').rect, layout.find('b').rect];
  const shared = { x: b.center.x, y: a.bottom - 1 };
  assert.ok(a.contains(shared) && b.contains(shared));

  assert.equal(topicAt(layout, layout.find('a1').rect.center).id, 'a1');
  assert.equal(topicAt(layout, shared).id, 'b');
  assert.equal(topicAt(layout, { x: 0, y: 400 }), null);
});

test('only a collapsed topic has a badge', () => {
  const layout = layOutSample({ c: { collapsed: true } });
  const { x, y } = layout.find('c').badgeCenter;

  assert.equal(badgeAt(layout, { x, y }).id, 'c');
  assert.equal(badgeAt(layout, { x, y: y + 17 }), null);
  assert.equal(badgeAt(layOutSample(), { x, y }), null);
});

test('finds a link near its line and on its label', () => {
  const layout = layOutSample();
  const { links } = sampleMap();
  const labelled = sampleMap({ ab: { label: 'a long label here' } }).links;
  const curve = linkCurve(layout, links[0]);
  const { x, y } = curve.middle;

  assert.equal(linkAt(layout, links, fixedMeasurer, curve.at(0.3), TOLERANCE).id, 'ab');
  assert.equal(linkAt(layout, links, fixedMeasurer, { x: x + 55, y }, TOLERANCE), null);
  assert.equal(linkAt(layout, labelled, fixedMeasurer, { x: x + 55, y }, TOLERANCE).id, 'ab');
});

test('a link into a folded branch cannot be hit', () => {
  const { links } = sampleMap();
  const p = linkCurve(layOutSample(), links[0]).middle;

  assert.equal(linkAt(layOutSample({ a: { collapsed: true } }), links, fixedMeasurer, p, TOLERANCE), null);
});

test('finds a parent-child line at its middle and on its label', () => {
  const layout = layOutSample({ c: { edgeLabel: 'a long label here' } });
  const b = edgeCurve(layout.find('b'));
  const c = edgeCurve(layout.find('c')).middle;

  assert.equal(edgeAt(layout, fixedMeasurer, b.middle, TOLERANCE).id, 'b');
  assert.equal(edgeAt(layout, fixedMeasurer, b.at(0.02), 1), null);
  assert.equal(edgeAt(layout, fixedMeasurer, { x: c.x + 55, y: c.y }, TOLERANCE).id, 'c');
});

test('a topic can be dropped anywhere but on its parent and its own branch', () => {
  const layout = layOutSample();
  const dragged = layout.find('a1');
  const targets = layout.boxes.map(({ rect }) => dropTargetAt(layout, dragged, rect.center)?.id);

  assert.deepEqual(targets.filter(Boolean), ['root', 'a2', 'b', 'c', 'c1']);
});

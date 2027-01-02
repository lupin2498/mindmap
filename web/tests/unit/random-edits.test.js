import assert from 'node:assert/strict';
import { test } from 'node:test';
import { topicAt } from '../../app/js/hit-test.js';
import { mapsFromJson, toPlain } from '../../app/js/json.js';
import { layOut } from '../../app/js/layout.js';
import { MapEditor } from '../../app/js/map-editor.js';
import { countTopics, findTopic } from '../../app/js/model.js';
import { nextTopic } from '../../app/js/topic-navigator.js';
import { fixedMeasurer, sampleMap } from './maps.js';

/** @import { Layout, TopicBox } from '../../app/js/layout.js' */
/** @import { MindMap, Topic } from '../../app/js/model.js' */

const SEEDS = Number(process.env.SEEDS ?? 30);
const STEPS = Number(process.env.STEPS ?? 120);
const TEXTS = ['', ' ', 'x', 'Chủ đề', 'two\nlines', '👩‍👩‍👧', '\ud83d', '"\\/<b>', 'long '.repeat(20)];

/** The same numbers from 0 to 1 in every run. @param {number} seed */
const randomFrom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** @param {Topic} topic @returns {Topic[]} */
const allTopics = (topic) => [topic, ...topic.children.flatMap(allTopics)];

/** @param {MindMap} map */
const content = ({ root, links }) => ({ root, links });

/** Makes a change to a map that should never change throw an error. @template T @param {T} value @returns {T} */
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value))
    Object.values(Object.freeze(value)).forEach(freeze);
  return value;
}

/** @param {MindMap} map */
function checkMap(map) {
  const topics = allTopics(map.root);
  const ids = new Set(topics.map(({ id }) => id));
  assert.equal(ids.size, topics.length, 'every topic has its own id');
  for (const { fromId, toId } of map.links) {
    assert.ok(fromId !== toId && ids.has(fromId) && ids.has(toId), 'links join two topics of the map');
  }
  const pairs = map.links.map(({ fromId, toId }) => [fromId, toId].sort().join());
  assert.equal(new Set(pairs).size, pairs.length, 'two topics have one link at most');
  assert.deepEqual(mapsFromJson(JSON.stringify(toPlain(map))), [map], 'a file brings back the same map');
}

/** @param {MindMap} map */
function checkLayout(map) {
  const layout = layOut(map.root, fixedMeasurer);
  const { boxes, bounds } = layout;
  const hidden = boxes.reduce((count, box) => count + box.hiddenCount, 0);
  assert.equal(boxes.length + hidden, countTopics(map.root), 'topics are shown or counted');
  for (const { rect } of boxes) {
    const isInside =
      rect.left >= bounds.left &&
      rect.top >= bounds.top &&
      rect.right <= bounds.right &&
      rect.bottom <= bounds.bottom;
    assert.ok(isInside, 'the bounds hold every topic');
  }
  assert.equal(reachable(layout).size, boxes.length, 'the arrow keys lead to every topic');

  const isDragged = allTopics(map.root).some(({ offsetX, offsetY }) => offsetX !== 0 || offsetY !== 0);
  if (isDragged) return;
  boxes.forEach((box, i) => {
    assert.equal(topicAt(layout, box.rect.center), box, 'a click finds the topic');
    assert.ok(!boxes.slice(i + 1).some((other) => other.rect.intersects(box.rect)), 'topics do not overlap');
  });
}

/** The topics that the arrow keys lead to from the central one. @param {Layout} layout */
function reachable(layout) {
  const seen = new Set(layout.boxes.slice(0, 1));
  for (const box of seen) {
    for (const direction of /** @type {const} */ (['left', 'right', 'up', 'down'])) {
      const next = nextTopic(layout, box, direction);
      if (next) seen.add(next);
    }
  }
  return seen;
}

/** @param {number} seed */
function editAtRandom(seed) {
  const random = randomFrom(seed);
  /** @param {number} count */
  const below = (count) => Math.floor(random() * count);
  /** @template T @param {readonly T[]} items */
  const pick = (items) => items[below(items.length)];

  let changes = 0;
  const editor = new MapEditor(freeze(sampleMap()), () => changes++);
  const text = () => pick(TEXTS);
  const topic = () => pick(allTopics(editor.map.root)).id;
  const link = () => pick(editor.map.links)?.id ?? 'gone';
  /** The topic that a dialog was opened for. Another window may have deleted it since. */
  const askedFor = () => (below(25) ? topic() : 'gone');
  const edits = {
    addChild: () => editor.addChild(askedFor(), text()),
    addSibling: () => editor.addSibling(askedFor(), text()),
    setText: () => editor.setText(askedFor(), text()),
    setColor: () => editor.setColor(askedFor(), below(10) - 1),
    setEdgeLabel: () => editor.setEdgeLabel(askedFor(), text()),
    deleteTopic: () => below(3) === 0 && editor.deleteTopic(askedFor()),
    toggleCollapsed: () => editor.toggleCollapsed(topic()),
    // By whole rows, so that topics often end up at the same height.
    moveBy: () => editor.moveBy(topic(), below(9) * 49 - 196, below(9) * 49 - 196),
    reparent: () => editor.reparent(askedFor(), askedFor()),
    autoArrange: () => below(4) === 0 && editor.autoArrange(),
    connect: () => editor.connect(topic(), topic()),
    setLinkLabel: () => editor.setLinkLabel(link(), text()),
    deleteLink: () => editor.deleteLink(link()),
    rename: () => editor.rename(text()),
    takeOver: () => {
      const otherWindow = new MapEditor(editor.map, () => {});
      otherWindow.addChild(topic(), text());
      otherWindow.rename(text());
      editor.takeOver({ ...otherWindow.map, updatedAt: editor.map.updatedAt + 1 });
    },
  };
  /** What undo should bring back, the latest last. @type {MindMap[]} */
  let past = [];

  for (let step = 0; step < STEPS; step++) {
    const before = editor.map;
    const changesBefore = changes;
    const name = /** @type {keyof typeof edits} */ (pick(Object.keys(edits)));
    try {
      edits[name]();
      const after = freeze(editor.map);
      // What another window has saved needs no saving here.
      const isReported = after !== before && name !== 'takeOver';
      assert.equal(changes - changesBefore, isReported ? 1 : 0, 'every change is reported once');
      checkMap(after);
      checkLayout(after);
      if (name !== 'deleteTopic') {
        const isKept = allTopics(before.root).every(({ id }) => findTopic(after.root, id));
        assert.ok(isKept, 'only deleting loses topics');
      }
      if (after.root !== before.root || after.links !== before.links) {
        past = [...past, before].slice(-50);
        assert.ok(!editor.canRedo, 'there is nothing to redo after an edit');
      }
      assert.equal(editor.canUndo, past.length > 0, 'there is something to undo after an edit');
      walkThroughPast();
      assert.equal(editor.map.title, after.title, 'undo leaves the title alone');
    } catch (error) {
      throw new Error(`Seed ${seed}, step ${step}, ${name}: ${error}`, { cause: error });
    }
  }

  /** Goes back some steps and forward again. Now and then it stays back, and the next edit goes on from there. */
  function walkThroughPast() {
    const last = editor.map;
    const steps = Math.min(below(5) ? 1 : below(60), past.length);
    const changesBefore = changes;
    for (let i = 1; i <= steps; i++) {
      editor.undo();
      assert.deepEqual(
        content(editor.map),
        content(past[past.length - i]),
        'undo brings back what was there',
      );
    }
    assert.equal(changes, changesBefore + steps, 'every step back is reported once');
    if (below(10) === 0) {
      past.length -= steps;
      return;
    }
    for (let i = 0; i < steps; i++) editor.redo();
    assert.deepEqual(content(editor.map), content(last), 'redo brings back the edits');
    assert.equal(changes, changesBefore + 2 * steps, 'every step forward is reported once');
  }
}

test('random edits keep a map whole, in reach and ready to be undone', () => {
  for (let seed = 1; seed <= SEEDS; seed++) editAtRandom(seed);
});

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { MapEditor } from '../../app/js/map-editor.js';
import { AUTO_COLOR, countTopics, findTopic } from '../../app/js/model.js';
import { sampleMap } from './maps.js';

let editor;
let changes;

beforeEach(() => {
  changes = 0;
  editor = new MapEditor(sampleMap(), () => changes++);
});

const topic = (id) => findTopic(editor.map.root, id);
const childrenOf = (id) => topic(id).children.map(({ text }) => text);

test('adds a child at the end and unfolds the parent', () => {
  editor.toggleCollapsed('a');
  const id = editor.addChild('a', 'new');

  assert.deepEqual(childrenOf('a'), ['a1', 'a2', 'new']);
  assert.equal(topic(id).text, 'new');
  assert.equal(topic('a').collapsed, false);
});

test('adds a sibling right after the topic, and a child to the central topic', () => {
  editor.addSibling('a1', 'new');
  editor.addSibling('root', 'branch');

  assert.deepEqual(childrenOf('a'), ['a1', 'new', 'a2']);
  assert.deepEqual(childrenOf('root'), ['a', 'b', 'c', 'branch']);
});

test('undo and redo walk through the edits', () => {
  editor.setText('a', 'first');
  editor.setText('a', 'second');
  assert.deepEqual([editor.canUndo, editor.canRedo], [true, false]);

  editor.undo();
  assert.equal(topic('a').text, 'first');
  editor.undo();
  assert.equal(topic('a').text, 'a');
  assert.deepEqual([editor.canUndo, editor.canRedo], [false, true]);

  editor.redo();
  editor.redo();
  assert.equal(topic('a').text, 'second');
  assert.deepEqual([editor.canUndo, editor.canRedo], [true, false]);
  assert.equal(changes, 6);
});

test('a new edit forgets what could be redone', () => {
  editor.setText('a', 'first');
  editor.undo();
  editor.setText('a', 'other');
  assert.equal(editor.canRedo, false);
  editor.redo();

  assert.equal(topic('a').text, 'other');
});

test('remembers the last 50 edits', () => {
  for (let i = 1; i <= 60; i++) editor.setText('a', `text ${i}`);
  while (editor.canUndo) editor.undo();

  assert.equal(topic('a').text, 'text 10');
});

test('undo keeps the title', () => {
  editor.setText('a', 'first');
  editor.rename('Renamed');
  editor.undo();

  assert.equal(editor.map.title, 'Renamed');
  assert.equal(topic('a').text, 'a');
});

test('deletes a branch with the links into it', () => {
  assert.equal(editor.deleteTopic('a'), 'root');
  assert.deepEqual(childrenOf('root'), ['b', 'c']);
  assert.deepEqual(editor.map.links, []);

  editor.undo();
  assert.deepEqual(childrenOf('a'), ['a1', 'a2']);
  assert.equal(editor.map.links.length, 1);
});

test('moves a branch under another topic', () => {
  editor.moveBy('a', 5, 6);
  editor.toggleCollapsed('c');
  editor.reparent('a', 'c');

  assert.deepEqual(childrenOf('root'), ['b', 'c']);
  assert.deepEqual(childrenOf('c'), ['c1', 'a']);
  assert.equal(topic('c').collapsed, false);
  assert.deepEqual([topic('a').offsetX, topic('a').offsetY], [0, 0]);
  assert.equal(editor.map.links.length, 1);
});

test('refuses moves that would break the tree', () => {
  for (const [id, newParentId] of [
    ['a', 'a'],
    ['a', 'a1x'],
    ['root', 'a'],
    ['a', 'gone'],
    ['gone', 'a'],
  ]) {
    editor.reparent(id, newParentId);
  }

  assert.equal(countTopics(editor.map.root), 8);
  assert.equal(changes, 0);
});

test('connects two topics once', () => {
  const id = editor.connect('a1', 'c1');

  assert.deepEqual(editor.map.links[1], { id, fromId: 'a1', toId: 'c1', label: '' });
  assert.equal(editor.connect('a1', 'c1'), null);
  assert.equal(editor.connect('c1', 'a1'), null);
  assert.equal(editor.map.links.length, 2);
});

test('does not connect topics that are joined already', () => {
  for (const [from, to] of [
    ['a', 'a'],
    ['a', 'a1'],
    ['a1', 'a'],
    ['b', 'a2'],
  ]) {
    assert.equal(editor.connect(from, to), null);
  }
  assert.equal(changes, 0);
});

test('labels lines and deletes links', () => {
  editor.setEdgeLabel('a', 'because');
  editor.setLinkLabel('ab', 'see also');
  assert.equal(topic('a').edgeLabel, 'because');
  assert.equal(editor.map.links[0].label, 'see also');

  editor.deleteLink('ab');
  assert.deepEqual(editor.map.links, []);
  editor.undo();
  assert.equal(editor.map.links[0].label, 'see also');
});

test('auto arrange clears every drag', () => {
  editor.moveBy('a', 10, 20);
  editor.moveBy('a', 1, 2);
  editor.moveBy('c1', 3, 4);
  assert.deepEqual([topic('a').offsetX, topic('a').offsetY], [11, 22]);

  editor.autoArrange();
  for (const id of ['a', 'c1']) assert.deepEqual([topic(id).offsetX, topic(id).offsetY], [0, 0]);
});

test('an edit without effect is not an undo step', () => {
  editor.setText('a', 'a');
  editor.setText('gone', 'x');
  editor.setColor('a', AUTO_COLOR);
  editor.setEdgeLabel('a', '');
  editor.setLinkLabel('ab', '');
  editor.setLinkLabel('gone', 'x');
  editor.toggleCollapsed('b');
  editor.autoArrange();
  editor.deleteLink('gone');
  editor.undo();
  editor.redo();
  assert.equal(editor.deleteTopic('gone'), null);
  assert.equal(editor.deleteTopic('root'), null);

  assert.equal(changes, 0);
  assert.equal(editor.canUndo, false);
});

test('what another window saved can be undone', () => {
  editor.setText('a', 'mine');
  changes = 0;
  editor.takeOver({ ...sampleMap({ a: { text: 'theirs' } }), title: 'Their title' });
  assert.equal(changes, 0);
  assert.equal(topic('a').text, 'theirs');

  editor.undo();
  assert.equal(topic('a').text, 'mine');
  assert.equal(editor.map.title, 'Their title');
});

test('a new name from another window leaves the undo steps alone', () => {
  editor.setText('a', 'mine');
  editor.undo();
  editor.takeOver({ ...sampleMap(), title: 'Their title', updatedAt: 9 });
  assert.equal(editor.map.title, 'Their title');
  assert.equal(editor.canUndo, false);

  editor.redo();
  assert.equal(topic('a').text, 'mine');
  assert.equal(editor.map.title, 'Their title');
});

test('adds a child to the central topic when another window has deleted the parent', () => {
  editor.addChild('gone', 'new');

  assert.deepEqual(childrenOf('root'), ['a', 'b', 'c', 'new']);
});

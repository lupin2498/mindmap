import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  backupToJson,
  fromPlain,
  isSameContent,
  mapsFromJson,
  NotAMapError,
  toPlain,
} from '../../app/js/json.js';
import { AUTO_COLOR, newTopic } from '../../app/js/model.js';
import { sampleMap } from './maps.js';

// As written by org.json on Android: escaped slashes, whole numbers without a decimal point.
const ANDROID_MAP = String.raw`{"id":"7f9c0a52-55f5-4be4-8b0e-4f1f0f2b7d11","title":"Kế hoạch 2025\/2026","updatedAt":1767225600123,"root":{"id":"r","text":"Chủ đề trung tâm","colorIndex":-1,"collapsed":false,"offsetX":0,"offsetY":0,"children":[{"id":"n1","text":"Dòng 1\nDòng \"2\"","colorIndex":3,"collapsed":true,"offsetX":-12.5,"offsetY":40.25,"children":[{"id":"n2","text":"","colorIndex":-1,"collapsed":false,"offsetX":0,"offsetY":0,"children":[]}],"edgeLabel":"vì sao"},{"id":"n3","text":"🚀","colorIndex":-1,"collapsed":false,"offsetX":0,"offsetY":0,"children":[]}]},"links":[{"id":"l1","fromId":"n1","toId":"n3","label":"liên quan"},{"id":"l2","fromId":"n2","toId":"n3"}]}`;

const only = (json) => {
  const maps = mapsFromJson(json);
  assert.equal(maps.length, 1);
  return maps[0];
};

test('reads a map from the Android app', () => {
  const map = only(ANDROID_MAP);
  const [topic, rocket] = map.root.children;

  assert.equal(map.title, 'Kế hoạch 2025/2026');
  assert.equal(map.updatedAt, 1767225600123);
  assert.equal(map.root.colorIndex, AUTO_COLOR);
  assert.equal(topic.text, 'Dòng 1\nDòng "2"');
  assert.deepEqual(
    [topic.colorIndex, topic.collapsed, topic.offsetX, topic.offsetY],
    [3, true, -12.5, 40.25],
  );
  assert.equal(topic.edgeLabel, 'vì sao');
  assert.equal(rocket.text, '🚀');
  assert.deepEqual(
    map.links.map(({ id, label }) => [id, label]),
    [
      ['l1', 'liên quan'],
      ['l2', ''],
    ],
  );
});

test('writes exactly what the Android app writes', () => {
  assert.equal(JSON.stringify(toPlain(only(ANDROID_MAP))), ANDROID_MAP.replace(String.raw`\/`, '/'));
});

test('keeps every character, even half an emoji', () => {
  // Pasted text can hold anything. A map that could be saved but not opened again would be lost.
  const text = Array.from({ length: 0x10000 }, (_, i) => String.fromCharCode(i)).join('');
  const map = { ...sampleMap({ root: { text, edgeLabel: text } }), title: text };
  const file = new TextDecoder().decode(new TextEncoder().encode(JSON.stringify(toPlain(map))));

  assert.ok(isSameContent(only(file), map));
});

test('fills in missing optional values', () => {
  const map = only('{"title":"T","root":{"id":"r"},"id":"x"}');

  assert.deepEqual(map.root, { ...newTopic(''), id: 'r' });
  assert.deepEqual(map.links, []);
  assert.ok(Math.abs(Date.now() - map.updatedAt) < 60_000);
});

test('replaces values that make no sense', () => {
  const { root } = only(
    '{"title":"T","id":"x","root":{"id":"r","colorIndex":-7.5,"collapsed":"no","offsetX":"1","offsetY":1e999}}',
  );

  assert.deepEqual(root, { ...newTopic(''), id: 'r' });
});

test('drops links that join nothing', () => {
  for (const [from, to] of [
    ['r', 'r'],
    ['r', 'gone'],
    ['gone', 'r'],
  ]) {
    const map = only(
      `{"id":"x","title":"T","root":{"id":"r","children":[{"id":"n"}]},` +
        `"links":[{"id":"l","fromId":"${from}","toId":"${to}"},{"fromId":"r"}]}`,
    );
    assert.deepEqual(map.links, []);
  }
});

test('rejects anything else', () => {
  for (const json of [
    '',
    'null',
    '[]',
    '{}',
    'hello',
    '5',
    '{"maps":[{}]}',
    '{"id":"x","title":"T"}',
    '{"id":"","title":"T","root":{"id":"r"}}',
    '{"id":"../x?","title":"T","root":{"id":"r"}}',
    '{"id":"x","title":5,"root":{"id":"r"}}',
    '{"id":"x","title":"T","root":{"text":"no id"}}',
    '{"id":"x","title":"T","root":{"id":"r","text":5}}',
    '{"id":"x","title":"T","root":{"id":"r","children":{}}}',
    '{"id":"x","title":"T","root":{"id":"r","children":[{"id":"r"}]}}',
    '{"id":"x","title":"T","root":{"id":"r","te',
    `{"id":"x","title":"T","root":${'{"id":"r","children":['.repeat(100_000)}`,
    `{"id":"x","title":"T","root":${Array.from({ length: 50_000 }, (_, i) => `{"id":"${i}","children":[`).join('')}${']}'.repeat(50_000)}}`,
  ]) {
    assert.throws(() => mapsFromJson(json), NotAMapError, json.slice(0, 80));
  }
});

test('rejects more levels than can be stored', () => {
  const withLevels = (levels) =>
    `{"id":"x","title":"T","root":${Array.from({ length: levels }, (_, i) => `{"id":"${i}","children":[`).join('')}${']}'.repeat(levels)}}`;

  assert.equal(mapsFromJson(withLevels(500)).length, 1);
  assert.throws(() => mapsFromJson(withLevels(501)), NotAMapError);
});

test('a backup brings back every map', () => {
  const maps = [sampleMap(), only(ANDROID_MAP)];

  assert.deepEqual(mapsFromJson(backupToJson(maps)), maps);
  assert.deepEqual(mapsFromJson('{"app":"MindFlow","maps":[]}'), []);
});

test('the time of saving does not make a map different', () => {
  const map = sampleMap();

  assert.ok(isSameContent(map, fromPlain(toPlain({ ...map, updatedAt: 99 }))));
  assert.ok(!isSameContent(map, { ...map, title: 'Other' }));
  assert.ok(!isSameContent(map, sampleMap({ a1x: { text: 'other' } })));
});

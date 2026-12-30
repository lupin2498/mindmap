import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileName } from '../../app/js/files.js';

const NOW = new Date(2026, 0, 2, 3, 4, 5);
/** @param {string} title */
const nameOf = (title) => fileName(title, 'png', NOW);

test('files are named after the map and the time', () => {
  assert.equal(nameOf('Du lịch Đà Lạt'), 'MindFlow_Du lịch Đà Lạt_20260102_030405.png');
  assert.equal(fileName('A', 'json', NOW), 'MindFlow_A_20260102_030405.json');
});

test('characters that file names cannot have are left out', () => {
  assert.equal(nameOf(' a/b\\c:d*?"<>|. 1_2-3 \n'), 'MindFlow_abcd 1_2-3_20260102_030405.png');
  assert.equal(nameOf('😀 ...'), 'MindFlow_map_20260102_030405.png');
  assert.equal(nameOf('日本語'), 'MindFlow_日本語_20260102_030405.png');
});

test('long titles are cut, without counting accents', () => {
  const letter = 'ế'.normalize('NFD');
  assert.equal(nameOf(letter.repeat(50)), `MindFlow_${'ế'.repeat(40)}_20260102_030405.png`);
  assert.equal(nameOf('𠮷'.repeat(50)), `MindFlow_${'𠮷'.repeat(40)}_20260102_030405.png`);
});

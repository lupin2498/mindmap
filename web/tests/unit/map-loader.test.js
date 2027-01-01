import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupToJson, NotAMapError, toPlain } from '../../app/js/json.js';
import { readMaps } from '../../app/js/map-loader.js';
import { sampleMap } from './maps.js';

/** @param {string} id @param {number} [updatedAt] */
const map = (id, updatedAt = 1) => ({ ...sampleMap(), id, updatedAt });
/** @param {string} name @param {...object} maps */
const fileOf = (name, ...maps) => new File([maps.map((each) => JSON.stringify(toPlain(each))).join()], name);

test('reads single maps and backups', async () => {
  const backup = new File([backupToJson([map('b'), map('c')])], 'backup.json');

  const { maps, rejected } = await readMaps([fileOf('a.json', map('a')), backup]);

  assert.deepEqual(maps, [map('a'), map('b'), map('c')]);
  assert.deepEqual(rejected, []);
});

test('takes the version that was saved last, whatever the order of the files', async () => {
  const backups = [3, 9, 5].map((time) => new File([backupToJson([map('a', time), map('b', 1)])], 'x.json'));

  for (const files of [backups, backups.toReversed()]) {
    const { maps } = await readMaps(files);
    assert.deepEqual(maps, [map('a', 9), map('b', 1)]);
  }
});

test('reads files that start with a mark for their encoding', async () => {
  const file = new File(['\uFEFF', JSON.stringify(toPlain(map('a')))], 'a.json');

  assert.deepEqual((await readMaps([file])).maps, [map('a')]);
});

/** What browsers give for files that the user opens with the app. @param {string} name @param {File} [file] */
const handleOf = (name, file) =>
  /** @type {FileSystemFileHandle} */ (
    /** @type {unknown} */ ({
      name,
      getFile: () => (file ? Promise.resolve(file) : Promise.reject(new Error('Gone'))),
    })
  );

test('reads files that the user opens with the app', async () => {
  const { maps } = await readMaps([handleOf('a.json', fileOf('a.json', map('a')))]);

  assert.deepEqual(maps, [map('a')]);
});

test('a file that cannot be used does not stop the others', async () => {
  const { maps, rejected } = await readMaps([
    new File([''], 'empty.json'),
    handleOf('gone.json'),
    fileOf('two-in-a-row.json', map('x'), map('y')),
    fileOf('a.json', map('a')),
  ]);

  assert.deepEqual(maps, [map('a')]);
  assert.deepEqual(
    rejected.map(({ name, error }) => [name, error instanceof NotAMapError]),
    [
      ['empty.json', true],
      ['gone.json', false],
      ['two-in-a-row.json', true],
    ],
  );
});

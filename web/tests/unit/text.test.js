import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shorten, wrap } from '../../app/js/text.js';

/** Every character is 1 wide; an emoji counts as one. */
const widthOf = (text) => Array.from(new Intl.Segmenter().segment(text)).length;

const wrapped = (text, maxWidth) => wrap(text, maxWidth, widthOf);

test('breaks lines between words', () => {
  assert.deepEqual(wrapped('Hồ Tuyền Lâm, thác Datanla', 13), ['Hồ Tuyền Lâm,', 'thác Datanla']);
  assert.deepEqual(wrapped('một hai', 7), ['một hai']);
  assert.deepEqual(wrapped('một hai', 6), ['một', 'hai']);
});

test('keeps the line breaks of the user', () => {
  assert.deepEqual(wrapped('Đà Lạt\n3 ngày 2 đêm', 20), ['Đà Lạt', '3 ngày 2 đêm']);
  assert.deepEqual(wrapped('a\n\nb', 20), ['a', '', 'b']);
  assert.deepEqual(wrapped('', 20), ['']);
});

test('spaces at the end of a line take no room', () => {
  assert.deepEqual(wrapped('một     hai', 3), ['một', 'hai']);
  assert.deepEqual(wrapped('abcd ef', 2), ['ab', 'cd', 'ef']);
});

test('breaks after a slash or dash before a letter, but not inside a number', () => {
  assert.deepEqual(wrapped('Nghe/Nói/Đọc', 9), ['Nghe/Nói/', 'Đọc']);
  assert.deepEqual(wrapped('ngày 30/12/2026', 9), ['ngày', '30/12/202', '6']);
});

test('breaks a word that is longer than a line anywhere, but never inside a character', () => {
  assert.deepEqual(wrapped('xin abcdefgh ij', 5), ['xin', 'abcde', 'fgh', 'ij']);
  assert.deepEqual(wrapped('👨‍👩‍👧‍👦👍🏽🇻🇳', 2), ['👨‍👩‍👧‍👦👍🏽', '🇻🇳']);
  assert.deepEqual(
    wrapped('ế'.normalize('NFD').repeat(3), 2),
    ['ếế', 'ế'].map((line) => line.normalize('NFD')),
  );
});

test('breaks Chinese and Japanese between characters, but not beside a full stop or bracket', () => {
  assert.deepEqual(wrapped('思维导图。你好', 4), ['思维导', '图。你好']);
  assert.deepEqual(wrapped('会议（重要）', 3), ['会议', '（重', '要）']);
});

test('shortens a label to one line', () => {
  assert.equal(shorten('xếp lên\nxe', 10, widthOf), 'xếp lên xe');
  assert.equal(shorten('xếp lên xe', 9, widthOf), 'xếp lên…');
  assert.equal(shorten('abcdef', 4, widthOf), 'abc…');
});

test('a long text without spaces is no slower than others', () => {
  let measured = 0;
  const lines = wrap('x'.repeat(100_000), 30, (text) => {
    measured += text.length;
    return text.length;
  });

  assert.equal(lines.length, Math.ceil(100_000 / 30));
  assert.ok(measured < 100_000 * 40, `measured ${measured} characters`);
});

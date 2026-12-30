import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { relativeTime, setLanguage, t, textKeys } from '../../app/js/i18n.js';

afterEach(() => setLanguage('en'));

/** @param {'en' | 'vi'} language @param {string} key */
const textIn = (language, key) => {
  setLanguage(language);
  return t(key, '{0}', '{1}');
};

test('every text is there in both languages, with the same places to fill in', () => {
  const places = (text) => (text.match(/\{\d\}/g) ?? []).sort();
  for (const key of textKeys) {
    const [english, vietnamese] = [textIn('en', key), textIn('vi', key)];
    assert.ok(english.trim() && vietnamese.trim(), key);
    assert.deepEqual(places(english), places(vietnamese), key);
  }
});

test('values are put in as they are', () => {
  assert.equal(t('topics_count', 8, '$& {0}'), '8 topics · $& {0}');
});

test('time is told the way people do', () => {
  const now = new Date(2026, 4, 20, 9, 30).getTime();
  const minutes = 60_000;
  const texts = (...ages) => ages.map((age) => relativeTime(now - age * minutes, now));

  assert.deepEqual(texts(-5, 0, 0.9), ['just now', 'just now', 'just now']);
  assert.deepEqual(texts(1, 59, 60, 119, 120), [
    '1 minute ago',
    '59 minutes ago',
    '1 hour ago',
    '1 hour ago',
    '2 hours ago',
  ]);
  // Up to a day it is hours, even across midnight. From then on, only the date counts.
  const day = 24 * 60;
  assert.deepEqual(texts(day - 1, day, day + 9 * 60, day + 10 * 60), [
    '23 hours ago',
    'yesterday',
    'yesterday',
    '2 days ago',
  ]);
  assert.deepEqual(texts(6 * day, 7 * day), ['6 days ago', 'May 13, 2026']);

  setLanguage('vi');
  assert.deepEqual(texts(0, 2, 60, day, 3 * day, 7 * day), [
    'vừa xong',
    '2 phút trước',
    '1 giờ trước',
    'hôm qua',
    '3 ngày trước',
    '13/05/2026',
  ]);
});

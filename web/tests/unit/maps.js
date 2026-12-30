import { layOut } from '../../app/js/layout.js';
import { AUTO_COLOR } from '../../app/js/model.js';

/** @import { TextMeasurer } from '../../app/js/layout.js' */
/** @import { MindMap, Topic } from '../../app/js/model.js' */

/**
 * root
 * ├─ a ─┬─ a1 ── a1x
 * │     └─ a2
 * ├─ b
 * └─ c ─── c1
 * Laid out with a and b on the right, c on the left. Ids equal texts. One link, "ab", from a2 to b.
 * @param {Record<string, object>} changes What is different, by id.
 * @returns {MindMap}
 */
export const sampleMap = (changes = {}) => {
  /** @param {string} id @param {...Topic} children @returns {Topic} */
  const topic = (id, ...children) => ({
    id,
    text: id,
    colorIndex: AUTO_COLOR,
    collapsed: false,
    offsetX: 0,
    offsetY: 0,
    children,
    edgeLabel: '',
    ...changes[id],
  });
  return {
    id: 'sample-id',
    title: 'Sample',
    updatedAt: 1,
    root: topic(
      'root',
      topic('a', topic('a1', topic('a1x')), topic('a2')),
      topic('b'),
      topic('c', topic('c1')),
    ),
    links: [{ id: 'ab', fromId: 'a2', toId: 'b', label: '', ...changes.ab }],
  };
};

/**
 * 10 wide per character and 20 high, so expected positions can be worked out by hand.
 * @type {TextMeasurer}
 */
export const fixedMeasurer = {
  measureTopic: (text) => ({ width: 10 * text.length, height: 20 }),
  measureLabel: (text) => ({ width: 6 * text.length, height: 10 }),
};

/** @param {Record<string, object>} [changes] */
export const layOutSample = (changes) => layOut(sampleMap(changes).root, fixedMeasurer);

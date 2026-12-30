/** @import { Layout, TopicBox } from './layout.js' */
/** @typedef {'left' | 'right' | 'up' | 'down'} Direction */

/**
 * Where the arrow keys lead from a topic.
 * @param {Layout} layout
 * @param {TopicBox} from
 * @param {Direction} direction
 * @returns {TopicBox | null} Null if there is no topic that way.
 */
export function nextTopic(layout, from, direction) {
  const y = from.rect.center.y;
  /** @param {TopicBox} box */
  const offset = (box) => box.rect.center.y - y;

  if (direction === 'up' || direction === 'down') {
    // Up and down run through the whole column, across neighbouring branches.
    const column = layout.boxes.filter(
      (box) =>
        box !== from &&
        box.depth === from.depth &&
        box.side === from.side &&
        offset(box) > 0 === (direction === 'down'),
    );
    return nearest(column, offset);
  }

  const side = direction === 'right' ? 1 : -1;
  if (from.side === -side) return from.parent;
  return nearest(
    from.children.filter((box) => box.side === side),
    offset,
  );
}

/**
 * @param {readonly TopicBox[]} boxes
 * @param {(box: TopicBox) => number} offset
 */
const nearest = (boxes, offset) =>
  boxes.reduce(
    (best, box) => (best === null || Math.abs(offset(box)) < Math.abs(offset(best)) ? box : best),
    /** @type {TopicBox | null} */ (null),
  );

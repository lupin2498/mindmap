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
  if (direction === 'up' || direction === 'down') {
    // Up and down run through the whole column, across neighbouring branches and past topics at the same height.
    const column = layout.boxes
      .filter((box) => box.depth === from.depth && box.side === from.side)
      .sort((a, b) => a.rect.center.y - b.rect.center.y);
    return column[column.indexOf(from) + (direction === 'down' ? 1 : -1)] ?? null;
  }

  const side = direction === 'right' ? 1 : -1;
  if (from.side === -side) return from.parent;
  return nearest(
    from.children.filter((box) => box.side === side),
    (box) => box.rect.center.y - from.rect.center.y,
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

/* Finds what is under a point of the canvas. Topmost items win. */

import { distance, distanceToSegment, EdgeCurve, LinkCurve, Rect } from './geometry.js';
import { BADGE_RADIUS } from './layout.js';
import { findTopic } from './model.js';

/** @import { Point } from './geometry.js' */
/** @import { Layout, TextMeasurer, TopicBox } from './layout.js' */
/** @import { Link } from './model.js' */

const BADGE_REACH = BADGE_RADIUS * 1.6;
const DROP_MARGIN = 10;
const LABEL_PADDING_X = 7;
const LABEL_PADDING_Y = 3.5;
const CURVE_SEGMENTS = 24;

/**
 * The collapsed topic whose "+N" badge is at the point.
 * @param {Layout} layout
 * @param {Point} p
 */
export const badgeAt = (layout, p) =>
  layout.boxes.findLast((box) => box.hiddenCount > 0 && distance(box.badgeCenter, p) <= BADGE_REACH) ?? null;

/** @param {Layout} layout @param {Point} p */
export const topicAt = (layout, p) => layout.boxes.findLast((box) => box.rect.contains(p)) ?? null;

/**
 * @param {Layout} layout
 * @param {readonly Link[]} links
 * @param {TextMeasurer} text
 * @param {Point} p
 * @param {number} tolerance How far from the line still counts, in canvas units.
 */
export const linkAt = (layout, links, text, p, tolerance) =>
  links.findLast((link) => {
    const curve = linkCurve(layout, link);
    if (!curve) return false;
    return (
      (link.label !== '' && labelRect(curve.middle, link.label, text).contains(p)) ||
      isNear(p, curve, 0, 1, tolerance)
    );
  }) ?? null;

/**
 * The child end of a parent-child line. Only the line's middle part counts, away from the topics.
 * @param {Layout} layout
 * @param {TextMeasurer} text
 * @param {Point} p
 * @param {number} tolerance How far from the line still counts, in canvas units.
 */
export const edgeAt = (layout, text, p, tolerance) =>
  layout.boxes.findLast((box) => {
    const curve = box.topic.edgeLabel !== '' && edgeCurve(box);
    return curve && labelRect(curve.middle, box.topic.edgeLabel, text).contains(p);
  }) ??
  layout.boxes.findLast((box) => {
    const curve = edgeCurve(box);
    return curve && isNear(p, curve, 0.3, 0.7, tolerance);
  }) ??
  null;

/**
 * The topic that would adopt `dragged` if it were dropped at the point.
 * @param {Layout} layout
 * @param {TopicBox} dragged
 * @param {Point} p
 */
export const dropTargetAt = (layout, dragged, p) =>
  layout.boxes.findLast(
    (box) =>
      box !== dragged.parent &&
      box.rect.inflate(DROP_MARGIN).contains(p) &&
      !findTopic(dragged.topic, box.id),
  ) ?? null;

/**
 * The line from the topic's parent.
 * @param {TopicBox} box
 */
export const edgeCurve = (box) => box.parent && new EdgeCurve(box.parent.rect, box.rect);

/**
 * @param {Layout} layout
 * @param {Link} link
 * @returns {LinkCurve | null} Null if either end is folded away or the topics touch.
 */
export function linkCurve(layout, link) {
  const from = layout.find(link.fromId);
  const to = layout.find(link.toId);
  return from && to && LinkCurve.between(from.rect, to.rect);
}

/**
 * The rounded box around the note on a line.
 * @param {Point} center
 * @param {string} label
 * @param {TextMeasurer} text
 */
export function labelRect(center, label, text) {
  const { width, height } = text.measureLabel(label);
  return Rect.around(center, width + 2 * LABEL_PADDING_X, height + 2 * LABEL_PADDING_Y);
}

/**
 * @param {Point} p
 * @param {{ at: (t: number) => Point }} curve
 * @param {number} from
 * @param {number} to
 * @param {number} tolerance
 */
function isNear(p, curve, from, to, tolerance) {
  let previous = curve.at(from);
  for (let i = 1; i <= CURVE_SEGMENTS; i++) {
    const next = curve.at(from + ((to - from) * i) / CURVE_SEGMENTS);
    if (distanceToSegment(p, previous, next) <= tolerance) return true;
    previous = next;
  }
  return false;
}

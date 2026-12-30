import { Rect } from './geometry.js';
import { countTopics } from './model.js';

/** @import { Point, Size } from './geometry.js' */
/** @import { Topic } from './model.js' */

/**
 * Sizes text the way it will be drawn. Topics wrap, labels are cut to one line.
 * @typedef {object} TextMeasurer
 * @property {(text: string, depth: number) => Size} measureTopic
 * @property {(text: string) => Size} measureLabel
 */

export const ROOT_COLOR = '#364FC7';

export const BRANCH_COLORS = [
  '#4C6EF5',
  '#12B886',
  '#FA5252',
  '#FF922B',
  '#7048E8',
  '#0CA678',
  '#E64980',
  '#1098AD', // prettier-ignore
];

export const BADGE_RADIUS = 10;
const BADGE_GAP = 3;

const HORIZONTAL_GAP = 48;
const VERTICAL_GAP = 11;
const PADDING_X = 14;
const PADDING_Y = 9;
const BOUNDS_PADDING = 64;

/** A visible topic with its place on the canvas. */
export class TopicBox {
  /** @type {TopicBox[]} */
  children = [];

  /**
   * @param {Topic} topic
   * @param {TopicBox | null} parent
   * @param {-1 | 0 | 1} side
   * @param {string} color
   * @param {Size} size
   */
  constructor(topic, parent, side, color, size) {
    this.topic = topic;
    this.parent = parent;
    /**
     * 0 for the central topic, 1 for its children, and so on.
     * @type {number}
     */
    this.depth = parent ? parent.depth + 1 : 0;
    /** 1 for branches right of the central topic, -1 for left, 0 for the central topic. */
    this.side = side;
    this.color = color;
    this.rect = Rect.around({ x: 0, y: 0 }, size.width, size.height);
    /** The room the topic needs together with everything shown below it. */
    this.branchHeight = this.rect.height;
    /** How many topics are folded away below this one. */
    this.hiddenCount = topic.collapsed ? countTopics(topic) - 1 : 0;
  }

  get id() {
    return this.topic.id;
  }

  /**
   * Centre of the "+N" badge of a collapsed topic.
   * @returns {Point}
   */
  get badgeCenter() {
    const distance = BADGE_RADIUS + BADGE_GAP;
    return {
      x: this.side < 0 ? this.rect.left - distance : this.rect.right + distance,
      y: this.rect.center.y,
    };
  }
}

export class Layout {
  /** @type {Map<string, TopicBox>} */
  #byId;

  /** @param {readonly TopicBox[]} boxes @param {Rect} bounds */
  constructor(boxes, bounds) {
    /** In drawing order: every topic comes after its parent. */
    this.boxes = boxes;
    /** The area taken up by all topics, with some margin. */
    this.bounds = bounds;
    this.#byId = new Map(boxes.map((box) => [box.id, box]));
  }

  /** @param {string | null} id */
  find(id) {
    return (id && this.#byId.get(id)) || null;
  }
}

/**
 * Places topics as MindFlow for Android does: the central topic at the origin, the first half of its branches to the
 * right and the rest to the left.
 * @param {Topic} root
 * @param {TextMeasurer} text
 * @returns {Layout}
 */
export function layOut(root, text) {
  /** @type {TopicBox[]} */
  const boxes = [];
  const rootBox = build(root, null, 0, ROOT_COLOR);
  placeChildren(rootBox, 1);
  placeChildren(rootBox, -1);
  const bounds = boxes.reduce((area, box) => area.union(box.rect), rootBox.rect);
  return new Layout(boxes, bounds.inflate(BOUNDS_PADDING));

  /**
   * @param {Topic} topic
   * @param {TopicBox | null} parent
   * @param {-1 | 0 | 1} side
   * @param {string} inheritedColor
   */
  function build(topic, parent, side, inheritedColor) {
    const { width, height } = text.measureTopic(topic.text || ' ', parent ? parent.depth + 1 : 0);
    const color = topic.colorIndex >= 0 ? branchColor(topic.colorIndex) : inheritedColor;
    const size = { width: width + 2 * PADDING_X, height: height + 2 * PADDING_Y };
    const box = new TopicBox(topic, parent, side, color, size);
    boxes.push(box);
    if (topic.collapsed) return box;

    const rightCount = Math.ceil(topic.children.length / 2);
    box.children = topic.children.map((child, i) =>
      parent ? build(child, box, side, color) : build(child, box, i < rightCount ? 1 : -1, branchColor(i)),
    );
    box.branchHeight = Math.max(box.rect.height, stackHeight(box.children));
    return box;
  }
}

/** @param {number} index */
const branchColor = (index) => BRANCH_COLORS[index % BRANCH_COLORS.length];

/**
 * Stacks the children on one side of their parent, centred on it, then shifts each by its own offset.
 * @param {TopicBox} parent
 * @param {number} side
 */
function placeChildren(parent, side) {
  const children = parent.children.filter((child) => child.side === side);
  let y = parent.rect.center.y - stackHeight(children) / 2;
  for (const child of children) {
    const { width, height } = child.rect;
    const left = side > 0 ? parent.rect.right + HORIZONTAL_GAP : parent.rect.left - HORIZONTAL_GAP - width;
    child.rect = new Rect(left, y + (child.branchHeight - height) / 2, width, height).offset(
      child.topic.offsetX,
      child.topic.offsetY,
    );
    placeChildren(child, side);
    y += child.branchHeight + VERTICAL_GAP;
  }
}

/** @param {readonly TopicBox[]} boxes */
const stackHeight = (boxes) =>
  boxes.reduce((sum, box) => sum + box.branchHeight, VERTICAL_GAP * Math.max(0, boxes.length - 1));

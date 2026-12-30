/** @typedef {{ readonly x: number, readonly y: number }} Point */
/** @typedef {{ readonly width: number, readonly height: number }} Size */

/**
 * @param {number} value
 * @param {number} lowest
 * @param {number} highest
 */
export const clamp = (value, lowest, highest) => Math.max(lowest, Math.min(highest, value));

/** @param {Point} a @param {Point} b */
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/** @param {Point} p @param {Point} a @param {Point} b */
export function distanceToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(p, a);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared, 0, 1);
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

export class Rect {
  /** @param {number} left @param {number} top @param {number} width @param {number} height */
  constructor(left, top, width, height) {
    this.left = left;
    this.top = top;
    this.width = width;
    this.height = height;
  }

  /** @param {Point} center @param {number} width @param {number} height */
  static around(center, width, height) {
    return new Rect(center.x - width / 2, center.y - height / 2, width, height);
  }

  get right() {
    return this.left + this.width;
  }

  get bottom() {
    return this.top + this.height;
  }

  /** @returns {Point} */
  get center() {
    return { x: this.left + this.width / 2, y: this.top + this.height / 2 };
  }

  /** @param {Point} p */
  contains({ x, y }) {
    return x >= this.left && x < this.right && y >= this.top && y < this.bottom;
  }

  /** @param {Rect} other */
  intersects(other) {
    return (
      this.left < other.right && other.left < this.right && this.top < other.bottom && other.top < this.bottom
    );
  }

  /** @param {number} by */
  inflate(by) {
    return new Rect(this.left - by, this.top - by, this.width + 2 * by, this.height + 2 * by);
  }

  /** @param {number} dx @param {number} dy */
  offset(dx, dy) {
    return new Rect(this.left + dx, this.top + dy, this.width, this.height);
  }

  /** @param {Rect} other */
  union(other) {
    const left = Math.min(this.left, other.left);
    const top = Math.min(this.top, other.top);
    return new Rect(
      left,
      top,
      Math.max(this.right, other.right) - left,
      Math.max(this.bottom, other.bottom) - top,
    );
  }
}

/** The S-shaped line from a topic to one of its children. */
export class EdgeCurve {
  /**
   * Leaves the parent on whichever side the child is, also after the child was dragged across.
   * @param {Rect} parent
   * @param {Rect} child
   */
  constructor(parent, child) {
    const isLeft = child.center.x < parent.center.x;
    /** @type {Point} */
    this.start = { x: isLeft ? parent.left : parent.right, y: parent.center.y };
    /** @type {Point} */
    this.end = { x: isLeft ? child.right : child.left, y: child.center.y };
    /** @type {Point} */
    this.middle = { x: (this.start.x + this.end.x) / 2, y: (this.start.y + this.end.y) / 2 };
    /** @type {Point} */
    this.control1 = { x: this.middle.x, y: this.start.y };
    /** @type {Point} */
    this.control2 = { x: this.middle.x, y: this.end.y };
  }

  /** @param {number} t @returns {Point} */
  at(t) {
    const u = 1 - t;
    const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return {
      x: a * this.start.x + (b + c) * this.middle.x + d * this.end.x,
      y: (a + b) * this.start.y + (c + d) * this.end.y,
    };
  }
}

const BEND = 0.18;
const MAX_BEND = 48;

/** The bowed line of a link, running between the borders of two topics. */
export class LinkCurve {
  /** @param {Point} start @param {Point} control @param {Point} end */
  constructor(start, control, end) {
    this.start = start;
    this.control = control;
    this.end = end;
  }

  /**
   * @param {Rect} from
   * @param {Rect} to
   * @returns {LinkCurve | null} Null when the topics touch, leaving no room for a line.
   */
  static between(from, to) {
    const start = borderToward(from, to.center);
    const end = borderToward(to, from.center);
    const length = distance(start, end);
    if (length < 1) return null;

    const bend = Math.min(BEND * length, MAX_BEND);
    const control = {
      x: (start.x + end.x) / 2 - ((end.y - start.y) / length) * bend,
      y: (start.y + end.y) / 2 + ((end.x - start.x) / length) * bend,
    };
    return new LinkCurve(start, control, end);
  }

  get middle() {
    return this.at(0.5);
  }

  /** @param {number} t @returns {Point} */
  at(t) {
    const u = 1 - t;
    const [a, b, c] = [u * u, 2 * u * t, t * t];
    return {
      x: a * this.start.x + b * this.control.x + c * this.end.x,
      y: a * this.start.y + b * this.control.y + c * this.end.y,
    };
  }
}

/**
 * The point where the line from the centre of the rectangle to the target crosses its border.
 * @param {Rect} rect
 * @param {Point} target
 * @returns {Point}
 */
export function borderToward(rect, target) {
  const { x, y } = rect.center;
  const dx = target.x - x;
  const dy = target.y - y;
  if (dx === 0 && dy === 0) return { x, y };
  const t = Math.min(rect.width / 2 / Math.abs(dx), rect.height / 2 / Math.abs(dy));
  return { x: x + dx * t, y: y + dy * t };
}

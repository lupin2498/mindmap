import { clamp, Rect } from './geometry.js';

/** @import { Point, Size } from './geometry.js' */

export const MIN_SCALE = 0.15;
export const MAX_SCALE = 3;
const MAX_FIT_SCALE = 1.4;

/** Which part of the map is on screen: screen = canvas × scale + offset. */
export class Viewport {
  scale = 1;
  x = 0;
  y = 0;

  /** @param {Point} screen @returns {Point} */
  toCanvas(screen) {
    return { x: (screen.x - this.x) / this.scale, y: (screen.y - this.y) / this.scale };
  }

  /**
   * The part of the canvas that a screen of the given size shows.
   * @param {Size} screen
   */
  toCanvasRect({ width, height }) {
    return new Rect(-this.x / this.scale, -this.y / this.scale, width / this.scale, height / this.scale);
  }

  /** @param {Rect} rect */
  toScreen(rect) {
    return new Rect(
      rect.left * this.scale + this.x,
      rect.top * this.scale + this.y,
      rect.width * this.scale,
      rect.height * this.scale,
    );
  }

  /** @param {number} dx @param {number} dy */
  panBy(dx, dy) {
    this.x += dx;
    this.y += dy;
  }

  /**
   * Zooms while keeping what is under the given point of the screen in place.
   * @param {Point} screen
   * @param {number} factor
   */
  zoomAt(screen, factor) {
    // Fitting a huge map can go below MIN_SCALE; zooming must not jump back up from there.
    const lowest = Math.min(MIN_SCALE, this.scale);
    const anchor = this.toCanvas(screen);
    this.scale = clamp(this.scale * factor, lowest, MAX_SCALE);
    this.x = screen.x - anchor.x * this.scale;
    this.y = screen.y - anchor.y * this.scale;
  }

  /**
   * Shows all of the area, centred.
   * @param {Rect} area
   * @param {Size} screen
   */
  fit(area, screen) {
    this.scale = Math.min(MAX_FIT_SCALE, screen.width / area.width, screen.height / area.height);
    this.x = screen.width / 2 - area.center.x * this.scale;
    this.y = screen.height / 2 - area.center.y * this.scale;
  }

  /**
   * Pans just enough to bring the area on screen.
   * @param {Rect} area
   * @param {Size} screen
   * @param {number} margin
   */
  reveal(area, screen, margin) {
    const { left, right, top, bottom } = this.toScreen(area);
    this.panBy(correction(left, right, screen.width, margin), correction(top, bottom, screen.height, margin));
  }
}

/**
 * @param {number} start
 * @param {number} end
 * @param {number} length
 * @param {number} margin
 */
function correction(start, end, length, margin) {
  if (end - start > length - 2 * margin) return length / 2 - (start + end) / 2;
  if (start < margin) return margin - start;
  if (end > length - margin) return length - margin - end;
  return 0;
}

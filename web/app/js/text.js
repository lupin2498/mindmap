/** @import { Point, Size } from './geometry.js' */
/** @typedef {'central' | 'branch' | 'leaf' | 'label' | 'badge'} TextLevel */
/** @typedef {(text: string) => number} WidthOf */

const MAX_TEXT_WIDTH = 190;
const MAX_LABEL_WIDTH = 140;
const LINE_HEIGHT = 1.33;
/** In pixels of the screen. Smaller text cannot be read, but would take most of the time to draw a huge map. */
const MIN_READABLE_SIZE = 3;
const FONTS = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';

/** @type {Record<TextLevel, { size: number, weight: number, color: string }>} */
const STYLES = {
  central: { size: 19, weight: 700, color: '#FFFFFF' },
  branch: { size: 15.5, weight: 400, color: '#FFFFFF' },
  leaf: { size: 14, weight: 400, color: '#343A40' },
  label: { size: 11.5, weight: 400, color: '#495057' },
  badge: { size: 10, weight: 400, color: '#FFFFFF' },
};

/**
 * Sizes and draws all text on the map. Laying out text is by far the slowest part of drawing a map, so the result is
 * kept.
 */
export class TextPainter {
  #context = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'));
  /** @type {Map<string, { lines: string[], width: number, height: number }>} */
  #blocks = new Map();
  /** @type {Map<TextLevel, number>} */
  #capHeights = new Map();

  /** @param {string} text @param {number} depth @returns {Size} */
  measureTopic(text, depth) {
    return this.#block(text, levelOf(depth));
  }

  /** @param {string} text @returns {Size} */
  measureLabel(text) {
    return this.#block(text, 'label');
  }

  /**
   * Draws the text centred on the point.
   * @param {CanvasRenderingContext2D} context
   * @param {string} text
   * @param {TextLevel} level
   * @param {Point} center
   */
  draw(context, text, level, { x, y }) {
    const { size, color } = STYLES[level];
    if (size * context.getTransform().a < MIN_READABLE_SIZE) return;
    const { lines } = this.#block(text, level);
    context.font = fontOf(level);
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    let baseline = y - ((lines.length - 1) / 2) * size * LINE_HEIGHT + this.#capHeight(level) / 2;
    for (const line of lines) {
      context.fillText(line, x, baseline);
      baseline += size * LINE_HEIGHT;
    }
  }

  /** @param {string} text @param {TextLevel} level */
  #block(text, level) {
    const key = `${level} ${text}`;
    let block = this.#blocks.get(key);
    if (!block) {
      this.#context.font = fontOf(level);
      /** @type {WidthOf} */
      const widthOf = (part) => this.#context.measureText(part).width;
      const lines =
        level === 'label' ? [shorten(text, MAX_LABEL_WIDTH, widthOf)] : wrap(text, MAX_TEXT_WIDTH, widthOf);
      block = {
        lines,
        width: Math.max(...lines.map(widthOf)),
        height: lines.length * STYLES[level].size * LINE_HEIGHT,
      };
      this.#blocks.set(key, block);
    }
    return block;
  }

  /** @param {TextLevel} level */
  #capHeight(level) {
    let height = this.#capHeights.get(level);
    if (height === undefined) {
      this.#context.font = fontOf(level);
      height = this.#context.measureText('H').actualBoundingBoxAscent;
      this.#capHeights.set(level, height);
    }
    return height;
  }
}

/** @param {number} depth @returns {TextLevel} */
export const levelOf = (depth) => (depth === 0 ? 'central' : depth === 1 ? 'branch' : 'leaf');

/** @param {TextLevel} level */
const fontOf = (level) => `${STYLES[level].weight} ${STYLES[level].size}px ${FONTS}`;

/**
 * Breaks text into lines, between words where possible.
 * @param {string} text
 * @param {number} maxWidth
 * @param {WidthOf} widthOf
 * @returns {string[]} At least one line.
 */
export function wrap(text, maxWidth, widthOf) {
  return text.split('\n').flatMap((paragraph) => {
    const lines = [];
    let line = '';
    for (const word of words(paragraph)) {
      if (widthOf((line + word).trimEnd()) <= maxWidth) {
        line += word;
        continue;
      }

      if (line.trimEnd() !== '') lines.push(line.trimEnd());
      line = '';
      // A word that is too long even for a line of its own is broken anywhere.
      const parts = widthOf(word.trimEnd()) <= maxWidth ? [word] : characters(word);
      for (const part of parts) {
        if (line !== '' && widthOf((line + part).trimEnd()) > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += part;
      }
    }
    return [...lines, line.trimEnd()];
  });
}

/**
 * Makes text fit on one line, with "…" for what had to go.
 * @param {string} text
 * @param {number} maxWidth
 * @param {WidthOf} widthOf
 */
export function shorten(text, maxWidth, widthOf) {
  const line = text.replaceAll('\n', ' ');
  if (widthOf(line) <= maxWidth) return line;
  let start = '';
  for (const character of characters(line)) {
    if (widthOf(`${start}${character}…`) > maxWidth) break;
    start += character;
  }
  return `${start.trimEnd()}…`;
}

const SPACE = /\s/;
const LETTER = /\p{L}/u;
const DASH_OR_SLASH = /[-–—/]/;
const CHINESE_OR_JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
// What must stay with the character before it, and with the one after it.
const CLOSING = /[\s\p{M}\p{Pe}\p{Pf}ー、。，．！？：；…%]/u;
const OPENING = /[\p{Ps}\p{Pi}]/u;

/**
 * Splits text at every place where a line may end. Spaces stay with the word before them.
 * @param {string} text
 */
function* words(text) {
  let word = '';
  let previous = '';
  for (const character of text) {
    if (previous !== '' && canBreakBetween(previous, character)) {
      yield word;
      word = '';
    }
    word += character;
    previous = character;
  }
  if (word !== '') yield word;
}

/** @param {string} before @param {string} after */
function canBreakBetween(before, after) {
  if (SPACE.test(before)) return !SPACE.test(after);
  if (DASH_OR_SLASH.test(before)) return LETTER.test(after);
  return (
    (CHINESE_OR_JAPANESE.test(before) || CHINESE_OR_JAPANESE.test(after)) &&
    !CLOSING.test(after) &&
    !OPENING.test(before)
  );
}

/**
 * What a reader sees as single characters: an accented letter or an emoji can be several code points.
 * @param {string} text
 * @returns {Iterable<string>}
 */
const characters = (text) =>
  'Segmenter' in Intl ? Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment) : text;

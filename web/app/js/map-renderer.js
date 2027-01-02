import { borderToward } from './geometry.js';
import { edgeCurve, labelRect, linkCurve } from './hit-test.js';
import { BADGE_RADIUS, ROOT_COLOR } from './layout.js';
import { levelOf, TextPainter } from './text.js';

/** @import { LinkCurve, Point, Rect } from './geometry.js' */
/** @import { Layout, TopicBox } from './layout.js' */
/** @import { Link } from './model.js' */

export const CANVAS_COLOR = '#F4F6FB';
const SELECTION_COLOR = ROOT_COLOR;
const LINK_COLOR = '#868E96';
const LEAF_ALPHA = '14';
const GHOST_ALPHA = 'A0';
const ARROW_LENGTH = 8;
/** How far the widest note reaches from the middle of its line. The line can be shorter. */
const NOTE_REACH = 80;

const PICTURE_SCALE = 2;
const PICTURE_MARGIN = 8;
/**
 * The longest side and the largest area, tried in turn because browsers silently draw nothing on a canvas that is too
 * big for them. Maps grow in height, so a low limit on the sides would leave nothing to read on a big one.
 */
const PICTURE_LIMITS = [
  { side: 32767, area: 8192 ** 2 },
  { side: 32767, area: 4096 ** 2 },
  { side: 8192, area: 4096 ** 2 },
  { side: 4096, area: 2048 ** 2 },
];

/** Draws a map, on screen and for export, with the colours and sizes of MindFlow for Android. */
export class MapRenderer {
  text = new TextPainter();

  /**
   * @param {CanvasRenderingContext2D} context
   * @param {Layout} layout
   * @param {readonly Link[]} links
   * @param {{ topicId?: string | null, linkId?: string | null }} selection
   * @param {Rect} visible What lies outside is skipped.
   */
  draw(context, layout, links, { topicId, linkId } = {}, visible = layout.bounds) {
    const boxes = layout.boxes.filter((box) => box.rect.inflate(2 * BADGE_RADIUS + 8).intersects(visible));
    const lines = layout.boxes.flatMap((box) => {
      const curve = edgeCurve(box);
      const area = box.parent?.rect.union(box.rect).inflate(NOTE_REACH);
      return curve && area?.intersects(visible) ? [{ box, curve }] : [];
    });
    const arrows = links.flatMap((link) => {
      const curve = linkCurve(layout, link);
      return curve ? [{ link, curve, isSelected: link.id === linkId }] : [];
    });

    for (const { box, curve } of lines) {
      setStroke(context, box.color, box.depth === 1 ? 3.2 : 2, 'round');
      context.beginPath();
      context.moveTo(curve.start.x, curve.start.y);
      const { control1, control2, end } = curve;
      context.bezierCurveTo(control1.x, control1.y, control2.x, control2.y, end.x, end.y);
      context.stroke();
    }

    for (const { curve, isSelected } of arrows) drawArrow(context, curve, isSelected);
    for (const box of boxes) this.#drawTopic(context, box, box.id === topicId);
    for (const { box, curve } of lines)
      this.#drawLabel(context, box.topic.edgeLabel, curve.middle, box.color);
    for (const { link, curve, isSelected } of arrows) {
      this.#drawLabel(context, link.label, curve.middle, isSelected ? SELECTION_COLOR : LINK_COLOR);
    }
  }

  /**
   * The topic being dragged, as a translucent copy, and the topic that would adopt it.
   * @param {CanvasRenderingContext2D} context
   * @param {TopicBox} dragged
   * @param {number} dx
   * @param {number} dy
   * @param {TopicBox | null} target
   */
  drawDrag(context, dragged, dx, dy, target) {
    if (target) drawFrame(context, target, 6);
    context.fillStyle = dragged.color + GHOST_ALPHA;
    roundRect(context, dragged.rect.offset(dx, dy), 11);
    context.fill();
  }

  /**
   * The link being made: its source, the pointer and the topic under the pointer.
   * @param {CanvasRenderingContext2D} context
   * @param {TopicBox} source
   * @param {Point | null} pointer
   * @param {TopicBox | null} target
   */
  drawNewLink(context, source, pointer, target) {
    drawFrame(context, source, 5);
    if (pointer) {
      const start = borderToward(source.rect, pointer);
      setStroke(context, SELECTION_COLOR, 2.5, 'round', [8, 5]);
      context.beginPath();
      context.moveTo(start.x, start.y);
      context.lineTo(pointer.x, pointer.y);
      context.stroke();
    }
    if (target) drawFrame(context, target, 6);
  }

  /**
   * The whole map as a picture, without selection marks.
   * @param {Layout} layout
   * @param {readonly Link[]} links
   * @returns {Promise<Blob>} A PNG file.
   */
  async toPng(layout, links) {
    const { left, top, width, height } = this.#areaOf(layout, links);
    for (const { side, area } of PICTURE_LIMITS) {
      const scale = Math.min(
        PICTURE_SCALE,
        side / Math.max(width, height),
        Math.sqrt(area / (width * height)),
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(width * scale));
      canvas.height = Math.max(1, Math.floor(height * scale));
      const context = canvas.getContext('2d');
      if (!context) continue;

      context.fillStyle = CANVAS_COLOR;
      context.fillRect(0, 0, canvas.width, canvas.height);
      const isDrawable = context.getImageData(0, 0, 1, 1).data[3] === 255;
      if (isDrawable) {
        context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
        this.draw(context, layout, links);
        const blob = await new Promise((/** @type {BlobCallback} */ resolve) =>
          canvas.toBlob(resolve, 'image/png'),
        );
        if (blob) return blob;
      }
    }
    throw new Error('The browser cannot draw a picture of this size.');
  }

  /**
   * Everything that is drawn. Notes on links can stick out further than the topics.
   * @param {Layout} layout
   * @param {readonly Link[]} links
   * @returns {Rect}
   */
  #areaOf(layout, links) {
    return links.reduce((area, link) => {
      const curve = link.label !== '' && linkCurve(layout, link);
      if (!curve) return area;
      return area.union(labelRect(curve.middle, link.label, this.text).inflate(PICTURE_MARGIN));
    }, layout.bounds);
  }

  /**
   * @param {CanvasRenderingContext2D} context
   * @param {TopicBox} box
   * @param {boolean} isSelected
   */
  #drawTopic(context, box, isSelected) {
    const radius = box.depth === 0 ? 14 : box.depth === 1 ? 11 : 9;
    context.fillStyle = box.depth <= 1 ? box.color : box.color + LEAF_ALPHA;
    roundRect(context, box.rect, radius);
    context.fill();
    if (box.depth > 1) {
      setStroke(context, box.color, 1.5);
      context.stroke();
    }

    this.text.draw(context, box.topic.text, levelOf(box.depth), box.rect.center);
    if (box.hiddenCount > 0) {
      context.fillStyle = box.color;
      context.beginPath();
      context.arc(box.badgeCenter.x, box.badgeCenter.y, BADGE_RADIUS, 0, 2 * Math.PI);
      context.fill();
      this.text.draw(context, `+${box.hiddenCount}`, 'badge', box.badgeCenter);
    }

    if (isSelected) {
      setStroke(context, SELECTION_COLOR, 2.5);
      roundRect(context, box.rect.inflate(4), radius + 4);
      context.stroke();
    }
  }

  /**
   * @param {CanvasRenderingContext2D} context
   * @param {string} label
   * @param {Point} center
   * @param {string} borderColor
   */
  #drawLabel(context, label, center, borderColor) {
    if (label === '') return;
    const rect = labelRect(center, label, this.text);
    context.fillStyle = '#FFFFFF';
    setStroke(context, borderColor, 1);
    roundRect(context, rect, rect.height / 2);
    context.fill();
    context.stroke();
    this.text.draw(context, label, 'label', center);
  }
}

/**
 * @param {CanvasRenderingContext2D} context
 * @param {LinkCurve} curve
 * @param {boolean} isSelected
 */
function drawArrow(context, { start, control, end }, isSelected) {
  const color = isSelected ? SELECTION_COLOR : LINK_COLOR;
  setStroke(context, color, isSelected ? 3 : 2, 'round', [8, 5]);
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.quadraticCurveTo(control.x, control.y, end.x, end.y);
  context.stroke();

  const length = Math.hypot(end.x - control.x, end.y - control.y);
  if (length < 1) return;
  const [dx, dy] = [
    ((end.x - control.x) / length) * ARROW_LENGTH,
    ((end.y - control.y) / length) * ARROW_LENGTH,
  ];
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(end.x, end.y);
  context.lineTo(end.x - dx - dy / 2, end.y - dy + dx / 2);
  context.lineTo(end.x - dx + dy / 2, end.y - dy - dx / 2);
  context.fill();
}

/**
 * @param {CanvasRenderingContext2D} context
 * @param {TopicBox} box
 * @param {number} margin
 */
function drawFrame(context, box, margin) {
  setStroke(context, SELECTION_COLOR, 3, 'butt', [6, 4]);
  roundRect(context, box.rect.inflate(margin), 12);
  context.stroke();
}

/**
 * @param {CanvasRenderingContext2D} context
 * @param {string} color
 * @param {number} width
 * @param {CanvasLineCap} cap
 * @param {number[]} dash
 */
function setStroke(context, color, width, cap = 'butt', dash = []) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = cap;
  context.setLineDash(dash);
}

/**
 * @param {CanvasRenderingContext2D} context
 * @param {Rect} rect
 * @param {number} radius
 */
function roundRect(context, { left, top, width, height }, radius) {
  context.beginPath();
  // Safari before version 16 has square corners only.
  if (context.roundRect) context.roundRect(left, top, width, height, radius);
  else context.rect(left, top, width, height);
}

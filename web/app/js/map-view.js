import { clamp, distance } from './geometry.js';
import { badgeAt, dropTargetAt, edgeAt, linkAt, topicAt } from './hit-test.js';
import { layOut } from './layout.js';
import { CANVAS_COLOR, MapRenderer } from './map-renderer.js';
import { nextTopic } from './topic-navigator.js';
import { isDialogOpen } from './ui.js';
import { Viewport } from './viewport.js';

/** @import { Point, Rect } from './geometry.js' */
/** @import { Layout, TopicBox } from './layout.js' */
/** @import { MindMap } from './model.js' */
/** @import { Direction } from './topic-navigator.js' */

/** How far from a line still counts as on it, and how far a press may move before it becomes a drag. */
const PRECISE = { tolerance: 8, dragDistance: 4 };
const FINGER = { tolerance: 16, dragDistance: 10 };
const LONG_PRESS_TIME = 450;
const MOMENT = 50;
const DOUBLE_TAP_TIME = 350;
const DOUBLE_TAP_DISTANCE = 30;
const WHEEL_LINE = 33;
const REVEAL_MARGIN = 24;
/** Dragging a topic this close to the border moves the map along. */
const EDGE = 40;
const EDGE_SPEED = 0.015;

/**
 * @typedef {object} MapViewListener
 * @property {() => void} onSelect Another topic or link was selected, or nothing is any more.
 * @property {() => void} onZoom
 * @property {() => void} onLinkingEnd Comes before any `onConnect`.
 * @property {(topicId: string) => void} onEdit
 * @property {(topicId: string) => void} onEditEdge The topic is the one at the lower end of the line.
 * @property {(linkId: string) => void} onEditLink
 * @property {(topicId: string) => void} onToggle
 * @property {(topicId: string, dx: number, dy: number) => void} onMove
 * @property {(topicId: string, newParentId: string) => void} onReparent
 * @property {(fromId: string, toId: string) => void} onConnect
 * @property {(at: Point, edgeTopicId: string | null) => void} onMenu What is at the point is selected already.
 */

/**
 * What the pointer is doing. A press becomes a drag, or a pan, when it moves; a finger that stays down for a while
 * holds the topic, to drag it or to open its menu.
 * @typedef {object} Gesture
 * @property {'press' | 'hold' | 'pan' | 'drag' | 'pinch'} kind
 * @property {number} pointerId
 * @property {number} time When it began.
 * @property {Point} start
 * @property {Point} last
 * @property {Point} grabbedAt The start, in canvas units.
 * @property {TopicBox | null} box
 * @property {TopicBox | null} target The topic that would adopt the dragged one.
 * @property {boolean} isFinger
 */

/**
 * Shows a map and turns mouse, touch and wheel input into selection, panning, zooming and edit requests. It never
 * changes the map itself.
 */
export class MapView {
  #canvas;
  #context;
  #listener;
  #renderer = new MapRenderer();
  #viewport = new Viewport();
  #size = { width: 0, height: 0 };

  /** @type {MindMap | null} */
  #map = null;
  /** @type {Layout | null} */
  #layout = null;
  #isFitPending = false;
  /** @type {string | null} */
  #topicId = null;
  /** @type {string | null} */
  #linkId = null;

  /** @type {Map<number, Point>} */
  #fingers = new Map();
  /** @type {Gesture | null} */
  #gesture = null;
  #holdTimer = 0;
  /** What was used last: "mouse", "pen", "touch" or "keyboard". */
  #input = 'keyboard';
  #isMenuSwallowed = false;
  /** Since the map last changed, or the first half of a double click may have been on something else. */
  #clicks = 0;
  /** @type {{ time: number, at: Point } | null} */
  #lastTap = null;

  /** @type {string | null} */
  #linkSourceId = null;
  /** @type {Point | null} */
  #linkPointer = null;

  #frame = 0;
  #frameTime = 0;

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {MapViewListener} listener
   */
  constructor(canvas, listener) {
    this.#canvas = canvas;
    this.#context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
    this.#listener = listener;

    canvas.addEventListener('pointerdown', (event) => this.#onPointerDown(event));
    canvas.addEventListener('pointermove', (event) => this.#onPointerMove(event));
    canvas.addEventListener('pointerup', (event) => this.#onPointerUp(event));
    canvas.addEventListener('pointercancel', (event) => this.#onPointerCancel(event));
    canvas.addEventListener('pointerleave', () => this.#trackLink(null));
    canvas.addEventListener('dblclick', (event) => this.#onDoubleClick(event));
    canvas.addEventListener('contextmenu', (event) => this.#onContextMenu(event));
    canvas.addEventListener('wheel', (event) => this.#onWheel(event), { passive: false });
    canvas.addEventListener('keydown', () => (this.#input = 'keyboard'));
    // Without this, browsers send a click after each tap, which would press what a dialog has put in its place.
    // They complain about attempts to stop a touch while another finger scrolls.
    const stop = (/** @type {TouchEvent} */ event) => event.cancelable && event.preventDefault();
    canvas.addEventListener('touchstart', stop, { passive: false });
    canvas.addEventListener('touchend', stop, { passive: false });

    new ResizeObserver(() => this.#onResize()).observe(canvas);
    // Fires as well when the window moves to a screen with another scale.
    addEventListener('resize', () => this.#redraw());
  }

  get topicId() {
    return this.#topicId;
  }

  get linkId() {
    return this.#linkId;
  }

  /** Whether the user is picking the topic to connect to. */
  get isLinking() {
    return this.#linkSourceId !== null;
  }

  get zoom() {
    return this.#viewport.scale;
  }

  /** @param {MindMap} map */
  open(map) {
    this.#map = null;
    this.show(map);
    this.fitToScreen();
  }

  /**
   * Shows the new state of the open map. The selection stays if it still exists.
   * @param {MindMap} map
   */
  show(map) {
    this.#map = map;
    this.#layout = layOut(map.root, this.#renderer.text);
    this.#clicks = 0;
    this.#lastTap = null;
    this.stop();
    this.#select(this.#topicId, this.#linkId);
  }

  /** Ends whatever the user is in the middle of. */
  stop() {
    this.endLinking();
    this.#endGesture();
  }

  /** @param {string | null} id */
  selectTopic(id) {
    this.#select(id, null);
  }

  /** @param {string | null} id */
  selectLink(id) {
    this.#select(null, id);
  }

  /** @param {Direction} direction */
  selectNext(direction) {
    if (!this.#layout) return;
    const current = this.#layout.find(this.#topicId);
    const next = current ? nextTopic(this.#layout, current, direction) : this.#layout.boxes[0];
    if (!next) return;
    this.selectTopic(next.id);
    this.revealSelection();
  }

  /** Scrolls just enough to have the selected topic on screen. */
  revealSelection() {
    const box = this.#layout?.find(this.#topicId);
    if (!box) return;
    this.#viewport.reveal(box.rect, this.#size, REVEAL_MARGIN);
    this.#redraw();
  }

  fitToScreen() {
    if (!this.#layout) return;
    this.#isFitPending = this.#size.width === 0 || this.#size.height === 0;
    if (this.#isFitPending) return;
    this.#viewport.fit(this.#layout.bounds, this.#size);
    this.#onZoomed();
  }

  /** @param {number} factor */
  zoomBy(factor) {
    this.#viewport.zoomAt({ x: this.#size.width / 2, y: this.#size.height / 2 }, factor);
    this.#onZoomed();
  }

  /** Starts connecting the selected topic: the next click picks the other end. */
  beginLinking() {
    if (this.#topicId === null) return;
    this.#linkSourceId = this.#topicId;
    this.#linkPointer = null;
    this.#canvas.style.cursor = 'crosshair';
    this.#redraw();
  }

  endLinking() {
    if (!this.isLinking) return;
    this.#linkSourceId = null;
    this.#canvas.style.cursor = '';
    this.#redraw();
    this.#listener.onLinkingEnd();
  }

  /**
   * Where a topic is, in the coordinates of the window.
   * @param {string | null} id
   * @returns {Rect | null}
   */
  screenRectOf(id) {
    const box = this.#layout?.find(id);
    if (!box) return null;
    const { left, top } = this.#canvas.getBoundingClientRect();
    return this.#viewport.toScreen(box.rect).offset(left, top);
  }

  /** The whole map as a PNG file, whatever part of it is on screen. */
  async toPng() {
    if (!this.#layout || !this.#map) throw new Error('No map is open.');
    return this.#renderer.toPng(this.#layout, this.#map.links);
  }

  /** @param {PointerEvent} event */
  #onPointerDown(event) {
    this.#input = event.pointerType;
    this.#canvas.focus({ preventScroll: true });
    if (!this.#layout) return;
    const at = this.#positionOf(event);

    if (event.pointerType === 'touch') {
      this.#fingers.set(event.pointerId, at);
      if (this.#fingers.size > 1) {
        if (this.#fingers.size === 2) this.#startGesture('pinch', event, at);
        return;
      }
    } else if (event.button === 2) {
      // A right click that cancels linking should not open a menu as well.
      this.#isMenuSwallowed = this.isLinking;
      this.endLinking();
      return;
    }
    if (this.#gesture || event.button > 1) return;

    const gesture = this.#startGesture(event.button === 1 ? 'pan' : 'press', event, at);
    if (event.button === 1) event.preventDefault(); // or the browser starts scrolling by itself
    if (gesture.isFinger) {
      this.#awaitHold(LONG_PRESS_TIME);
    } else if (gesture.kind === 'press') {
      this.#clicks++;
      if (gesture.box && !this.isLinking) this.selectTopic(gesture.box.id);
    }
  }

  /** @param {PointerEvent} event */
  #onPointerMove(event) {
    const at = this.#positionOf(event);
    const gesture = this.#gesture;
    if (this.#fingers.has(event.pointerId)) {
      const before = this.#pinch();
      this.#fingers.set(event.pointerId, at);
      if (gesture?.kind === 'pinch') {
        const after = this.#pinch();
        this.#viewport.panBy(after.center.x - before.center.x, after.center.y - before.center.y);
        if (before.spread > 0 && after.spread > 0)
          this.#viewport.zoomAt(after.center, after.spread / before.spread);
        this.#onZoomed();
        return;
      }
    }

    if (event.pointerType !== 'touch') this.#trackLink(at);
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (event.buttons === 0 && !gesture.isFinger) {
      this.#endGesture(); // The button went up where the browser did not see it.
      return;
    }

    const { dragDistance } = gesture.isFinger ? FINGER : PRECISE;
    if (
      (gesture.kind === 'press' || gesture.kind === 'hold') &&
      distance(gesture.start, at) >= dragDistance
    ) {
      clearTimeout(this.#holdTimer);
      // A finger that does not hold a topic first moves the map, or there would be no way around on a small screen.
      const isDrag =
        gesture.box?.parent && !this.isLinking && (!gesture.isFinger || isHeld(gesture, event.timeStamp));
      gesture.kind = isDrag ? 'drag' : 'pan';
      if (!this.isLinking) this.#canvas.style.cursor = 'grabbing';
    }
    if (gesture.kind === 'pan') {
      this.#viewport.panBy(at.x - gesture.last.x, at.y - gesture.last.y);
      this.#redraw();
    }
    gesture.last = at;
    if (gesture.kind === 'drag') this.#trackDrag(gesture);
  }

  /** @param {PointerEvent} event */
  #onPointerUp(event) {
    const gesture = this.#gesture;
    this.#fingers.delete(event.pointerId);
    if (gesture?.kind === 'pinch') {
      this.#endPinch();
      return;
    }
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    this.#endGesture();

    const { kind, box, target, grabbedAt } = gesture;
    // If a key has opened a dialog since the press began, only a dragged topic is still to be put down.
    if (isDialogOpen() && kind !== 'drag') return;
    const at = this.#positionOf(event);
    if (isHeld(gesture, event.timeStamp)) {
      this.#openMenu(at, FINGER.tolerance);
    } else if (kind === 'press' || kind === 'hold') {
      this.#tap(at, event.timeStamp, gesture.isFinger);
    } else if (kind === 'drag' && box) {
      const { x, y } = this.#viewport.toCanvas(at);
      if (target) this.#listener.onReparent(box.id, target.id);
      else this.#listener.onMove(box.id, x - grabbedAt.x, y - grabbedAt.y);
    }
  }

  /** @param {PointerEvent} event */
  #onPointerCancel(event) {
    this.#fingers.delete(event.pointerId);
    if (this.#gesture?.kind === 'pinch') this.#endPinch();
    else if (this.#gesture?.pointerId === event.pointerId) this.#endGesture();
  }

  /** @param {MouseEvent} event */
  #onDoubleClick(event) {
    if (this.#input === 'mouse' && this.#clicks >= 2 && !this.isLinking) {
      this.#doubleTap(this.#positionOf(event), PRECISE.tolerance);
    }
  }

  /** @param {MouseEvent} event */
  #onContextMenu(event) {
    event.preventDefault();
    if (this.#input === 'touch') return; // has its own way, see #onHold
    if (this.#isMenuSwallowed) {
      this.#isMenuSwallowed = false;
      return;
    }

    if (this.#input === 'keyboard') {
      const rect = this.screenRectOf(this.#topicId);
      const { left, top } = this.#canvas.getBoundingClientRect();
      this.#listener.onMenu(
        rect ? { x: rect.center.x, y: rect.bottom } : { x: left + EDGE, y: top + EDGE },
        null,
      );
      return;
    }
    this.#endGesture(); // On a Mac, Control and a click is a right click.
    this.#openMenu(this.#positionOf(event), PRECISE.tolerance);
  }

  /** @param {WheelEvent} event */
  #onWheel(event) {
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE : 1;
    const [dx, dy] = [event.deltaX * unit, event.deltaY * unit];
    if (event.ctrlKey || event.metaKey) {
      // Two fingers on a touchpad send many small steps, a wheel sends big ones.
      this.#viewport.zoomAt(this.#positionOf(event), Math.exp(-clamp(dy, -14, 14) / 100));
      this.#onZoomed();
    } else {
      if (event.shiftKey && dx === 0) this.#viewport.panBy(-dy, 0);
      else this.#viewport.panBy(-dx, -dy);
      if (this.#gesture?.kind === 'drag') this.#trackDrag(this.#gesture);
      this.#redraw();
    }
  }

  #onResize() {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (width === 0 || height === 0) return; // The page is hidden.
    if (!this.#isFitPending) {
      this.#viewport.panBy((width - this.#size.width) / 2, (height - this.#size.height) / 2);
    }
    this.#size = { width, height };
    if (this.#isFitPending) this.fitToScreen();
    // At once, because changing the size of a canvas clears it.
    this.#draw();
  }

  /**
   * Waits to see whether the finger stays where it is.
   * @param {number} time
   */
  #awaitHold(time) {
    const due = performance.now() + time;
    this.#holdTimer = window.setTimeout(() => {
      // Being late means that the page was busy. The browser then needs a moment to tell what the finger did meanwhile.
      if (performance.now() - due > MOMENT) this.#awaitHold(MOMENT);
      else this.#onHold();
    }, time);
  }

  /** A finger has been down for a while without moving. */
  #onHold() {
    const gesture = this.#gesture;
    if (gesture?.kind !== 'press' || this.isLinking) return;
    gesture.kind = 'hold';
    navigator.vibrate?.(15);
    if (gesture.box) this.selectTopic(gesture.box.id);
    this.#redraw();
  }

  /**
   * @param {Point} at
   * @param {number} time When it was, which may be a while ago if the page was busy.
   * @param {boolean} isFinger
   */
  #tap(at, time, isFinger) {
    const { tolerance } = isFinger ? FINGER : PRECISE;
    if (this.isLinking) {
      this.#finishLinking(at);
      return;
    }

    const last = this.#lastTap;
    this.#lastTap = { time, at };
    const isSecond =
      last && time - last.time < DOUBLE_TAP_TIME && distance(last.at, at) < DOUBLE_TAP_DISTANCE;
    if (isSecond && this.#input !== 'mouse') {
      this.#lastTap = null;
      this.#doubleTap(at, tolerance);
      return;
    }

    const { layout, p } = this.#hit(at);
    const collapsed = badgeAt(layout, p);
    if (collapsed) this.#listener.onToggle(collapsed.id);
    else this.#selectAt(at, tolerance, true);
  }

  /**
   * @param {Point} at
   * @param {number} tolerance
   */
  #doubleTap(at, tolerance) {
    const edgeTopicId = this.#selectAt(at, tolerance);
    if (this.#topicId !== null) {
      this.#listener.onEdit(this.#topicId);
    } else if (this.#linkId !== null) {
      this.#listener.onEditLink(this.#linkId);
    } else if (edgeTopicId !== null) {
      this.#listener.onEditEdge(edgeTopicId);
    } else {
      this.#viewport.zoomAt(at, this.zoom < 1.2 ? 1.5 : 0.6);
      this.#onZoomed();
    }
  }

  /**
   * @param {Point} at
   * @param {number} tolerance
   */
  #openMenu(at, tolerance) {
    const edgeTopicId = this.#selectAt(at, tolerance);
    const { left, top } = this.#canvas.getBoundingClientRect();
    this.#listener.onMenu({ x: at.x + left, y: at.y + top }, edgeTopicId);
  }

  /**
   * Selects the topic or link at the point, or nothing.
   * @param {Point} at
   * @param {number} tolerance
   * @param {boolean} isEdgeSelected Whether a line selects the topic at its lower end.
   * @returns {string | null} That topic, if the point is on a parent-child line.
   */
  #selectAt(at, tolerance, isEdgeSelected = false) {
    const { layout, links, p } = this.#hit(at);
    const text = this.#renderer.text;
    const topic = topicAt(layout, p);
    const link = topic ? null : linkAt(layout, links, text, p, tolerance / this.zoom);
    const edge = topic || link ? null : edgeAt(layout, text, p, tolerance / this.zoom);
    this.#select((topic ?? (isEdgeSelected ? edge : null))?.id ?? null, link?.id ?? null);
    return edge?.id ?? null;
  }

  /** @param {Point} at */
  #hit(at) {
    if (!this.#layout || !this.#map) throw new Error('No map is open.');
    return { layout: this.#layout, links: this.#map.links, p: this.#viewport.toCanvas(at) };
  }

  /**
   * @param {string | null} topicId
   * @param {string | null} linkId
   */
  #select(topicId, linkId) {
    const topic = this.#layout?.find(topicId)?.topic;
    const link = this.#map?.links.find(({ id }) => id === linkId);
    const isSame = this.#topicId === (topic?.id ?? null) && this.#linkId === (link?.id ?? null);
    this.#topicId = topic?.id ?? null;
    this.#linkId = link?.id ?? null;
    this.#redraw();
    if (!isSame) this.#listener.onSelect();
  }

  /**
   * @param {Gesture['kind']} kind
   * @param {PointerEvent} event
   * @param {Point} at
   */
  #startGesture(kind, event, at) {
    this.#endGesture();
    const { layout, p } = this.#hit(at);
    this.#canvas.setPointerCapture(event.pointerId);
    this.#gesture = {
      kind,
      pointerId: event.pointerId,
      time: event.timeStamp,
      start: at,
      last: at,
      grabbedAt: p,
      box: topicAt(layout, p),
      target: null,
      isFinger: event.pointerType === 'touch',
    };
    return this.#gesture;
  }

  #endGesture() {
    clearTimeout(this.#holdTimer);
    if (!this.#gesture) return;
    this.#gesture = null;
    if (!this.isLinking) this.#canvas.style.cursor = '';
    this.#redraw();
  }

  /** The finger that stays down goes on moving the map. */
  #endPinch() {
    if (!this.#gesture || this.#fingers.size > 1) return;
    const [finger] = this.#fingers;
    if (finger) {
      const [pointerId, at] = finger;
      this.#gesture = { ...this.#gesture, kind: 'pan', pointerId, start: at, last: at };
    } else {
      this.#endGesture();
    }
  }

  #pinch() {
    const [a, b = a] = this.#fingers.values();
    return { center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: distance(a, b) };
  }

  /** @param {Gesture} gesture */
  #trackDrag(gesture) {
    const { layout, p } = this.#hit(gesture.last);
    gesture.target = gesture.box && dropTargetAt(layout, gesture.box, p);
    this.#redraw();
  }

  /** @param {Point | null} at */
  #trackLink(at) {
    if (!this.isLinking) return;
    this.#linkPointer = at && this.#viewport.toCanvas(at);
    this.#redraw();
  }

  #linkTarget() {
    const target = this.#layout && this.#linkPointer && topicAt(this.#layout, this.#linkPointer);
    return target?.id === this.#linkSourceId ? null : target;
  }

  /** @param {Point} at */
  #finishLinking(at) {
    this.#linkPointer = this.#viewport.toCanvas(at);
    const [sourceId, targetId] = [this.#linkSourceId, this.#linkTarget()?.id];
    this.endLinking();
    if (sourceId && targetId) this.#listener.onConnect(sourceId, targetId);
  }

  /** @param {MouseEvent} event @returns {Point} */
  #positionOf(event) {
    const { left, top } = this.#canvas.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }

  #onZoomed() {
    if (this.#gesture?.kind === 'drag') this.#trackDrag(this.#gesture);
    this.#redraw();
    this.#listener.onZoom();
  }

  #redraw() {
    this.#frame ||= requestAnimationFrame((time) => {
      this.#frame = 0;
      this.#scrollAtEdge(time);
      this.#draw();
    });
  }

  /**
   * Moves the map while a topic is held at the border of the screen.
   * @param {number} time
   */
  #scrollAtEdge(time) {
    const elapsed = Math.min(time - this.#frameTime, 50);
    this.#frameTime = time;
    const gesture = this.#gesture;
    if (gesture?.kind !== 'drag') return;
    const [dx, dy] = [
      intoEdge(gesture.last.x, this.#size.width) * EDGE_SPEED * elapsed,
      intoEdge(gesture.last.y, this.#size.height) * EDGE_SPEED * elapsed,
    ];
    if (dx === 0 && dy === 0) return;
    this.#viewport.panBy(dx, dy);
    this.#trackDrag(gesture);
  }

  #draw() {
    const { width, height } = this.#size;
    if (!this.#layout || !this.#map || width === 0) return;
    const ratio = devicePixelRatio;
    const [pixelWidth, pixelHeight] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (this.#canvas.width !== pixelWidth || this.#canvas.height !== pixelHeight) {
      this.#canvas.width = pixelWidth;
      this.#canvas.height = pixelHeight;
    }

    const context = this.#context;
    const { x, y, scale } = this.#viewport;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = CANVAS_COLOR;
    context.fillRect(0, 0, pixelWidth, pixelHeight);
    context.setTransform(scale * ratio, 0, 0, scale * ratio, x * ratio, y * ratio);
    const visible = this.#viewport.toCanvasRect(this.#size);
    this.#renderer.draw(
      context,
      this.#layout,
      this.#map.links,
      { topicId: this.#topicId, linkId: this.#linkId },
      visible,
    );

    const gesture = this.#gesture;
    if (gesture?.box?.parent && (gesture.kind === 'hold' || gesture.kind === 'drag')) {
      const p = this.#viewport.toCanvas(gesture.last);
      const [dx, dy] = [p.x - gesture.grabbedAt.x, p.y - gesture.grabbedAt.y];
      this.#renderer.drawDrag(context, gesture.box, dx, dy, gesture.target);
    }
    const source = this.#layout.find(this.#linkSourceId);
    if (source) this.#renderer.drawNewLink(context, source, this.#linkPointer, this.#linkTarget());
  }
}

/**
 * How deep a position is in the zone along the border, positive at the start and negative at the end.
 * @param {number} position
 * @param {number} length
 */
const intoEdge = (position, length) =>
  clamp(EDGE - position, 0, EDGE) - clamp(position - (length - EDGE), 0, EDGE);

/**
 * Whether a finger had been held in its place by that time. A busy page gets to know late what a finger did, maybe only after
 * it has taken it for held.
 * @param {Gesture} gesture
 * @param {number} time
 */
const isHeld = (gesture, time) => gesture.kind === 'hold' && time - gesture.time >= LONG_PRESS_TIME;

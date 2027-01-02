/* Maps as JSON, in the format of MindFlow for Android and for Windows, so files can go from one to the other. */

import { AUTO_COLOR, newId } from './model.js';

/** @import { Link, MindMap, Topic } from './model.js' */

/** Browsers cannot store maps with many more levels than this, which no app makes anyway. */
const MAX_LEVELS = 500;

/** The text is not a MindFlow map. */
export class NotAMapError extends Error {}

/**
 * The map as it is written to a file and to the browser's storage. Empty notes are left out.
 * @param {MindMap} map
 */
export const toPlain = (map) => ({
  id: map.id,
  title: map.title,
  updatedAt: map.updatedAt,
  root: topicToPlain(map.root),
  links: map.links.map(({ id, fromId, toId, label }) => ({ id, fromId, toId, ...(label && { label }) })),
});

/**
 * @param {Topic} topic
 * @returns {object}
 */
const topicToPlain = ({ id, text, colorIndex, collapsed, offsetX, offsetY, children, edgeLabel }) => ({
  id,
  text,
  colorIndex,
  collapsed,
  offsetX,
  offsetY,
  children: children.map(topicToPlain),
  ...(edgeLabel && { edgeLabel }),
});

/**
 * Checks everything, because files can come from anywhere.
 * @param {unknown} value
 * @returns {MindMap}
 * @throws {NotAMapError}
 */
export function fromPlain(value) {
  const map = object(value);
  /** @type {Set<string>} */
  const ids = new Set();
  const root = topicFromPlain(map.root, ids);
  return {
    id: mapId(map.id),
    title: text(map.title),
    updatedAt: number(map.updatedAt, Date.now()),
    root,
    links: list(map.links).flatMap((link) => linkFromPlain(link, ids)),
  };
}

/**
 * The maps in a file, which holds either one map or a backup of several.
 * @param {string} json
 * @returns {MindMap[]}
 * @throws {NotAMapError}
 */
export function mapsFromJson(json) {
  try {
    const value = JSON.parse(json);
    /** @type {MindMap[]} */
    const maps = Array.isArray(value?.maps) ? value.maps.map(fromPlain) : [fromPlain(value)];
    if (maps.some(({ root }) => levelsOf(root) > MAX_LEVELS)) throw new NotAMapError('Too many levels.');
    return maps;
  } catch (error) {
    // Broken JSON, or more levels than can even be counted.
    throw error instanceof NotAMapError ? error : new NotAMapError(String(error));
  }
}

/**
 * @param {Topic} topic
 * @returns {number}
 */
const levelsOf = ({ children }) =>
  children.reduce((levels, child) => Math.max(levels, 1 + levelsOf(child)), 1);

/** @param {readonly MindMap[]} maps */
export const backupToJson = (maps) => JSON.stringify({ app: 'MindFlow', maps: maps.map(toPlain) });

/**
 * Whether two maps differ in more than the time they were saved.
 * @param {MindMap} a
 * @param {MindMap} b
 */
export const isSameContent = (a, b) =>
  JSON.stringify(toPlain({ ...a, updatedAt: 0 })) === JSON.stringify(toPlain({ ...b, updatedAt: 0 }));

/**
 * @param {unknown} value
 * @param {Set<string>} ids Collects the ids, to find links that lead nowhere.
 * @returns {Topic}
 */
function topicFromPlain(value, ids) {
  const topic = object(value);
  const id = name(topic.id);
  if (ids.has(id)) throw new NotAMapError(`Two topics have the id "${id}".`);
  ids.add(id);
  return {
    id,
    text: text(topic.text ?? ''),
    colorIndex: Math.max(AUTO_COLOR, Math.trunc(number(topic.colorIndex, AUTO_COLOR))),
    collapsed: topic.collapsed === true,
    offsetX: number(topic.offsetX, 0),
    offsetY: number(topic.offsetY, 0),
    children: list(topic.children).map((child) => topicFromPlain(child, ids)),
    edgeLabel: text(topic.edgeLabel ?? ''),
  };
}

/**
 * @param {unknown} value
 * @param {Set<string>} ids
 * @returns {Link[]} Nothing if an end is missing, or both are the same.
 */
function linkFromPlain(value, ids) {
  const { id, fromId, toId, label } = object(value);
  if (typeof fromId !== 'string' || typeof toId !== 'string') return [];
  if (fromId === toId || !ids.has(fromId) || !ids.has(toId)) return [];
  return [{ id: typeof id === 'string' && id ? id : newId(), fromId, toId, label: text(label ?? '') }];
}

/**
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
function object(value) {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return /** @type {Record<string, unknown>} */ (value);
  }
  throw new NotAMapError('A part of the map is missing.');
}

/**
 * @param {unknown} value
 * @returns {unknown[]}
 */
function list(value) {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value;
  throw new NotAMapError('A list in the map is something else.');
}

/** @param {unknown} value */
function text(value) {
  if (typeof value === 'string') return value;
  throw new NotAMapError('A text in the map is missing.');
}

/** Strict, because it becomes part of an address. @param {unknown} value */
function mapId(value) {
  if (/^[\w-]+$/.test(text(value))) return text(value);
  throw new NotAMapError('The id of the map is not one that MindFlow makes.');
}

/** @param {unknown} value */
function name(value) {
  if (text(value) !== '') return text(value);
  throw new NotAMapError('An id in the map is empty.');
}

/**
 * @param {unknown} value
 * @param {number} otherwise
 */
const number = (value, otherwise) =>
  typeof value === 'number' && Number.isFinite(value) ? value : otherwise;

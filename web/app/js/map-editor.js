import { isSameContent } from './json.js';
import { countTopics, findParent, findTopic, newId, newTopic } from './model.js';

/** @import { Link, MindMap, Topic } from './model.js' */

const UNDO_LIMIT = 50;

/** All edits to an open map. Each one is a single undo step; an edit without effect is none. */
export class MapEditor {
  #map;
  #onChange;
  /** @type {MindMap[]} */
  #undo = [];
  /** @type {MindMap[]} */
  #redo = [];

  /**
   * @param {MindMap} map
   * @param {() => void} onChange Called after every edit, undo and redo.
   */
  constructor(map, onChange) {
    this.#map = map;
    this.#onChange = onChange;
  }

  /** The map as it is now. */
  get map() {
    return this.#map;
  }

  get canUndo() {
    return this.#undo.length > 0;
  }

  get canRedo() {
    return this.#redo.length > 0;
  }

  /** Not an undo step: undo and redo bring back topics and links only. @param {string} title */
  rename(title) {
    this.#map = { ...this.#map, title };
    this.#onChange();
  }

  /**
   * @param {string} parentId
   * @param {string} text
   * @returns {string} The id of the new topic.
   */
  addChild(parentId, text) {
    const child = newTopic(text);
    const { root } = this.#map;
    const parent = findTopic(root, parentId) ?? root;
    this.#editTopic(parent.id, ({ children }) => ({ collapsed: false, children: [...children, child] }));
    return child.id;
  }

  /**
   * Adds a topic right after the given one; the central topic gets a child instead.
   * @param {string} topicId
   * @param {string} text
   * @returns {string} The id of the new topic.
   */
  addSibling(topicId, text) {
    const parent = findParent(this.#map.root, topicId);
    if (!parent) return this.addChild(this.#map.root.id, text);

    const sibling = newTopic(text);
    this.#editTopic(parent.id, ({ children }) => ({
      children: children.flatMap((child) => (child.id === topicId ? [child, sibling] : [child])),
    }));
    return sibling.id;
  }

  /** @param {string} topicId @param {string} text */
  setText(topicId, text) {
    this.#editTopic(topicId, () => ({ text }));
  }

  /** @param {string} topicId @param {number} colorIndex */
  setColor(topicId, colorIndex) {
    this.#editTopic(topicId, () => ({ colorIndex }));
  }

  /** @param {string} topicId @param {string} edgeLabel */
  setEdgeLabel(topicId, edgeLabel) {
    this.#editTopic(topicId, () => ({ edgeLabel }));
  }

  /** @param {string} topicId */
  toggleCollapsed(topicId) {
    this.#editTopic(topicId, ({ children, collapsed }) =>
      children.length > 0 ? { collapsed: !collapsed } : {},
    );
  }

  /** @param {string} topicId @param {number} dx @param {number} dy */
  moveBy(topicId, dx, dy) {
    this.#editTopic(topicId, ({ offsetX, offsetY }) => ({ offsetX: offsetX + dx, offsetY: offsetY + dy }));
  }

  /**
   * Moves a branch under another topic. Ignored if that topic is inside the branch itself.
   * @param {string} topicId
   * @param {string} newParentId
   */
  reparent(topicId, newParentId) {
    const { root } = this.#map;
    const topic = findTopic(root, topicId);
    if (!topic || topic === root || !findTopic(root, newParentId) || findTopic(topic, newParentId)) return;

    const moved = { ...topic, offsetX: 0, offsetY: 0 };
    this.#edit(
      withTopic(withoutTopic(root, topicId), newParentId, ({ children }) => ({
        collapsed: false,
        children: [...children, moved],
      })),
    );
  }

  /** Puts every dragged topic back in its automatic position. */
  autoArrange() {
    this.#edit(withoutOffsets(this.#map.root));
  }

  /**
   * Deletes a topic with everything below it. The central topic stays.
   * @param {string} topicId
   * @returns {string | null} The id of the parent, or null if nothing was deleted.
   */
  deleteTopic(topicId) {
    const parent = findParent(this.#map.root, topicId);
    if (!parent) return null;
    this.#edit(withoutTopic(this.#map.root, topicId));
    return parent.id;
  }

  /**
   * @param {string} fromId
   * @param {string} toId
   * @returns {string | null} The id of the new link, or null if the two are already joined by a link or as parent
   * and child.
   */
  connect(fromId, toId) {
    const { root, links } = this.#map;
    const isJoined =
      fromId === toId ||
      links.some(
        (link) =>
          (link.fromId === fromId && link.toId === toId) || (link.fromId === toId && link.toId === fromId),
      ) ||
      findParent(root, fromId)?.id === toId ||
      findParent(root, toId)?.id === fromId;
    if (isJoined) return null;

    const link = { id: newId(), fromId, toId, label: '' };
    this.#edit(root, [...links, link]);
    return link.id;
  }

  /** @param {string} linkId @param {string} label */
  setLinkLabel(linkId, label) {
    const { root, links } = this.#map;
    if (links.some((link) => link.id === linkId && link.label !== label)) {
      this.#edit(
        root,
        links.map((link) => (link.id === linkId ? { ...link, label } : link)),
      );
    }
  }

  /** @param {string} linkId */
  deleteLink(linkId) {
    const { root, links } = this.#map;
    if (links.some((link) => link.id === linkId)) {
      this.#edit(
        root,
        links.filter((link) => link.id !== linkId),
      );
    }
  }

  undo() {
    this.#restore(this.#undo, this.#redo);
  }

  redo() {
    this.#restore(this.#redo, this.#undo);
  }

  /**
   * Takes over what another window has saved, as an undo step unless only the name is new. Does not report a
   * change, because there is nothing to save.
   * @param {MindMap} map
   */
  takeOver(map) {
    if (!isSameContent({ ...map, title: this.#map.title }, this.#map)) this.#remember();
    this.#map = map;
  }

  /**
   * @param {string} topicId
   * @param {(topic: Topic) => Partial<Topic>} change
   */
  #editTopic(topicId, change) {
    this.#edit(withTopic(this.#map.root, topicId, change));
  }

  /**
   * @param {Topic} root
   * @param {readonly Link[]} links
   */
  #edit(root, links = this.#map.links) {
    if (root === this.#map.root && links === this.#map.links) return;
    this.#remember();

    // Links go with the topics they lead to.
    const isShrunk = countTopics(root) < countTopics(this.#map.root);
    this.#map = {
      ...this.#map,
      root,
      links: isShrunk
        ? links.filter((link) => findTopic(root, link.fromId) && findTopic(root, link.toId))
        : links,
    };
    this.#onChange();
  }

  #remember() {
    this.#undo.push(this.#map);
    if (this.#undo.length > UNDO_LIMIT) this.#undo.shift();
    this.#redo = [];
  }

  /** @param {MindMap[]} from @param {MindMap[]} to */
  #restore(from, to) {
    const map = from.pop();
    if (!map) return;
    to.push(this.#map);
    this.#map = { ...this.#map, root: map.root, links: map.links };
    this.#onChange();
  }
}

/**
 * A copy of the tree with one topic changed, or the same tree if that makes no difference.
 * @param {Topic} topic
 * @param {string} id
 * @param {(topic: Topic) => Partial<Topic>} change
 * @returns {Topic}
 */
function withTopic(topic, id, change) {
  if (topic.id !== id) return withChildren(topic, (child) => withTopic(child, id, change));
  const next = { ...topic, ...change(topic) };
  const isSame = Object.entries(topic).every(
    ([key, value]) => next[/** @type {keyof Topic} */ (key)] === value,
  );
  return isSame ? topic : next;
}

/**
 * @param {Topic} topic
 * @param {string} id
 * @returns {Topic}
 */
function withoutTopic(topic, id) {
  return topic.children.some((child) => child.id === id)
    ? { ...topic, children: topic.children.filter((child) => child.id !== id) }
    : withChildren(topic, (child) => withoutTopic(child, id));
}

/**
 * @param {Topic} topic
 * @returns {Topic}
 */
function withoutOffsets(topic) {
  const next = withChildren(topic, withoutOffsets);
  return next.offsetX === 0 && next.offsetY === 0 ? next : { ...next, offsetX: 0, offsetY: 0 };
}

/**
 * @param {Topic} topic
 * @param {(child: Topic) => Topic} change
 * @returns {Topic}
 */
function withChildren(topic, change) {
  const children = topic.children.map(change);
  return children.every((child, i) => child === topic.children[i]) ? topic : { ...topic, children };
}

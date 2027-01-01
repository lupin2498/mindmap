/*
 * A map is made of plain objects that are never changed: an edit makes new ones for what is different and
 * shares the rest. Undo can therefore simply keep the old map.
 */

/**
 * One topic and, through `children`, the branch below it.
 * @typedef {{
 *   readonly id: string,
 *   readonly text: string,
 *   readonly colorIndex: number,
 *   readonly collapsed: boolean,
 *   readonly offsetX: number,
 *   readonly offsetY: number,
 *   readonly children: readonly Topic[],
 *   readonly edgeLabel: string,
 * }} Topic
 * `colorIndex` is an index into BRANCH_COLORS or AUTO_COLOR. The offset is how far the user has dragged the topic
 * away from its automatic position. `edgeLabel` is the note on the line to the parent.
 */

/**
 * A dashed arrow between two topics that are not parent and child.
 * @typedef {{
 *   readonly id: string,
 *   readonly fromId: string,
 *   readonly toId: string,
 *   readonly label: string,
 * }} Link
 */

/**
 * @typedef {{
 *   readonly id: string,
 *   readonly title: string,
 *   readonly updatedAt: number,
 *   readonly root: Topic,
 *   readonly links: readonly Link[],
 * }} MindMap
 * `updatedAt` is the time of the last save, in milliseconds since 1970.
 */

/** Value of `colorIndex` for a topic that takes its branch's colour. */
export const AUTO_COLOR = -1;

export const newId = () => crypto.randomUUID();

/**
 * @param {string} text
 * @returns {Topic}
 */
export const newTopic = (text) => ({
  id: newId(),
  text,
  colorIndex: AUTO_COLOR,
  collapsed: false,
  offsetX: 0,
  offsetY: 0,
  children: [],
  edgeLabel: '',
});

/**
 * @param {string} title
 * @param {string} rootText
 * @returns {MindMap}
 */
export const newMap = (title, rootText) => ({
  id: newId(),
  title,
  updatedAt: 0,
  root: newTopic(rootText),
  links: [],
});

/**
 * @param {Topic} topic
 * @param {string | null} id
 * @returns {Topic | null}
 */
export function findTopic(topic, id) {
  if (topic.id === id) return topic;
  for (const child of topic.children) {
    const found = findTopic(child, id);
    if (found) return found;
  }
  return null;
}

/**
 * @param {Topic} topic
 * @param {string} id
 * @returns {Topic | null}
 */
export function findParent(topic, id) {
  for (const child of topic.children) {
    if (child.id === id) return topic;
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

/**
 * How many topics the branch has, including its own.
 * @param {Topic} topic
 * @returns {number}
 */
export const countTopics = (topic) => topic.children.reduce((count, child) => count + countTopics(child), 1);

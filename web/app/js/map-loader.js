/* Brings in maps from files on this device: backups, and what MindFlow for Windows or for the web has stored. */

import { droppedFiles, pickFiles } from './files.js';
import { t } from './i18n.js';
import { isSameContent, mapsFromJson, NotAMapError } from './json.js';
import { newId } from './model.js';
import {
  askWhatToLoad,
  byId,
  choose,
  dialogClosed,
  DOUBLE_CLICK_TIME,
  errorText,
  hideMessage,
  isDialogOpen,
  isTouch,
  mapDetails,
  pressedKeys,
  showMessage,
} from './ui.js';

/** @import { EditorPage } from './editor-page.js' */
/** @import { MindMap } from './model.js' */
/** @import { MapStore } from './store.js' */

const SLOW = 400;
const RESULT_TIME = 8000;

/** @typedef {File | FileSystemFileHandle} Source */

/** A map in a file, and the one here with the same id. @typedef {{ map: MindMap, own: MindMap }} Pair */

export class MapLoader {
  #store;
  #editor;
  #show;
  #isChoosing = false;
  #last = Promise.resolve();

  /**
   * @param {MapStore} store
   * @param {EditorPage} editor
   * @param {(id: string | null) => Promise<void>} show Goes to the map, or to the list for null.
   */
  constructor(store, editor, show) {
    this.#store = store;
    this.#editor = editor;
    this.#show = show;

    // Files can be dropped anywhere, and texts into text boxes. Browsers would leave the app for anything else.
    addEventListener('dragover', (event) => {
      const isText = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
      if (!event.dataTransfer || (isText && !hasFiles(event.dataTransfer))) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = hasFiles(event.dataTransfer) ? 'copy' : 'none';
    });
    addEventListener('drop', async (event) => {
      if (!event.dataTransfer || !hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      this.load(await droppedFiles(event.dataTransfer));
    });

    // Instead of the browser's own way to open files, which leaves the app.
    document.addEventListener('keydown', (event) => {
      if (pressedKeys(event) !== 'Ctrl+O') return;
      event.preventDefault();
      if (!event.repeat && !isDialogOpen()) this.choose();
    });

    // Files that the user opens with the installed app.
    const { launchQueue } = /** @type {{ launchQueue?: LaunchQueue }} */ (/** @type {unknown} */ (window));
    launchQueue?.setConsumer(({ files }) => {
      if (files.length > 0) this.load(files);
    });
  }

  /** Lets the user choose files or a folder. */
  async choose() {
    // Phones have no folders of maps, as only the app for Windows makes one.
    const answer = isTouch() ? 'files' : await askWhatToLoad();
    if (!answer || this.#isChoosing) return;
    // For the second tap of a double tap, browsers would ask once more. Not all of them tell if the user picks none.
    this.#isChoosing = true;
    setTimeout(() => (this.#isChoosing = false), DOUBLE_CLICK_TIME);
    const files = await pickFiles(byId('file-picker', HTMLInputElement), answer === 'folder');
    this.#isChoosing = false;
    this.load(files);
  }

  /**
   * Adds the maps in the files to the ones here, after all that is going on already.
   * @param {readonly Source[]} files
   */
  load(files) {
    this.#last = this.#last
      .then(dialogClosed)
      .then(() => this.#load(files))
      .catch((error) => {
        console.error(error);
        showMessage(t('save_failed', errorText(error)));
      });
    return this.#last;
  }

  /** @param {readonly Source[]} files */
  async #load(files) {
    let isSlow = false;
    const timer = setTimeout(() => {
      isSlow = true;
      showMessage(t('loading'), undefined, Infinity);
    }, SLOW);
    const { maps, rejected } = await readMaps(files);
    clearTimeout(timer);
    if (isSlow) hideMessage();
    if (maps.length === 0) {
      showMessage(rejected.length === 1 ? reasonFor(rejected[0]) : t('no_maps_found'));
      return;
    }
    // Or what the user is typing by now, or could not save before, would later replace the same map from a file.
    await dialogClosed();
    if (!(await this.#editor.saveChanges())) return;

    /** @type {MindMap[]} */
    const added = [];
    /** @type {Pair[]} */
    const different = [];
    for (const map of maps) {
      const own = await this.#store.load(map.id);
      if (!own) added.push(map);
      else if (!isSameContent(own, map)) different.push({ map, own });
    }
    const sameCount = maps.length - added.length - different.length;

    let onlyId = maps.length === 1 && rejected.length === 0 ? maps[0].id : null;
    if (different.length > 0) {
      const answer = await askAboutDifferent(different);
      if (answer === null) return;
      const isReplacing = answer === 'first';
      const chosen = different.map(isReplacing ? replacement : copy);
      added.push(...chosen);
      if (onlyId) onlyId = chosen[0].id;
    }

    await this.#store.put(...added);
    // At once, or the next change of the open map would bring its old version back.
    for (const map of added) this.#editor.takeOver(map);
    await dialogClosed(); // or what the user is typing by now would be lost.
    await this.#show(onlyId);
    if (onlyId) return;
    const results = [
      ...(added.length > 0 ? [t('maps_loaded', added.length)] : []),
      ...(sameCount > 0 ? [t('maps_same', sameCount)] : []),
      ...(rejected.length === 1 ? [reasonFor(rejected[0])] : []),
      ...(rejected.length > 1 ? [t('files_skipped', rejected.length)] : []),
    ];
    showMessage(results.join('. '), undefined, RESULT_TIME);
  }
}

/** @param {DataTransfer} transfer */
const hasFiles = ({ types }) => types.includes('Files');

/** A file without maps, and what is wrong with it. @typedef {{ name: string, error: unknown }} Rejected */

/**
 * @param {readonly Source[]} files
 * @returns {Promise<{ maps: MindMap[], rejected: Rejected[] }>} Each map once. If several files have it, such as
 * backups of different days, it is the version that was saved last.
 */
export async function readMaps(files) {
  /** @type {Map<string, MindMap>} */
  const maps = new Map();
  /** @type {Rejected[]} */
  const rejected = [];
  for (const source of files) {
    try {
      const file = 'getFile' in source ? await source.getFile() : source;
      for (const map of mapsFromJson(await file.text())) {
        const other = maps.get(map.id);
        if (!other || other.updatedAt < map.updatedAt) maps.set(map.id, map);
      }
    } catch (error) {
      console.warn(`${source.name}:`, error);
      rejected.push({ name: source.name, error });
    }
  }
  return { maps: [...maps.values()], rejected };
}

/** @param {Rejected} file */
const reasonFor = ({ name, error }) =>
  error instanceof NotAMapError ? t('not_a_map', name) : t('file_unreadable', name, errorText(error));

/**
 * @param {Pair[]} pairs
 * @returns {Promise<'first' | 'second' | null>} First: replace the ones here, second: keep both.
 */
function askAboutDifferent(pairs) {
  const [{ map, own }] = pairs;
  const newerCount = pairs.filter((pair) => pair.map.updatedAt > pair.own.updatedAt).length;
  const isOne = pairs.length === 1;
  return choose({
    heading: t('map_differs'),
    question: isOne ? t('map_differs_question', map.title) : t('maps_differ_question', pairs.length),
    note: isOne
      ? t('map_versions', mapDetails(map), mapDetails(own))
      : t('maps_versions', newerCount, pairs.length - newerCount),
    first: t('replace'),
    second: t('keep_both'),
  });
}

/** @param {Pair} pair @returns {MindMap} */
const replacement = ({ map, own }) =>
  // Windows that show the map tell by the time that there is another version.
  map.updatedAt === own.updatedAt ? { ...map, updatedAt: map.updatedAt + 1 } : map;

/** @param {Pair} pair @returns {MindMap} */
const copy = ({ map }) => ({ ...map, id: newId(), title: t('title_from_file', map.title) });

/**
 * Not in all browsers, and not in the types of TypeScript.
 * @typedef {{ setConsumer(consumer: (launch: { files: readonly FileSystemFileHandle[] }) => void): void }} LaunchQueue
 */

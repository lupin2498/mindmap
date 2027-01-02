import { fromPlain, toPlain } from './json.js';

/** @import { MindMap } from './model.js' */

// Every site of the same user on GitHub Pages shares these names.
const DATABASE = 'mindflow';
const MAPS = 'maps';

/** Keeps the maps in this browser, in the same form as in files. */
export class MapStore {
  /** @type {Promise<IDBDatabase> | null} */
  #database = null;
  #channel = new BroadcastChannel(DATABASE);
  #isKept = false;

  /** @param {() => void} listener Called when another window has saved or deleted a map. */
  onChangeElsewhere(listener) {
    this.#channel.addEventListener('message', listener);
  }

  /** @returns {Promise<MindMap[]>} All readable maps, most recently saved first. */
  async loadAll() {
    const values = await this.#run('readonly', (maps) => maps.getAll());
    return values.flatMap((value) => read(value) ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /**
   * @param {string} id
   * @returns {Promise<MindMap | null>} Null if it is missing or unreadable.
   */
  async load(id) {
    const value = await this.#run('readonly', (maps) => maps.get(id));
    return value === undefined ? null : read(value);
  }

  /**
   * @param {MindMap} map
   * @returns {Promise<MindMap>} The map with the time of saving.
   */
  async save(map) {
    const saved = savedNow(map);
    await this.put(saved);
    return saved;
  }

  /**
   * Reads and saves in one go. A window that got the map in between would bring the old title back.
   * @param {string} id
   * @param {string} title
   * @returns {Promise<boolean>} Whether the map is still there.
   */
  async rename(id, title) {
    let isThere = false;
    await this.#run('readwrite', (maps) => {
      const request = maps.get(id);
      request.onsuccess = () => {
        const map = request.result && read(request.result);
        isThere = Boolean(map);
        if (map) maps.put(toPlain(savedNow({ ...map, title })));
      };
      return request;
    });
    if (isThere) this.#saved();
    return isThere;
  }

  /**
   * Keeps maps without changing the time of saving. If there is no space for all of them, it keeps none.
   * @param {...MindMap} maps
   */
  async put(...maps) {
    if (maps.length === 0) return;
    await this.#run('readwrite', (stored) => {
      const requests = maps.map((map) => stored.put(toPlain(map)));
      return requests[requests.length - 1];
    });
    this.#saved();
  }

  /** @param {string} id */
  async delete(id) {
    await this.#run('readwrite', (maps) => maps.delete(id));
    this.#channel.postMessage('delete');
  }

  #saved() {
    this.#channel.postMessage('put');
    if (this.#isKept) return;
    this.#isKept = true;
    // Asks the browser not to clear the maps when it runs out of space.
    navigator.storage?.persist?.().catch(console.warn);
  }

  /**
   * @template T
   * @param {IDBTransactionMode} mode
   * @param {(maps: IDBObjectStore) => IDBRequest<T>} work
   * @returns {Promise<T>}
   */
  async #run(mode, work) {
    // A window that is closed now still stores this, but is gone by then. The others get to read it after that.
    const announce = () => this.#channel.postMessage(mode);
    if (mode === 'readwrite') addEventListener('pagehide', announce);
    try {
      return await transact(await this.#open(), mode, work);
    } catch (error) {
      // Browsers lose the connection now and then, such as iPhones while the app is in the background.
      console.warn('Trying again with a new connection:', error);
      this.#database = null;
      return await transact(await this.#open(), mode, work);
    } finally {
      removeEventListener('pagehide', announce);
    }
  }

  #open() {
    this.#database ??= openDatabase();
    return this.#database;
  }
}

/** @param {MindMap} map */
function savedNow(map) {
  // Never the same time twice, because windows tell by the time whether they show the newest version.
  const now = Date.now();
  return { ...map, updatedAt: now === map.updatedAt ? now + 1 : now };
}

/** @param {unknown} value */
function read(value) {
  try {
    return fromPlain(value);
  } catch (error) {
    console.warn('Skipping an unreadable map:', error);
    return null;
  }
}

/** @returns {Promise<IDBDatabase>} */
const openDatabase = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(MAPS, { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      // Lets a newer version of the app in another window change the database.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });

/**
 * @template T
 * @param {IDBDatabase} database
 * @param {IDBTransactionMode} mode
 * @param {(maps: IDBObjectStore) => IDBRequest<T>} work
 * @returns {Promise<T>}
 */
const transact = (database, mode, work) =>
  new Promise((resolve, reject) => {
    const transaction = database.transaction(MAPS, mode);
    const request = work(transaction.objectStore(MAPS));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    // Does not wait for this page to hear of the result, so closing it right after an edit loses nothing.
    // Work that goes on with the result still needs the transaction.
    if (!request.onsuccess) transaction.commit?.();
  });

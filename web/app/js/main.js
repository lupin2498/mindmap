import { EditorPage } from './editor-page.js';
import { getLanguage, preferredLanguage, setLanguage, t } from './i18n.js';
import { keepOnDevice, update } from './install.js';
import { ListPage } from './list-page.js';
import { MapLoader } from './map-loader.js';
import { getSetting, setSetting } from './settings.js';
import { MapStore } from './store.js';
import { byId, errorText, fillTexts, hideMessage, showMessage } from './ui.js';

/** @import { Language } from './i18n.js' */
/** @import { MindMap } from './model.js' */

const LANGUAGE_KEY = 'mindflow.language';

const listPage = byId('list-page', HTMLElement);
const editorPage = byId('editor-page', HTMLElement);
const store = new MapStore();
/** Exported for tests. */
export const editor = new EditorPage(store, leaveEditor);
const loader = new MapLoader(store, editor, goTo);
const list = new ListPage(store, goTo, () => loader.choose());

let isUpdateReady = false;
let isLeaving = false;
let routeCount = 0;

/** @param {string | null} id */
const addressOf = (id) => (id === null ? '#/' : `#/map/${id}`);

/** The id of the map that the address is about, or null. */
const addressedId = () => /^#\/map\/([\w-]+)$/.exec(location.hash)?.[1] ?? null;

/**
 * Goes to a map, or to the list for null, and waits until it shows what is stored now.
 * @param {string | null} id
 */
async function goTo(id) {
  if (id !== addressedId()) history.pushState(null, '', addressOf(id));
  await route();
}

/** Shows what the address says: one map, or else the list. */
async function route() {
  const count = ++routeCount;
  const id = addressedId();
  const openId = editor.mapId;
  if (id !== null && id === openId) {
    isLeaving = false;
    await editor.refresh();
    return;
  }

  const map = id === null ? '' : await load(id);
  if (count !== routeCount) return; // The user has gone elsewhere meanwhile.
  // Not before, because the open map can still change while the next one is read.
  const canLeave = openId === null || (await editor.canLeave());
  if (count !== routeCount) return;
  isLeaving = false;
  if (!canLeave) {
    history.pushState({ isAfterList: id === null }, '', addressOf(openId));
    return;
  }

  if (typeof map === 'object') {
    if (!listPage.hidden) history.replaceState({ isAfterList: true }, '');
    showPage(editorPage);
    editor.open(map);
    // It can have changed since it was read, such as while the user was asked about the last one.
    await editor.refresh();
  } else {
    if (id !== null) history.replaceState(null, '', addressOf(null));
    editor.close();
    showPage(listPage);
    document.title = t('app_name');
    offerUpdate();
    if (map) showMessage(map);
    await list.reload(openId);
  }
}

/**
 * The map to show, or else the message that says why there is none.
 * @param {string} id
 * @returns {Promise<MindMap | string>}
 */
async function load(id) {
  try {
    return (await store.load(id)) ?? t('map_not_found');
  } catch (error) {
    return t('load_failed', errorText(error));
  }
}

/** @param {HTMLElement} page */
function showPage(page) {
  hideMessage();
  // A dialog asks about the page that opened it.
  for (const dialog of document.querySelectorAll('dialog')) dialog.close();
  listPage.hidden = page !== listPage;
  editorPage.hidden = page !== editorPage;
}

function leaveEditor() {
  if (isLeaving) return; // One more step back would leave the app.
  isLeaving = true;
  if (history.state?.isAfterList) history.back();
  else location.replace(addressOf(null));
}

/** @param {Language} language */
function applyLanguage(language) {
  setLanguage(language);
  fillTexts();
  list.fillTexts();
  editor.fillTexts();
  offerUpdate();
}

/** Shows what other windows have changed. */
function refresh() {
  if (editor.mapId !== null) editor.refresh();
  else list.reload();
}

/** Only on the start page, not in the middle of work on a map. */
function offerUpdate() {
  if (!isUpdateReady || listPage.hidden) return;
  showMessage(t('update_ready'), { text: t('update'), run: update }, Infinity);
}

byId('language', HTMLElement).onclick = () => {
  const language = getLanguage() === 'vi' ? 'en' : 'vi';
  setSetting(LANGUAGE_KEY, language);
  applyLanguage(language);
};
addEventListener('hashchange', route);
addEventListener('keydown', (event) => {
  // While it is down, it would go on to press the button that deletes, in the question that it has just opened.
  const isHeldEnter = event.key === 'Enter' && event.repeat;
  if (isHeldEnter && !(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
});
addEventListener('beforeunload', (event) => {
  if (editor.hasUnsavedChanges) event.preventDefault();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
store.onChangeElsewhere(refresh);

const savedLanguage = getSetting(LANGUAGE_KEY);
applyLanguage(savedLanguage === 'vi' || savedLanguage === 'en' ? savedLanguage : preferredLanguage());
byId('starting', HTMLElement).remove();
route();
keepOnDevice(() => {
  isUpdateReady = true;
  offerUpdate();
});

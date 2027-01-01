import { EditorPage } from './editor-page.js';
import { getLanguage, preferredLanguage, setLanguage, t } from './i18n.js';
import { keepOnDevice, update } from './install.js';
import { ListPage } from './list-page.js';
import { MapStore } from './store.js';
import { byId, errorText, fillTexts, hideMessage, showMessage } from './ui.js';

/** @import { Language } from './i18n.js' */
/** @import { MindMap } from './model.js' */

const LANGUAGE_KEY = 'mindflow.language';

const listPage = byId('list-page', HTMLElement);
const editorPage = byId('editor-page', HTMLElement);
const store = new MapStore();
const list = new ListPage(store, (id) => (location.hash = addressOf(id)));
/** Exported for tests. */
export const editor = new EditorPage(store, leaveEditor);

let isUpdateReady = false;
let routeCount = 0;

/** @param {string} id */
const addressOf = (id) => `#/map/${id}`;

/** Shows what the address says: one map, or else the list. */
async function route() {
  const id = /^#\/map\/([\w-]+)$/.exec(location.hash)?.[1] ?? null;
  const openId = editor.mapId;
  if (id !== null && id === openId) return;
  const count = ++routeCount;
  if (openId !== null && !(await editor.canLeave())) {
    history.pushState({ isAfterList: true }, '', addressOf(openId));
    return;
  }

  const map = id === null ? null : await load(id);
  if (count !== routeCount) return; // The user has gone elsewhere meanwhile.
  if (map) {
    if (!listPage.hidden) history.replaceState({ isAfterList: true }, '');
    showPage(editorPage);
    editor.open(map);
  } else {
    if (id !== null) history.replaceState(null, '', '#/');
    editor.close();
    showPage(listPage);
    document.title = t('app_name');
    offerUpdate();
    if (id !== null) showMessage(t('map_not_found'));
    await list.reload(openId);
  }
}

/**
 * @param {string} id
 * @returns {Promise<MindMap | null>}
 */
async function load(id) {
  try {
    return await store.load(id);
  } catch (error) {
    showMessage(t('load_failed', errorText(error)));
    return null;
  }
}

/** @param {HTMLElement} page */
function showPage(page) {
  hideMessage();
  listPage.hidden = page !== listPage;
  editorPage.hidden = page !== editorPage;
}

function leaveEditor() {
  if (history.state?.isAfterList) history.back();
  else location.replace('#/');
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
  localStorage.setItem(LANGUAGE_KEY, language);
  applyLanguage(language);
};
addEventListener('hashchange', route);
addEventListener('beforeunload', (event) => {
  if (editor.hasUnsavedChanges) event.preventDefault();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
store.onChangeElsewhere(refresh);

const savedLanguage = localStorage.getItem(LANGUAGE_KEY);
applyLanguage(savedLanguage === 'vi' || savedLanguage === 'en' ? savedLanguage : preferredLanguage());
byId('starting', HTMLElement).remove();
route();
keepOnDevice(() => {
  isUpdateReady = true;
  offerUpdate();
});

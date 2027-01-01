import { deliver, fileName, isAppleTouch } from './files.js';
import { t } from './i18n.js';
import { canInstall, install, onInstallable } from './install.js';
import { backupToJson, toPlain } from './json.js';
import { newMap } from './model.js';
import { getSetting, setSetting } from './settings.js';
import {
  askText,
  bindCommands,
  byId,
  confirmLoss,
  element,
  errorText,
  iconButton,
  isDialogOpen,
  mapDetails,
  pressedKeys,
  showMenu,
  showMessage,
} from './ui.js';

/** @import { MindMap } from './model.js' */
/** @import { MapStore } from './store.js' */
/** @import { Command } from './ui.js' */

const OFFER_CLOSED_KEY = 'mindflow.installOfferClosed';

/** What a card shows. @typedef {{ id: string, title: string, subtitle: string }} Card */

/** The start page: all maps, most recently changed first. */
export class ListPage {
  #page = byId('list-page', HTMLElement);
  #cardList = byId('maps', HTMLUListElement);
  #store;
  #openMap;
  #loadMaps;
  /** @type {Card[] | null} */
  #cards = null;

  /** @type {Record<string, Command>} */
  #commands = {
    create: { text: 'new_map', icon: 'add', run: () => this.#create() },
    more: { text: 'more_options', icon: 'more', run: () => this.#showMenu() },
    load: { text: 'load_maps', icon: 'open', shortcut: 'Ctrl+O', run: () => this.#loadMaps() },
    backUp: { text: 'back_up', icon: 'archive', run: () => this.#backUp() },
    install: { text: 'install', icon: 'install', run: () => this.#install() },
    closeOffer: { text: 'close', icon: 'close', run: () => this.#closeOffer() },
  };

  /**
   * @param {MapStore} store
   * @param {(id: string) => void} openMap
   * @param {() => void} loadMaps Lets the user choose maps from files.
   */
  constructor(store, openMap, loadMaps) {
    this.#store = store;
    this.#openMap = openMap;
    this.#loadMaps = loadMaps;
    document.addEventListener('keydown', (event) => this.#onKeyDown(event));
    byId('load-first', HTMLElement).onclick = loadMaps;
    byId('install', HTMLElement).onclick = () => this.#install();
    onInstallable(() => this.#showOffer());
  }

  /** Puts in the texts of the current language. */
  fillTexts() {
    bindCommands(this.#page, this.#commands);
    this.#showOffer();
    if (this.#cards) this.reload();
  }

  /**
   * Shows what is stored now.
   * @param {string | null} [focusId] The map to go to; otherwise the list stays where the user has left it.
   */
  async reload(focusId) {
    /** @type {MindMap[]} */
    let maps;
    try {
      maps = await this.#store.loadAll();
    } catch (error) {
      showMessage(t('load_failed', errorText(error)));
      return;
    }

    const cards = maps.map((map) => ({ id: map.id, title: map.title, subtitle: mapDetails(map) }));
    if (JSON.stringify(cards) !== JSON.stringify(this.#cards)) {
      const focusedId = this.#focusedCard?.id;
      this.#cards = cards;
      this.#cardList.replaceChildren(...cards.map((card) => this.#cardElement(card)));
      byId('empty-hint', HTMLElement).hidden = cards.length > 0;
      this.#focus(focusedId, { preventScroll: true });
    }
    if (focusId) this.#focus(focusId);
  }

  /** @param {string | undefined} id @param {FocusOptions} [options] */
  #focus(id, options) {
    this.#links[this.#cards?.findIndex((card) => card.id === id) ?? -1]?.focus(options);
  }

  get #links() {
    return Array.from(this.#cardList.querySelectorAll('a'));
  }

  get #focusedCard() {
    const index = this.#links.findIndex((link) => link.parentElement?.contains(document.activeElement));
    return this.#cards?.[index] ?? null;
  }

  /** @param {Card} card */
  #cardElement(card) {
    /** @type {Command[]} */
    const items = [
      { text: 'rename', icon: 'edit', shortcut: 'F2', run: () => this.#rename(card) },
      { text: 'save_file', icon: 'save', run: () => this.#saveFile(card) },
      { text: 'delete', icon: 'delete', shortcut: 'Delete', run: () => this.#delete(card) },
    ];
    const more = iconButton({ text: 'more_options', icon: 'more', run: () => showMenu(items, more) });
    const link = element(
      'a',
      { href: `#/map/${card.id}`, draggable: false },
      element('strong', { textContent: card.title }),
      element('span', { textContent: card.subtitle }),
    );
    const oncontextmenu = (/** @type {MouseEvent} */ event) => {
      event.preventDefault();
      showMenu(items, event.button === 2 ? { x: event.clientX, y: event.clientY } : more);
    };
    return element('li', { className: 'card', oncontextmenu }, link, more);
  }

  /** @param {KeyboardEvent} event */
  #onKeyDown(event) {
    if (this.#page.hidden || isDialogOpen()) return;
    const keys = pressedKeys(event);
    const card = this.#focusedCard;
    if (keys === 'Ctrl+N')
      this.#create(); // Only installed apps get this one.
    else if (keys === 'F2' && card) this.#rename(card);
    else if (keys === 'Delete' && card) this.#delete(card);
    else if (!this.#moveFocus(keys)) return;
    event.preventDefault();
  }

  /** @param {string} keys */
  #moveFocus(keys) {
    const links = this.#links;
    const top = (/** @type {Element} */ link) => link.getBoundingClientRect().top;
    const columns = links.filter((link) => top(link) === top(links[0])).length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[keys];
    if (step === undefined) return false;
    const current = this.#cards?.findIndex(({ id }) => id === this.#focusedCard?.id) ?? -1;
    links[current < 0 ? 0 : current + step]?.focus();
    return true;
  }

  async #create() {
    const defaultTitle = t('default_map_title');
    const title = await askText({
      heading: t('new_map'),
      hint: t('map_name_hint'),
      text: defaultTitle,
      ok: t('create'),
    });
    if (title === null) return;
    await this.#tryChange(async () => {
      const { id } = await this.#store.save(newMap(title || defaultTitle, t('central_topic')));
      this.#openMap(id);
    });
  }

  /** @param {Card} card */
  async #rename({ id, title }) {
    const newTitle = await askText({
      heading: t('rename'),
      hint: t('map_name_hint'),
      text: title,
      ok: t('ok'),
    });
    if (!newTitle || newTitle === title) return;
    await this.#tryChange(async () => {
      const map = await this.#store.load(id);
      if (map) await this.#store.save({ ...map, title: newTitle });
      else showMessage(t('map_not_found'));
    });
    await this.reload(id);
  }

  /** @param {Card} card */
  async #delete({ id, title }) {
    if (!(await confirmLoss(t('delete'), t('delete_map_confirm', title), t('delete')))) return;
    const cards = this.#cards ?? [];
    const index = cards.findIndex((card) => card.id === id);
    await this.#tryChange(() => this.#store.delete(id));
    await this.reload((cards[index + 1] ?? cards[index - 1])?.id);
  }

  /** @param {Card} card */
  async #saveFile({ id }) {
    await this.#tryChange(async () => {
      const map = await this.#store.load(id);
      if (map) await saveMapFile(map);
      else showMessage(t('map_not_found'));
    });
  }

  async #backUp() {
    await this.#tryChange(async () => {
      const json = backupToJson(await this.#store.loadAll());
      await saveJson(json, fileName(t('backup_name'), 'json'));
    });
  }

  /** @param {() => Promise<void>} change */
  async #tryChange(change) {
    try {
      await change();
    } catch (error) {
      console.error(error);
      showMessage(t('save_failed', errorText(error)));
    }
  }

  #showMenu() {
    const { load, backUp, install: installApp } = this.#commands;
    const items = [
      load,
      ...(this.#cards?.length ? [backUp] : []),
      ...(canInstall() ? [null, installApp] : []),
    ];
    showMenu(items, byId('list-more', HTMLElement));
  }

  async #install() {
    await install();
    this.#showOffer();
  }

  #showOffer() {
    byId('install-offer-text', HTMLElement).textContent = t(
      isAppleTouch ? 'install_offer_ios' : 'install_offer',
    );
    byId('install', HTMLElement).textContent = t(isAppleTouch ? 'install_how' : 'install');
    byId('install-offer', HTMLElement).hidden = !canInstall() || getSetting(OFFER_CLOSED_KEY) !== null;
  }

  #closeOffer() {
    setSetting(OFFER_CLOSED_KEY, 'true');
    this.#showOffer();
  }
}

/** @param {MindMap} map */
export const saveMapFile = (map) => saveJson(JSON.stringify(toPlain(map)), fileName(map.title, 'json'));

/** @param {string} json @param {string} name */
async function saveJson(json, name) {
  const isDownload = await deliver(new File([json], name, { type: 'application/json' }));
  if (isDownload) showMessage(t('file_saved'));
}

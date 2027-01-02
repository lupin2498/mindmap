import { canShare, deliver, fileName, share } from './files.js';
import { t } from './i18n.js';
import { isSameContent } from './json.js';
import { saveMapFile } from './list-page.js';
import { MapEditor } from './map-editor.js';
import { MapView } from './map-view.js';
import { countTopics, findTopic } from './model.js';
import {
  askText,
  bindCommands,
  byId,
  confirmLoss,
  DOUBLE_CLICK_TIME,
  errorText,
  hideMessage,
  isDialogOpen,
  pickColor,
  pressedKeys,
  showMenu,
  showMessage,
  skipDoubleClick,
} from './ui.js';

/** @import { Point } from './geometry.js' */
/** @import { TextKey } from './i18n.js' */
/** @import { MindMap, Topic } from './model.js' */
/** @import { MapStore } from './store.js' */
/** @import { Command } from './ui.js' */

const ZOOM_STEP = 1.25;
/** What goes on while the keys are held down. All else happens once. */
const REPEATED_KEYS = /^(Arrow\w+|Ctrl\+(Shift\+)?[ZY+=_-])$/;

/** The page with one open map and its commands. Every change is saved at once. */
export class EditorPage {
  #page = byId('editor-page', HTMLElement);
  #canvas = byId('map', HTMLCanvasElement);
  #store;
  #leave;
  /** @type {MapEditor | null} */
  #editor = null;

  #savedAt = 0;
  #isDirty = false;
  #isDrawingPicture = false;
  /** Whether the user has typed letters since the last command, although no text box is open. */
  #isTyping = false;
  /** @type {Promise<boolean> | null} */
  #saving = null;

  /** Public for tests. */
  view = new MapView(this.#canvas, {
    onSelect: () => this.#updateButtons(),
    onZoom: () => (byId('zoom-reset', HTMLElement).textContent = `${Math.round(this.view.zoom * 100)}%`),
    onLinkingEnd: hideMessage,
    onEdit: (topicId) => this.#editText(topicId),
    onEditEdge: (topicId) => this.#editEdge(topicId),
    onEditLink: (linkId) => this.#editLink(linkId),
    onToggle: (topicId) => this.#editor?.toggleCollapsed(topicId),
    onMove: (topicId, dx, dy) => this.#editor?.moveBy(topicId, dx, dy),
    onReparent: (topicId, newParentId) => {
      this.#editor?.reparent(topicId, newParentId);
      this.view.revealSelection();
    },
    onConnect: (fromId, toId) => this.#connect(fromId, toId),
    onMenu: (at, edgeTopicId) => this.#showMapMenu(at, edgeTopicId),
  });

  #commands = {
    back: command('back', 'back', 'Alt+←', () => this.#leave()),
    undo: command('undo', 'undo', 'Ctrl+Z', () => this.#editor?.undo()),
    redo: command('redo', 'redo', 'Ctrl+Y', () => this.#editor?.redo()),
    arrange: command('auto_arrange', 'arrange', '', () => this.#editor?.autoArrange()),
    fit: command('fit_screen', 'fit', 'Ctrl+0', () => this.view.fitToScreen()),
    export: command('export_png', 'export', 'Ctrl+E', () => this.#export()),
    more: command('more_options', 'more', '', () => this.#showMoreMenu()),
    rename: command('rename', 'edit', '', () => this.#rename()),
    saveFile: command('save_file', 'save', '', () => this.#saveFile()),
    addChild: command('add_child', 'addChild', 'Tab', () => this.#addChild()),
    addSibling: command('add_sibling', 'addSibling', 'Enter', () => this.#addSibling()),
    edit: command('edit', 'edit', 'F2', () => this.#edit()),
    color: command('pick_color', 'palette', '', () => this.#pickColor()),
    link: command('add_link', 'link', 'Ctrl+L', () => this.#beginLinking()),
    collapse: command('collapse_toggle', 'collapse', 'Space', () => this.#toggleCollapsed()),
    delete: command('delete', 'delete', 'Delete', () => this.#delete()),
    zoomOut: command('zoom_out', 'remove', 'Ctrl+-', () => this.view.zoomBy(1 / ZOOM_STEP)),
    zoomIn: command('zoom_in', 'add', 'Ctrl++', () => this.view.zoomBy(ZOOM_STEP)),
  };

  /** @type {Record<string, (() => void) | undefined>} */
  #keys = {
    Tab: this.#commands.addChild.run,
    Insert: this.#commands.addChild.run,
    Enter: this.#commands.addSibling.run,
    F2: this.#commands.edit.run,
    Delete: this.#commands.delete.run,
    Backspace: this.#commands.delete.run,
    Space: this.#commands.collapse.run,
    Escape: () => this.#escape(),
    ArrowLeft: () => this.view.selectNext('left'),
    ArrowRight: () => this.view.selectNext('right'),
    ArrowUp: () => this.view.selectNext('up'),
    ArrowDown: () => this.view.selectNext('down'),
    'Ctrl+L': this.#commands.link.run,
    'Ctrl+Z': this.#commands.undo.run,
    'Ctrl+Y': this.#commands.redo.run,
    'Ctrl+Shift+Z': this.#commands.redo.run,
    'Ctrl+0': this.#commands.fit.run,
    'Ctrl++': this.#commands.zoomIn.run,
    'Ctrl+=': this.#commands.zoomIn.run,
    'Ctrl+-': this.#commands.zoomOut.run,
    'Ctrl+_': this.#commands.zoomOut.run,
    'Ctrl+E': this.#commands.export.run,
    'Ctrl+S': () => this.#reportSaved(),
    // Browsers go back on their own, but not always to the list, and not on a Mac.
    'Alt+ArrowLeft': this.#commands.back.run,
  };

  /**
   * @param {MapStore} store
   * @param {() => void} leave
   */
  constructor(store, leave) {
    this.#store = store;
    this.#leave = leave;
    byId('zoom-reset', HTMLElement).onclick = () => this.view.zoomBy(1 / this.view.zoom);
    document.addEventListener('keydown', (event) => this.#onKeyDown(event));
    // Clicking a button leaves the keyboard focus on the map.
    this.#page.addEventListener('mousedown', (event) => {
      if (event.target !== this.#canvas) event.preventDefault();
      this.#isTyping = false;
    });
  }

  /** The id of the open map, or null. */
  get mapId() {
    return this.#editor?.map.id ?? null;
  }

  get hasUnsavedChanges() {
    return this.#isDirty || this.#saving !== null;
  }

  /** Puts in the texts of the current language. */
  fillTexts() {
    bindCommands(this.#page, this.#commands);
    byId('zoom-reset', HTMLElement).title = t('zoom_reset');
    this.#canvas.setAttribute('aria-label', t('map'));
  }

  /** @param {MindMap} map */
  open(map) {
    this.#editor = new MapEditor(map, () => {
      this.#show();
      this.#save();
    });
    this.#savedAt = map.updatedAt;
    this.#isDirty = false;
    this.view.open(map);
    this.#show();
    this.#canvas.focus();
  }

  close() {
    this.#isDirty = false; // What is unsaved by now has been given up.
    this.view.stop();
    this.#editor = null;
  }

  /** @returns {Promise<boolean>} Whether nothing is left to save, maybe after one more try. */
  async saveChanges() {
    return !this.hasUnsavedChanges || this.#save();
  }

  /** Asks before leaving would lose changes, which only happens if they could not be saved. */
  async canLeave() {
    return (await this.saveChanges()) || confirmLoss(t('app_name'), t('discard_confirm'), t('discard'));
  }

  /** Takes over what another window has changed in this map. @returns {Promise<void>} */
  async refresh() {
    await this.#saving; // That may be older than what the other window saved.
    const editor = this.#editor;
    const map = editor?.map;
    if (!editor || !map || this.#isDirty) return;
    const stored = await this.#store.load(map.id).catch(console.warn);
    // Deleted elsewhere: the next change here brings it back.
    if (!stored || editor !== this.#editor) return;
    // Windows can save in the same millisecond.
    if (stored.updatedAt === this.#savedAt && isSameContent(stored, map)) return;
    // Something has changed here meanwhile, maybe to a version that is older than the one just read.
    if (editor.map !== map || this.hasUnsavedChanges) return this.refresh();
    this.takeOver(stored);
  }

  /**
   * Goes on with the version that has just been stored in place of the open map.
   * @param {MindMap} map Ignored unless it is the open one.
   */
  takeOver(map) {
    if (map.id !== this.mapId) return;
    // A change of the old version meanwhile is on its way to the store, where it would replace the new one.
    const isReplaced = this.hasUnsavedChanges;
    this.#savedAt = map.updatedAt;
    this.#open.takeOver(map);
    this.#show();
    if (isReplaced) this.#save();
  }

  get #open() {
    if (!this.#editor) throw new Error('No map is open.');
    return this.#editor;
  }

  /** @returns {Topic | null} */
  get #topic() {
    return this.#editor && findTopic(this.#editor.map.root, this.view.topicId);
  }

  #show() {
    const { map } = this.#open;
    this.view.show(map);
    byId('map-title', HTMLElement).textContent = map.title;
    document.title = `${map.title} - ${t('app_name')}`;
    this.#updateButtons();
  }

  /**
   * Saves until nothing is left to save.
   * @returns {Promise<boolean>} Whether that worked.
   */
  #save() {
    this.#isDirty = true;
    this.#saving ??= this.#saveAll().finally(() => (this.#saving = null));
    return this.#saving;
  }

  async #saveAll() {
    const { map: { id } } = this.#open; // prettier-ignore
    while (this.#isDirty && this.#editor?.map.id === id) {
      this.#isDirty = false;
      try {
        const saved = await this.#store.save({ ...this.#editor.map, updatedAt: this.#savedAt });
        this.#savedAt = saved.updatedAt;
      } catch (error) {
        console.error(error);
        this.#isDirty = true;
        showMessage(t('save_failed', errorText(error)));
        return false;
      }
    }
    return true;
  }

  #updateButtons() {
    const topic = this.#topic;
    const isLink = this.view.linkId !== null;
    const isRoot = topic !== null && topic === this.#editor?.map.root;
    byId('selection', HTMLElement).textContent = topic?.text ?? '';
    for (const [name, isEnabled] of Object.entries({
      undo: this.#editor?.canUndo,
      redo: this.#editor?.canRedo,
      addSibling: topic,
      edit: topic || isLink,
      color: topic,
      link: topic,
      collapse: topic && topic.children.length > 0,
      delete: isLink || (topic && !isRoot),
    })) {
      this.#button(name).disabled = !isEnabled;
    }
  }

  /** @param {string} command */
  #button(command) {
    return /** @type {HTMLButtonElement} */ (this.#page.querySelector(`[data-command="${command}"]`));
  }

  /** @param {KeyboardEvent} event */
  #onKeyDown(event) {
    // The Enter that closed a dialog still arrives here, but has done its work.
    if (this.#page.hidden || event.defaultPrevented || isDialogOpen()) return;
    const keys = pressedKeys(event);
    const run = this.#keys[keys];
    // UniKey and others put the signs on Vietnamese letters by taking them back with Backspace and typing or pasting them
    // again. They do so without a text box too, which must not delete the topic.
    if (keys === 'Backspace' && this.#isTyping) return;
    if (run) this.#isTyping = false;
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) this.#isTyping = true;
    // Buttons need Enter, Space and Tab for themselves.
    const isOnButton = event.target instanceof HTMLButtonElement;
    if (!run || (isOnButton && !/^(Ctrl|Alt)\+/.test(keys))) return;
    event.preventDefault();
    if (!event.repeat || REPEATED_KEYS.test(keys)) run();
  }

  async #addChild() {
    const parentId = this.view.topicId ?? this.#open.map.root.id;
    const text = await askNewTopic('add_child');
    if (text !== null) this.#reveal(this.#open.addChild(parentId, text));
  }

  /** With nothing selected, adds a branch to the central topic. */
  async #addSibling() {
    const topicId = this.view.topicId ?? this.#open.map.root.id;
    const text = await askNewTopic('add_sibling');
    if (text !== null) this.#reveal(this.#open.addSibling(topicId, text));
  }

  /** @param {string} topicId */
  #reveal(topicId) {
    this.view.selectTopic(topicId);
    this.view.revealSelection();
  }

  #edit() {
    if (this.view.topicId !== null) this.#editText(this.view.topicId);
    else if (this.view.linkId !== null) this.#editLink(this.view.linkId);
  }

  /** @param {string} topicId */
  async #editText(topicId) {
    const topic = findTopic(this.#open.map.root, topicId);
    const text =
      topic &&
      (await askText({
        heading: t('edit_topic'),
        hint: t('new_topic'),
        text: topic.text,
        ok: t('ok'),
        isMultiline: true,
      }));
    if (text !== null) this.#open.setText(topicId, text);
  }

  /** @param {string} linkId */
  async #editLink(linkId) {
    const link = this.#open.map.links.find(({ id }) => id === linkId);
    const label = link ? await askNote(link.label) : null;
    if (label !== null) this.#open.setLinkLabel(linkId, label);
  }

  /** @param {string} topicId The topic at the lower end of the line. */
  async #editEdge(topicId) {
    const topic = findTopic(this.#open.map.root, topicId);
    const label = topic && (await askNote(topic.edgeLabel));
    if (label !== null) this.#open.setEdgeLabel(topicId, label);
  }

  async #pickColor() {
    const topic = this.#topic;
    const color = topic && (await pickColor(topic.colorIndex));
    if (topic && color !== null) this.#open.setColor(topic.id, color);
  }

  #beginLinking() {
    if (!this.#topic) return;
    this.view.beginLinking();
    showMessage(t('link_hint'), { text: t('cancel'), run: () => this.view.endLinking() }, Infinity);
  }

  /** @param {string} fromId @param {string} toId */
  #connect(fromId, toId) {
    const linkId = this.#open.connect(fromId, toId);
    if (linkId) this.view.selectLink(linkId);
    else showMessage(t('link_exists'));
  }

  #toggleCollapsed() {
    if (this.view.topicId !== null) this.#open.toggleCollapsed(this.view.topicId);
  }

  async #delete() {
    if (this.view.linkId !== null) {
      this.#open.deleteLink(this.view.linkId);
      return;
    }

    const topic = this.#topic;
    if (!topic) return;
    if (topic === this.#open.map.root) {
      showMessage(t('cannot_delete_root'));
      return;
    }
    const count = countTopics(topic);
    const isSure =
      count === 1 || (await confirmLoss(t('delete_node'), t('delete_node_confirm', count), t('delete')));
    if (!isSure) return;
    this.view.selectTopic(this.#open.deleteTopic(topic.id));
    // The second click of a double click would delete the topic above, which is selected now.
    skipDoubleClick(this.#button('delete'));
  }

  #escape() {
    if (this.view.isLinking) this.view.endLinking();
    else this.view.selectTopic(null);
  }

  async #rename() {
    const { title } = this.#open.map;
    const newTitle = await askText({
      heading: t('rename'),
      hint: t('map_name_hint'),
      text: title,
      ok: t('ok'),
    });
    if (newTitle && newTitle !== title) this.#open.rename(newTitle);
  }

  async #reportSaved() {
    if (await this.#save()) showMessage(t('autosaved'));
  }

  async #export() {
    if (this.#isDrawingPicture) return; // A huge map takes a while, and people press again or leave.
    try {
      const name = fileName(this.#open.map.title, 'png');
      this.#isDrawingPicture = true;
      const picture = await this.view.toPng().finally(() => {
        // A small map is drawn before the second click of a double click, which does not ask for one more.
        setTimeout(() => (this.#isDrawingPicture = false), DOUBLE_CLICK_TIME);
      });
      const file = new File([picture], name, { type: 'image/png' });
      const isDownload = await deliver(file);
      if (!isDownload) return;
      const action = canShare(file) ? { text: t('share'), run: () => void share(file) } : undefined;
      showMessage(t('image_saved'), action);
    } catch (error) {
      console.error(error);
      showMessage(t('export_failed', errorText(error)));
    }
  }

  async #saveFile() {
    await saveMapFile(this.#open.map);
  }

  #showMoreMenu() {
    const { rename, arrange, export: exportPng, saveFile } = this.#commands;
    showMenu([rename, arrange, null, exportPng, saveFile], byId('editor-more', HTMLElement));
  }

  /**
   * @param {Point} at
   * @param {string | null} edgeTopicId
   */
  #showMapMenu(at, edgeTopicId) {
    const {
      addChild,
      addSibling,
      edit,
      color,
      link,
      collapse,
      arrange,
      fit,
      export: exportPng,
    } = this.#commands;
    const remove = this.#commands.delete;
    const topic = this.#topic;
    /** @type {(Command | null)[]} */
    let items = [addChild, null, arrange, fit, exportPng];
    if (topic) {
      const isRoot = topic === this.#open.map.root;
      items = [
        addChild,
        ...(isRoot ? [] : [addSibling]),
        { ...edit, text: 'edit_topic' },
        color,
        link,
        ...(topic.children.length > 0 ? [collapse] : []),
        ...(isRoot ? [] : [null, /** @type {Command} */ ({ ...remove, text: 'delete_node' })]),
      ];
    } else if (this.view.linkId !== null) {
      items = [
        { ...edit, text: 'edit_link_label' },
        { ...remove, text: 'delete_link' },
      ];
    } else if (edgeTopicId !== null) {
      items = [command('edit_link_label', 'edit', '', () => this.#editEdge(edgeTopicId))];
    }
    showMenu(items, at);
  }
}

/**
 * @param {TextKey} text
 * @param {Command['icon']} icon
 * @param {string} shortcut
 * @param {() => void} run
 * @returns {Command}
 */
const command = (text, icon, shortcut, run) => ({ text, icon, shortcut, run });

/** @param {TextKey} heading */
async function askNewTopic(heading) {
  const text = await askText({
    heading: t(heading),
    hint: t('new_topic'),
    text: '',
    ok: t('ok'),
    isMultiline: true,
  });
  return text === '' ? t('new_topic') : text;
}

/** @param {string} current */
const askNote = (current) =>
  askText({ heading: t('edit_link_label'), hint: t('link_label_hint'), text: current, ok: t('ok') });

/* Parts of the interface that every page uses: texts and icons of buttons, messages, dialogs and menus. */

import { clamp } from './geometry.js';
import { getLanguage, relativeTime, t } from './i18n.js';
import { icon } from './icons.js';
import { BRANCH_COLORS } from './layout.js';
import { AUTO_COLOR, countTopics } from './model.js';

/** @import { Point } from './geometry.js' */
/** @import { TextKey } from './i18n.js' */
/** @import { IconName } from './icons.js' */
/** @import { MindMap } from './model.js' */

const MESSAGE_TIME = 3500;
const ACTION_MESSAGE_TIME = 8000;
/** Windows takes two clicks within this time as a double click. */
export const DOUBLE_CLICK_TIME = 500;
const MENU_MARGIN = 8;

/**
 * @template {HTMLElement} T
 * @param {string} id
 * @param {new () => T} type
 * @returns {T}
 */
export function byId(id, type) {
  const node = document.getElementById(id);
  if (node instanceof type) return node;
  throw new Error(`The page has no ${type.name} "${id}".`);
}

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Partial<HTMLElementTagNameMap[K]>} properties
 * @param {...(Node | string)} children
 * @returns {HTMLElementTagNameMap[K]}
 */
export function element(tag, properties, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, properties);
  node.append(...children);
  return node;
}

/** Whether the user mostly points with a finger. */
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** Where MindFlow for Windows keeps its maps. */
const WINDOWS_FOLDER = String.raw`%APPDATA%\MindFlow\maps`;

/** @param {string} keys Such as "Ctrl+Z". */
const shortcutText = (keys) => (isMac ? keys.replace('Ctrl+', '⌘').replace('Alt+', '⌥') : keys);

/**
 * Something the user can do, as a button or in a menu.
 * @typedef {object} Command
 * @property {TextKey} text
 * @property {IconName} icon
 * @property {string} [shortcut]
 * @property {() => void} run
 */

/** Fills in everything that has `data-text`, in the current language. */
export function fillTexts() {
  document.documentElement.lang = getLanguage();
  for (const node of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-text]'))) {
    node.textContent = t(/** @type {TextKey} */ (node.dataset.text));
  }
}

/**
 * Gives each button with `data-command` its icon, its text in the current language, and its action.
 * @param {HTMLElement} page
 * @param {Readonly<Record<string, Command>>} commands
 */
export function bindCommands(page, commands) {
  for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ (
    page.querySelectorAll('[data-command]')
  )) {
    bindCommand(button, commands[button.dataset.command ?? '']);
  }
}

/**
 * @param {HTMLButtonElement} button
 * @param {Command} command
 */
function bindCommand(button, command) {
  const text = t(command.text);
  button.replaceChildren(icon(command.icon), element('span', { className: 'caption', textContent: text }));
  button.onclick = command.run;
  label(button, text, command.shortcut);
}

/**
 * @param {HTMLButtonElement} button
 * @param {string} text
 * @param {string} [shortcut]
 */
function label(button, text, shortcut) {
  button.setAttribute('aria-label', text);
  button.title = shortcut ? `${text} (${shortcutText(shortcut)})` : text;
}

/** @param {Command} command */
export function iconButton(command) {
  const button = element('button', { type: 'button', className: 'icon-button' });
  bindCommand(button, command);
  return button;
}

/**
 * The keys that are down, such as "Ctrl+Shift+Z" or "Tab". On a Mac, ⌘ counts as Ctrl.
 * @param {KeyboardEvent} event
 */
export function pressedKeys({ key, code, ctrlKey, metaKey, altKey, shiftKey }) {
  let name = key;
  if (/^[a-z0-9+=_-]$/i.test(key)) name = key.toUpperCase();
  // Keyboards for other scripts have something else on the key, so its place counts.
  else if (key.length === 1 || key === 'Process' || key === 'Dead') name = code.replace(/^(Key|Digit)/, '');
  const isSign = /^[+=_-]$/.test(name);
  return [ctrlKey || metaKey ? 'Ctrl' : '', altKey ? 'Alt' : '', shiftKey && !isSign ? 'Shift' : '', name]
    .filter(Boolean)
    .join('+');
}

let messageTimer = 0;

/**
 * Shows a short message at the bottom for a few seconds.
 * @param {string} text
 * @param {{ text: string, run: () => void }} [action] A button beside it.
 * @param {number} [time] In milliseconds; Infinity to keep it until `hideMessage`.
 */
export function showMessage(text, action, time = action ? ACTION_MESSAGE_TIME : MESSAGE_TIME) {
  hideMessage();
  byId('message-text', HTMLElement).textContent = text;
  const button = byId('message-action', HTMLButtonElement);
  button.hidden = !action;
  button.textContent = action?.text ?? '';
  button.onclick = () => {
    hideMessage();
    action?.run();
  };
  byId('message', HTMLElement).classList.add('shown');
  if (time !== Infinity) messageTimer = window.setTimeout(hideMessage, time);
}

export function hideMessage() {
  clearTimeout(messageTimer);
  byId('message', HTMLElement).classList.remove('shown');
}

/** @param {unknown} error */
export const errorText = (error) => (error instanceof Error ? error.message || error.name : String(error));

/** What tells versions of a map apart: its size and age. @param {MindMap} map */
export function mapDetails({ root, updatedAt }) {
  const [count, age] = [countTopics(root), relativeTime(updatedAt)];
  return count === 1 ? t('one_topic', age) : t('topics_count', count, age);
}

/**
 * @param {string} heading
 * @param {Node[]} body
 * @param {HTMLElement[]} buttons
 * @param {string} [className]
 * @returns {Promise<string | null>} The value of the button that closed the dialog, or null if it was cancelled.
 */
function showDialog(heading, body, buttons, className = 'dialog') {
  const dialog = element(
    'dialog',
    { className },
    element(
      'form',
      { method: 'dialog' },
      element('h2', { id: 'dialog-heading', textContent: heading }),
      ...body,
      element('div', { className: 'dialog-buttons' }, ...buttons),
    ),
  );
  dialog.setAttribute('aria-labelledby', 'dialog-heading');
  return openModal(dialog);
}

/** What the open dialogs and menus will answer. @type {Set<Promise<unknown>>} */
const answers = new Set();

/**
 * @param {HTMLDialogElement} dialog
 * @returns {Promise<string | null>}
 */
function openModal(dialog) {
  document.body.append(dialog);
  dialog.showModal();
  /** @type {Promise<string | null>} */
  const answer = new Promise((resolve) => {
    // The close event can come a frame later. What the user does until then would overtake the answer.
    const observer = new MutationObserver(() => {
      dialog.remove();
      resolve(dialog.returnValue || null);
    });
    observer.observe(dialog, { attributeFilter: ['open'] });
  });
  answers.add(answer);
  answer.then(() => answers.delete(answer));
  return answer;
}

/** Whether keys are for a dialog or menu. */
export const isDialogOpen = () => document.querySelector('dialog[open]') !== null;

/** Waits until the user has answered all dialogs and menus. */
export async function dialogClosed() {
  while (answers.size > 0) await Promise.all(answers);
}

/** @param {string} value @param {string} text @param {string} className */
const submitButton = (value, text, className) =>
  element('button', { type: 'submit', value, textContent: text, className });

/** Not a submit button, or it would be the one that Enter presses. */
const cancelButton = (text = t('cancel')) =>
  element('button', {
    type: 'button',
    textContent: text,
    className: 'text-button',
    onclick: (event) => /** @type {HTMLElement} */ (event.target).closest('dialog')?.close(''),
  });

/**
 * @param {{ heading: string, hint: string, text: string, ok: string, isMultiline?: boolean }} question
 * `hint` is shown while the box is empty.
 * @returns {Promise<string | null>} The trimmed text, which can be empty, or null if the user cancelled.
 */
export async function askText({ heading, hint, text, ok, isMultiline = false }) {
  const box = element(isMultiline ? 'textarea' : 'input', {
    value: text,
    placeholder: hint,
    autocomplete: 'off',
  });
  box.setAttribute('aria-label', hint);
  /** @type {Node[]} */
  const body = [box];
  const grow = () => {
    box.style.height = 'auto';
    box.style.height = `${box.offsetHeight + box.scrollHeight - box.clientHeight}px`;
  };
  if (box instanceof HTMLTextAreaElement) {
    box.rows = 1;
    box.oninput = grow;
    box.onkeydown = (event) => {
      // Input methods for Vietnamese, Chinese and others use Enter to finish a word. Safari has finished it before
      // it tells of the key, and marks the key with this code.
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
      // A touch keyboard has no Shift+Enter, so there Enter is the only way to a new line.
      const isNewLine = isTouch() ? !event.ctrlKey && !event.metaKey : event.shiftKey;
      if (isNewLine) return;
      event.preventDefault();
      // The key may still be down from opening this dialog.
      if (!event.repeat) box.form?.requestSubmit(okButton);
    };
    if (!isTouch()) body.push(element('p', { className: 'note', textContent: t('shift_enter_hint') }));
  }

  const okButton = submitButton('ok', ok, 'primary-button');
  const answer = showDialog(heading, body, [cancelButton(), okButton], 'dialog with-text');
  box.focus();
  if (isTouch()) box.setSelectionRange(text.length, text.length);
  else box.select();
  if (isMultiline) grow();
  return (await answer) && box.value.trim();
}

/**
 * Has a button take no click for as long as the second one of a double click can come.
 * @param {HTMLElement} button
 */
export function skipDoubleClick(button) {
  button.style.pointerEvents = 'none';
  setTimeout(() => (button.style.pointerEvents = ''), DOUBLE_CLICK_TIME);
}

/**
 * @param {string} heading
 * @param {string} question
 * @param {string} action Names what happens if the user agrees; it cannot be undone.
 */
export async function confirmLoss(heading, question, action) {
  const okButton = submitButton('ok', action, 'primary-button danger');
  okButton.autofocus = true;
  // The second click of a double click on what asks the question can come down on this button.
  skipDoubleClick(okButton);
  return (
    (await showDialog(heading, [element('p', { textContent: question })], [cancelButton(), okButton])) !==
    null
  );
}

/**
 * @param {{ heading: string, question: string, note: string, first: string, second: string }} question
 * `second` is the safe choice.
 * @returns {Promise<'first' | 'second' | null>}
 */
export async function choose({ heading, question, note, first, second }) {
  const secondButton = submitButton('second', second, 'primary-button');
  secondButton.autofocus = true;
  const answer = await showDialog(
    heading,
    [element('p', { textContent: question }), element('p', { className: 'note', textContent: note })],
    [cancelButton(), submitButton('first', first, 'text-button'), secondButton],
  );
  return /** @type {'first' | 'second' | null} */ (answer);
}

/** @returns {Promise<'files' | 'folder' | null>} */
export async function askWhatToLoad() {
  const body = [element('p', { textContent: t('load_hint') })];
  if (/^Win/.test(navigator.platform)) {
    body.push(element('p', { textContent: t('windows_maps_hint') }), copyBox(WINDOWS_FOLDER));
  }
  body.push(element('p', { className: 'note', textContent: t('upload_hint') }));
  const filesButton = submitButton('files', t('choose_files'), 'primary-button');
  filesButton.autofocus = true;
  const answer = await showDialog(t('load_maps'), body, [
    cancelButton(),
    submitButton('folder', t('choose_folder'), 'text-button'),
    filesButton,
  ]);
  return /** @type {'files' | 'folder' | null} */ (answer);
}

/** A text with a button that copies it. @param {string} text */
function copyBox(text) {
  const box = element('input', { value: text, readOnly: true });
  box.setAttribute('aria-label', text);
  const button = element('button', { type: 'button', className: 'text-button', textContent: t('copy') });
  button.onclick = async () => {
    box.select();
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = t('copied');
    } catch (error) {
      console.warn('Only Ctrl+C can copy it here:', error);
    }
  };
  return element('div', { className: 'copy-box' }, box, button);
}

/**
 * @param {number} current
 * @returns {Promise<number | null>} An index into BRANCH_COLORS, AUTO_COLOR, or null if the user cancelled.
 */
export async function pickColor(current) {
  const dots = BRANCH_COLORS.map((color, i) => {
    const button = submitButton(String(i), '', 'color');
    label(button, t(/** @type {TextKey} */ (`color_${i}`)));
    button.style.color = color;
    button.setAttribute('aria-pressed', String(i === current));
    button.autofocus = i === current;
    return button;
  });
  const auto = submitButton(String(AUTO_COLOR), t('auto_color'), 'text-button');
  auto.autofocus = current === AUTO_COLOR;
  const answer = await showDialog(
    t('pick_color'),
    [element('div', { className: 'colors' }, ...dots)],
    [auto, element('span', { className: 'space' }), cancelButton()],
  );
  return answer === null ? null : Number(answer);
}

/** Tells how to install the app on an iPhone or iPad, where no button can do it. */
export async function showInstallSteps() {
  const steps = element(
    'ol',
    {},
    element('li', {}, `${t('install_step_share')} `, icon('shareIos')),
    element('li', { textContent: t('install_step_add') }),
    element('li', { textContent: t('install_step_open') }),
  );
  await showDialog(t('install'), [steps], [submitButton('ok', t('ok'), 'primary-button')]);
}

/**
 * @param {readonly (Command | null)[]} items Null is a line between two groups.
 * @param {Point | Element} at A point of the window, or a button to open below.
 */
export async function showMenu(items, at) {
  const menu = element('dialog', { className: 'menu', tabIndex: -1 });
  menu.setAttribute('role', 'menu');
  const buttons = items.map((item, i) => {
    if (!item) return element('hr', {});
    const button = element(
      'button',
      { type: 'button', onclick: () => menu.close(String(i)) },
      icon(item.icon),
      element('span', { textContent: t(item.text) }),
      element('kbd', { textContent: item.shortcut ? shortcutText(item.shortcut) : '' }),
    );
    button.setAttribute('role', 'menuitem');
    return button;
  });
  menu.append(...buttons);

  // The menu fills its own box, so only what is around it hits the dialog itself.
  menu.onclick = (event) => {
    if (event.target === menu) menu.close('');
  };
  menu.oncontextmenu = (event) => {
    event.preventDefault();
    if (event.target === menu) menu.close('');
  };
  menu.onkeydown = (event) => {
    const list = Array.from(menu.querySelectorAll('button'));
    const focused = list.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    const next = { ArrowDown: focused + 1, ArrowUp: focused < 0 ? -1 : focused - 1, Home: 0, End: -1 }[
      event.key
    ];
    if (next === undefined) return;
    event.preventDefault();
    list.at(next % list.length)?.focus();
  };

  const answer = openModal(menu);
  menu.focus();
  const place = () => {
    menu.style.left = ''; // so that it is as wide as it likes to be
    const { width, height } = menu.getBoundingClientRect();
    const anchor = at instanceof Element ? at.getBoundingClientRect() : null;
    const x = anchor ? anchor.right - width : /** @type {Point} */ (at).x;
    const y = anchor ? anchor.bottom : /** @type {Point} */ (at).y;
    menu.style.left = `${clamp(x, MENU_MARGIN, innerWidth - width - MENU_MARGIN)}px`;
    menu.style.top = `${clamp(y, MENU_MARGIN, innerHeight - height - MENU_MARGIN)}px`;
  };
  place();
  // Or turning a phone could leave the menu outside of the window.
  addEventListener('resize', place);

  const picked = await answer;
  removeEventListener('resize', place);
  if (picked !== null) items[Number(picked)]?.run();
}

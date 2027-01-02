/* Installing the app, using it without a network, and moving on to new versions. */

import { isAppleTouch } from './files.js';
import { showInstallSteps } from './ui.js';

const HOUR = 3_600_000;

/**
 * The browser's own question whether to install. Not all browsers have one.
 * @type {(Event & { prompt: () => Promise<unknown> }) | null}
 */
let question = null;

const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true);

/** Whether `install` can do anything here. */
export const canInstall = () => question !== null || (isAppleTouch && !isInstalled());

/** @param {() => void} listener Called when `canInstall` may have changed. */
export function onInstallable(listener) {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    question = /** @type {typeof question} */ (event);
    listener();
  });
  addEventListener('appinstalled', () => {
    question = null;
    listener();
  });
}

export async function install() {
  const current = question;
  question = null; // Works only once. Browsers send a new one if the user declines.
  if (current) await current.prompt();
  // Elsewhere, this is the second click of a double click, and the browser is asking already.
  else if (isAppleTouch) await showInstallSteps();
}

/** @type {ServiceWorkerRegistration | null} */
let registration = null;

/**
 * Keeps the app's files on the device, so it opens without a network, and looks for new versions.
 * @param {() => void} onUpdate Called when a new version has been downloaded.
 */
export async function keepOnDevice(onUpdate) {
  try {
    registration = await navigator.serviceWorker.register('./sw.js');
  } catch (error) {
    console.warn('The app needs a network here:', error);
    return;
  }

  const { serviceWorker } = navigator;
  const current = registration;
  const report = () => {
    const { waiting } = current;
    // On the first visit, there is nothing to update. Safari can name the only version as both for a moment.
    if (waiting && serviceWorker.controller && waiting !== serviceWorker.controller) onUpdate();
  };
  current.addEventListener('updatefound', () => current.installing?.addEventListener('statechange', report));
  report();

  // Browsers look for a new version when the app starts, but on a phone it can stay open for weeks.
  let checkedAt = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - checkedAt < HOUR) return;
    checkedAt = Date.now();
    current.update().catch(console.warn);
  });
}

/** Starts the new version. */
export function update() {
  const waiting = registration?.waiting;
  if (!waiting) {
    location.reload();
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  waiting.postMessage('activate');
}

/**
 * Small settings that stay on this device. A browser that blocks cookies refuses to keep them; they last until the
 * page closes then.
 */

/** @type {Map<string, string>} */
const refused = new Map();

/** @param {string} key */
export function getSetting(key) {
  try {
    return refused.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** @param {string} key @param {string} value */
export function setSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    refused.set(key, value);
  }
}

const MAX_TITLE_LENGTH = 40;

export const isAppleTouch =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  // An iPad says that it is a Mac.
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/**
 * Names files the way MindFlow for Android does.
 * @param {string} title
 * @param {string} extension
 * @param {Date} now
 */
export function fileName(title, extension, now = new Date()) {
  // Composed form, or the accents of a title typed in decomposed form would count as separate characters.
  const letters = title
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, '')
    .trim();
  const name = Array.from(letters).slice(0, MAX_TITLE_LENGTH).join('').trim() || 'map';
  const two = (/** @type {number} */ number) => String(number).padStart(2, '0');
  const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  return `MindFlow_${name}_${date}_${time}.${extension}`;
}

/** @param {File} file */
export const canShare = (file) => navigator.canShare?.({ files: [file] }) ?? false;

/**
 * @param {File} file
 * @returns {Promise<boolean>} False if the browser refused.
 */
export async function share(file) {
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    // The user closed the list of apps.
    return error instanceof DOMException && error.name === 'AbortError';
  }
}

/**
 * Hands a file to the user as a download. On iPhone and iPad that is the list of apps to share with, where people
 * find "Save Image" and "Save to Files".
 * @param {File} file
 * @returns {Promise<boolean>} Whether it was a download.
 */
export async function deliver(file) {
  if (isAppleTouch && canShare(file) && (await share(file))) return false;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
}

/**
 * Lets the user pick files.
 * @param {HTMLInputElement} input
 * @returns {Promise<File[]>} Never settles if the user picks none, which old browsers do not tell.
 */
export function pickFiles(input) {
  // Phones often do not know what kind of file a map is and would not let the user pick it.
  input.accept = matchMedia('(pointer: coarse)').matches ? '' : '.json';
  input.value = '';
  return new Promise((resolve) => {
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

/*
 * Makes the site in dist/ from app/. There is nothing to compile: this only tells the page which scripts to load
 * early, and the service worker which files make up this version.
 */

import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('..', import.meta.url));

/** Only shown while installing, so not worth keeping on the device. */
const NOT_KEPT = /^(sw\.js|screenshots\/)/;

/** @param {string} to @param {string} from */
export function build(to = join(WEB, 'dist'), from = join(WEB, 'app')) {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true, filter: (path) => !path.endsWith('.json') });
  const files = filesIn(to);

  const scripts = files.filter((file) => file.startsWith('js/') && file !== 'js/main.js');
  replaceIn(join(to, 'index.html'), '    <script type="module"', (found) =>
    [...scripts.map((file) => `    <link rel="modulepreload" href="${file}" />`), found].join('\n'),
  );

  const kept = files.filter((file) => !NOT_KEPT.test(file));
  const list = kept.map((file) => ({
    url: file === 'index.html' ? './' : file,
    integrity: `sha256-${hash(readFileSync(join(to, file))).digest('base64')}`,
  }));
  const version = hash(JSON.stringify(list)).digest('hex').slice(0, 12);
  replaceIn(join(to, 'sw.js'), "VERSION = ''", () => `VERSION = '${version}'`);
  replaceIn(join(to, 'sw.js'), 'FILES = []', () => `FILES = ${JSON.stringify(list, null, 2)}`);
  return version;
}

/** @param {string} folder */
const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      join(entry.parentPath, entry.name)
        .slice(folder.length + 1)
        .replaceAll('\\', '/'),
    )
    .sort();

/** @param {string | Buffer} content */
const hash = (content) => createHash('sha256').update(content);

/**
 * @param {string} path
 * @param {string} text Must be there exactly once.
 * @param {(found: string) => string} replacement
 */
function replaceIn(path, text, replacement) {
  const parts = readFileSync(path, 'utf8').split(text);
  if (parts.length !== 2) throw new Error(`${path} should have "${text}" once.`);
  writeFileSync(path, parts.join(replacement(text)));
}

if (argv[1] === fileURLToPath(import.meta.url)) console.log(`Version ${build()} is in dist/.`);

/*
 * Makes the site in dist/ from app/. There is nothing to compile: this only gives each version a folder of its own,
 * and tells the page which scripts to load early and the service worker which files to keep.
 */

import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('..', import.meta.url));

/** Only needed for installing, so not worth keeping on the device. */
const NOT_KEPT = /^(sw\.js|screenshots\/)/;

/**
 * @param {string} to
 * @param {string} from
 * @returns The version, which depends on nothing but the content of the files.
 */
export function build(to = join(WEB, 'dist'), from = join(WEB, 'app')) {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true, filter: (path) => !path.endsWith('.json') });
  const digests = filesIn(to).map((file) => [file, digest(join(to, file), 'hex')]);
  const version = createHash('sha256').update(JSON.stringify(digests)).digest('hex').slice(0, 12);

  // Browsers keep files for a while. With the same names again, they would mix scripts of two versions.
  mkdirSync(join(to, version));
  for (const name of ['js', 'style.css']) renameSync(join(to, name), join(to, version, name));
  const page = join(to, 'index.html');
  replaceIn(page, 'href="style.css"', `href="${version}/style.css"`);
  replaceIn(page, 'src="js/main.js"', `src="${version}/js/main.js"`);
  const preloads = filesIn(to)
    .filter((file) => file.startsWith(`${version}/js/`) && !file.endsWith('/main.js'))
    .map((file) => `    <link rel="modulepreload" href="${file}" />\n`);
  replaceIn(page, '    <script type="module"', `${preloads.join('')}    <script type="module"`);

  const kept = filesIn(to)
    .filter((file) => !NOT_KEPT.test(file))
    .map((file) => ({
      url: file === 'index.html' ? './' : file,
      integrity: `sha256-${digest(join(to, file), 'base64')}`,
    }));
  replaceIn(join(to, 'sw.js'), "VERSION = ''", `VERSION = '${version}'`);
  replaceIn(join(to, 'sw.js'), 'FILES = []', `FILES = ${JSON.stringify(kept, null, 2)}`);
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

/** @param {string} path @param {'hex' | 'base64'} encoding */
const digest = (path, encoding) => createHash('sha256').update(readFileSync(path)).digest(encoding);

/**
 * @param {string} path
 * @param {string} text Must be there exactly once.
 * @param {string} replacement
 */
function replaceIn(path, text, replacement) {
  const parts = readFileSync(path, 'utf8').split(text);
  if (parts.length !== 2) throw new Error(`${path} should have "${text}" once.`);
  writeFileSync(path, parts.join(replacement));
}

if (argv[1] === fileURLToPath(import.meta.url)) console.log(`Version ${build()} is in dist/.`);

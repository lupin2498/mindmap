/* Serves the site the way GitHub Pages does: in a folder below the root, with files kept for ten minutes. */

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath } from 'node:url';

export const BASE = '/mindmap/';

/** @type {Record<string, string>} */
const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

/** @param {string} folder @param {number} port */
export function serve(folder, port) {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const file = normalize(decodeURIComponent(pathname.slice(BASE.length))) || '.';
    try {
      if (!pathname.startsWith(BASE) || file.startsWith('..')) throw new Error('Outside of the site.');
      const path = join(folder, pathname.endsWith('/') ? join(file, 'index.html') : file);
      const content = await readFile(path);
      const type = TYPES[extname(path)] ?? 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=600' }).end(content);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  return server.listen(port);
}

if (argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(argv[2] ?? 8080);
  serve(fileURLToPath(new URL('../dist', import.meta.url)), port);
  console.log(`http://localhost:${port}${BASE}`);
}

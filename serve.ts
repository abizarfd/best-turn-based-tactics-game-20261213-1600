// Tiny static server for playing Emberfall Lighthouse locally.
//   node serve.ts [port]   ->   http://localhost:8080
// Serves only the game/ folder beside this file; nothing else on disk.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = fileURLToPath(new URL('./game/', import.meta.url));
const port = Number(process.argv[2] ?? 8080);

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = join(gameDir, rel === '/' || rel === '.' ? 'index.html' : rel);
    if (!file.startsWith(gameDir)) throw new Error('outside game/');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found — Emberfall Lighthouse serves game/ only.');
  }
}).listen(port, () => {
  console.log(`Emberfall Lighthouse at http://localhost:${port}`);
});

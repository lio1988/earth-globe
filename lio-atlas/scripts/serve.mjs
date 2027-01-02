import { execFile } from 'node:child_process';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createGateway } from '../gateway/live.js';

// node scripts/serve.mjs [folder]: the source by default, "dist" for the built result.
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)), process.argv[2] ?? '.');
const review = process.argv.includes('--open-pass4');
const openSquare = review || process.argv.includes('--open-square');
const openCity = process.argv.includes('--open-city') || openSquare;
const port = openCity ? 0 : Number(process.env.PORT || 4173);
// HOST=127.0.0.1 keeps the server off the local network.
const host = openCity ? '127.0.0.1' : process.env.HOST || '0.0.0.0';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json; charset=utf-8', '.geojson': 'application/geo+json; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
// The same handler that Netlify runs, so live sources work locally too.
const gateway = createGateway();
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/api/live/')) {
      const response = await gateway(new Request(url, { method: req.method }));
      res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text()); return;
    }
    const target = path.resolve(root, '.' + pathname);
    const relative = path.relative(root, target);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).some(p => p.startsWith('.'))) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    let file = target;
    const info = await stat(file);
    if (info.isDirectory()) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found');
  }
});
server.listen(port, host, () => {
  const local = 'http://' + (openCity ? '127.0.0.1' : 'localhost') + ':' + server.address().port;
  const url = local + (review ? '/street.html?site=square&focus=olympion&pass4=1&sun=day' : openSquare ? '/street.html?site=square&focus=electra' : openCity ? '/index.html#view=22.9500,40.6300,11.36,0,0&layers=cameras,traffic,aircraft,places&basemap=map&lighting=day' : '');
  console.log('Lio Atlas (' + path.basename(root) + ') ' + url);
  if (openCity && process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], error => {
      if (error) console.warn('Open the address above in your browser.');
    });
  }
});

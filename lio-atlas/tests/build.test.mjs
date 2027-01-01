import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ROUTES } from '../gateway/live.js';
import { pageFiles, unusedModules } from '../scripts/page-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('the build takes every file that the page can reach, and no module is left behind', async () => {
  const { files, routes, missing } = await pageFiles(root);
  assert.deepEqual(missing, []);
  assert.deepEqual(await unusedModules(root, files), []);
  // These were once missing from dist/ while the local server worked.
  for (const name of ['street.html', 'street/style.css', 'street/main.js', 'street/model.js', 'street/render.js', 'street/vector.js', 'street/relief.js',
    'aircraft.js', 'camera-ui.js', 'cameras.js', 'city-canvas.js', 'city-layers.js', 'city-map.js', 'traffic.js',
    'assets/cameras/thessaloniki.json', 'assets/roads/thessaloniki.json']) assert.ok(files.includes(name), name);
  assert.deepEqual(routes.sort(), Object.keys(ROUTES).sort());
});

test('missing files and forgotten modules are named, with the file that needs them', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'lio-atlas-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await mkdir(path.join(folder, 'assets'));
  const page = {
    'index.html': '<link rel="stylesheet" href="./page.css?v=2"><script type="module" src="./app.js"></script><a href="https://example.com/x.js">x</a>',
    'page.css': 'body{background:url("./assets/sky.webp")} i{background:url(data:image/png;base64,AA==)}',
    'app.js': "import { a } from './there.js';\nconst later = () => import('./later.js');\nfetch(new URL('./assets/data.json', import.meta.url));\nfetch('./api/live/ships/port');",
    'there.js': "export const a = './assets/here.json';", 'old.js': '', 'assets/here.json': '{}',
  };
  for (const [name, text] of Object.entries(page)) await writeFile(path.join(folder, name), text);
  const { files, routes, missing } = await pageFiles(folder);
  assert.deepEqual(missing.sort(), ['assets/data.json (needed by app.js)', 'assets/sky.webp (needed by page.css)', 'later.js (needed by app.js)']);
  assert.ok(files.includes('assets/here.json'));
  assert.deepEqual(routes, ['ships/port']);
  assert.deepEqual(await unusedModules(folder, files), ['old.js']);
});

test('the Netlify function serves the same gateway under /api/live/', async () => {
  const { default: handle, config } = await import('../netlify/functions/live.mjs');
  assert.equal(config.path, '/api/live/*');
  assert.equal((await handle(new Request('https://atlas.example/api/live/unknown'))).status, 404);
  assert.equal((await handle(new Request('https://atlas.example/api/live/traffic/thessaloniki', { method: 'POST' }))).status, 405);
});

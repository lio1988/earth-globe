import { mkdir, copyFile, rm, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = path.join(root, 'dist');
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
const files = ['index.html', 'styles.css', 'app.js', 'data.js', 'sources.js', 'source-ui.js', 'presentation.js', 'sentinel.js', 'orthophoto.js', 'conditions.js', 'monitor.js', 'canvas-map.js', 'canvas-camera.js', 'canvas-tiles.js', 'solar.js', 'earth-texture.js', 'favicon.svg', '.nojekyll'];
for (const file of files) await copyFile(path.join(root, file), path.join(destination, file));
await cp(path.join(root, 'assets'), path.join(destination, 'assets'), { recursive: true });
console.log(`Built ${files.length} static files and bundled world geography in dist/. No credentials or build dependencies required.`);

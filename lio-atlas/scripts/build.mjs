// Builds dist/: index.html, every module it reaches, and assets/. Stops when a
// file is missing or a module is not used, then reads dist/ again the way a
// browser would: the result itself is checked, not only the source folder.
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ROUTES } from '../gateway/live.js';
import { pageFiles, unusedModules } from './page-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), destination = path.join(root, 'dist');
const stop = (message, list) => { if (list.length) throw new Error(`${message}: ${list.join(', ')}`); };

const page = await pageFiles(root);
stop('Missing files', page.missing);
stop('Modules that the page does not load', await unusedModules(root, page.files));
stop('Live sources without a route in gateway/live.js', page.routes.filter(name => !Object.hasOwn(ROUTES, name)));

await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
for (const file of [...page.files.filter(file => !file.startsWith('assets/')), 'assets', '.nojekyll']) {
  await cp(path.join(root, file), path.join(destination, file), { recursive: true });
}

const built = await pageFiles(destination);
stop('Missing in dist', built.missing);
stop('Not copied to dist', page.files.filter(file => !built.files.includes(file)));
const modules = built.files.filter(file => file.endsWith('.js')).length;
console.log(`Built dist/: all ${built.files.length} files that the page loads are present, ${modules} of them modules.`);
console.log(`Live sources (${built.routes.join(', ')}) need netlify/functions or scripts/serve.mjs as well.`);

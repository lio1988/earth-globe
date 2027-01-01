// Syntax check of every script: page, gateway, function, tools and tests.
// It finds the files itself, so there is no list to keep up to date.
import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const folders = ['.', 'street', 'gateway', 'netlify/functions', 'scripts', 'tests'];
const files = (await Promise.all(folders.map(async folder => (await readdir(path.join(root, folder)))
  .filter(name => /\.m?js$/.test(name)).map(name => path.posix.join(folder, name))))).flat();
const queue = [...files], failed = [];
const check = file => new Promise(resolve => execFile(process.execPath, ['--check', file], { cwd: root }, (error, _, stderr) => {
  if (error) failed.push(`${file}\n${stderr}`);
  resolve();
}));
await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, async () => {
  while (queue.length) await check(queue.shift());
}));
if (failed.length) { console.error(failed.join('\n')); process.exitCode = 1; }
else console.log(`Syntax is valid in ${files.length} scripts.`);

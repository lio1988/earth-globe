// What the page really needs: everything reachable from index.html, followed
// through scripts, styles, imports and asset addresses. The build and the tests
// share it, so a new module cannot be left out of dist/ without a failure.
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const REFERENCES = {
  '.html': [/\b(?:src|href)="(\.\/[^"?#]+)/g],
  '.css': [/url\(\s*["']?(\.\.?\/[^"')?#]+)/g],
  '.js': [
    /\b(?:from|import)\s*\(?\s*["'](\.\.?\/[^"'?#]+)/g, // static and dynamic imports
    /\bnew URL\(\s*["'](\.\.?\/[^"'?#]+)/g,
    /["'](\.\/(?:assets|api)\/[^"'?#]+)/g, // pictures, data and live sources
  ],
};
const LIVE = 'api/live/';

/**
 * files: paths inside the folder, with forward slashes. routes: names of live
 * sources, answered by gateway/live.js and not by a file. missing: with the file
 * that asks for them.
 */
export async function pageFiles(folder) {
  const askedBy = new Map([['index.html', 'the browser']]), routes = new Set(), missing = [];
  for (const [file, from] of askedBy) { // a Map keeps growing while it is walked
    const patterns = REFERENCES[path.extname(file)], source = path.join(folder, file);
    let text = '';
    try { if (patterns) text = await readFile(source, 'utf8'); else await access(source); }
    catch { missing.push(`${file} (needed by ${from})`); continue; }
    for (const pattern of patterns ?? []) for (const [, address] of text.matchAll(pattern)) {
      const target = path.posix.join(path.posix.dirname(file), address);
      if (target.startsWith(LIVE)) routes.add(target.slice(LIVE.length));
      else if (!askedBy.has(target)) askedBy.set(target, file);
    }
  }
  return { files: [...askedBy.keys()], routes: [...routes], missing };
}

/** Modules next to index.html that the page never loads: forgotten, or left behind. */
export async function unusedModules(folder, files) {
  return (await readdir(folder)).filter(name => name.endsWith('.js') && !files.includes(name));
}

// Rebuild assets/roads/thessaloniki.json. Run by hand, not during the site build:
//   node scripts/build-roads.mjs
//
// The traffic feed names roads by OpenStreetMap way id, taken from an early-2018
// snapshot. Many of those ways have since been split or deleted, so the geometry
// is read as it was then. Roads already in the file are kept: each run only adds
// roads that had measurements that day, so a weekday run widens the coverage.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { congestionRows } from '../gateway/live.js';
import { encodeLine } from '../traffic.js';

const file = new URL('../assets/roads/thessaloniki.json', import.meta.url);
const SNAPSHOTS = ['2018-02-15T00:00:00Z', '2018-06-01T00:00:00Z', '2017-09-01T00:00:00Z', '2017-04-01T00:00:00Z'];
const AREA = { west: 22.66, south: 40.42, east: 23.20, north: 40.82 };
// Width class on the map. Residential streets are left out: one passing taxi is not traffic.
const RANK = { motorway: 3, trunk: 3, primary: 2, secondary: 1, tertiary: 0 };
const TOLERANCE = 0.00003; // About three metres.

function simplify(points) {
  const keep = new Set([0, points.length - 1]), stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = points[a], dx = points[b][0] - ax, dy = points[b][1] - ay;
    const length = dx * dx + dy * dy;
    let worst = TOLERANCE ** 2, at = -1;
    for (let i = a + 1; i < b; i++) {
      const x = points[i][0] - ax, y = points[i][1] - ay;
      const t = length ? Math.min(1, Math.max(0, (x * dx + y * dy) / length)) : 0;
      const distance = (x - t * dx) ** 2 + (y - t * dy) ** 2;
      if (distance > worst) { worst = distance; at = i; }
    }
    if (at > 0) { keep.add(at); stack.push([a, at], [at, b]); }
  }
  return points.filter((_, i) => keep.has(i));
}

async function overpass(ids, date) {
  const query = `[out:json][timeout:60][date:"${date}"];way(id:${ids.join(',')});out geom tags;`;
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', headers: { 'User-Agent': 'public-map-gateway/1.0', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`, signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw new Error(`Overpass returned ${response.status}`);
  return (await response.json()).elements;
}

const saved = await readFile(file, 'utf8').then(JSON.parse, () => ({ names: [], ways: {} }));
const rows = await congestionRows(fetch, AbortSignal.timeout(60_000));
const wanted = new Set(rows.map(row => Number(row.Link_id)).filter(Number.isSafeInteger));
const found = new Map();
for (const date of SNAPSHOTS) {
  const missing = [...wanted].filter(id => !found.has(id));
  if (!missing.length) break;
  for (const way of await overpass(missing, date)) found.set(way.id, way);
}

const names = [...saved.names], ways = { ...saved.ways };
for (const way of found.values()) {
  const rank = RANK[(way.tags?.highway ?? '').replace(/_link$/, '')];
  const points = (way.geometry ?? []).filter(Boolean).map(p => [p.lon, p.lat]);
  if (rank === undefined || points.length < 2) continue;
  if (!points.some(([x, y]) => x > AREA.west && x < AREA.east && y > AREA.south && y < AREA.north)) continue;
  const name = way.tags.name || way.tags.ref || '';
  if (!names.includes(name)) names.push(name);
  const oneway = ['yes', '1', 'true', '-1'].includes(way.tags.oneway) || way.tags.junction === 'roundabout' || /^motorway/.test(way.tags.highway);
  ways[way.id] = [names.indexOf(name), rank, oneway ? 1 : 0, encodeLine(simplify(points))];
}
await mkdir(new URL('.', file), { recursive: true });
await writeFile(file, JSON.stringify({
  licence: 'ODbL-1.0', attribution: '© OpenStreetMap contributors', geometryDate: SNAPSHOTS[0].slice(0, 10),
  builtAt: new Date().toISOString().slice(0, 10), fields: ['name', 'rank', 'oneway', 'line'], names, ways,
}));
console.log(`Feed roads: ${wanted.size}. Geometry found: ${found.size}. Main roads stored: ${Object.keys(ways).length} (before: ${Object.keys(saved.ways).length}).`);

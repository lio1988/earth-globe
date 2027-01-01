import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSourceUrl, createSource, readSources, saveSources, normalizeGeoJSON, loadCustomSource, SOURCE_STORAGE_KEY, MAX_FEATURES } from '../sources.js';

const source = { id: 'custom-test', name: 'Research feed', url: 'https://data.example.org/events.geojson', enabled: true };
const point = (coordinates, properties = {}) => ({ type: 'Feature', geometry: { type: 'Point', coordinates }, properties });
const collection = features => ({ type: 'FeatureCollection', features });

test('public feed URL validation excludes secrets, local services and non-HTTPS', () => {
  assert.equal(validateSourceUrl(' https://example.org/events?days=1#notes '), 'https://example.org/events?days=1');
  for (const bad of ['javascript:alert(1)', 'http://example.org', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://user:pass@example.org/a', 'https://example.org?aPi_KeY=secret']) {
    assert.throws(() => validateSourceUrl(bad));
  }
});

test('normalizer preserves [longitude, latitude], null event time and source identity', () => {
  const result = normalizeGeoJSON(collection([point([22.9444, 40.6401], { name: 'Θεσσαλονίκη', description: '<b>Text stays text</b>', url: 'javascript:alert(1)' })]), source);
  assert.equal(result.features.length, 1);
  assert.deepEqual(result.features[0].geometry.coordinates, [22.9444, 40.6401]);
  assert.equal(result.features[0].properties.time, null);
  assert.equal(result.features[0].properties.url, '');
  assert.equal(result.features[0].properties.sourceId, source.id);
  assert.equal(result.features[0].properties.title, 'Θεσσαλονίκη');
});

test('invalid coordinates and unsupported polygons are reported, not invented', () => {
  const result = normalizeGeoJSON(collection([point([22, 40]), point(['22', 40]), point([181, 40]), point([22, NaN]), { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] }, properties: {} }]), source);
  assert.equal(result.features.length, 1);
  assert.equal(result.skipped, 4);
  assert.throws(() => normalizeGeoJSON(collection([point([181, 40])]), source), /No valid/);
  assert.throws(() => normalizeGeoJSON({ title: 'HTML or RSS is not GeoJSON' }, source), /Expected GeoJSON/);
});

test('MultiPoints expand with unique IDs and ISO event times', () => {
  const result = normalizeGeoJSON({ type: 'Feature', id: 'abc', geometry: { type: 'MultiPoint', coordinates: [[1, 2], [3, 4]] }, properties: { date: '2027-01-01T00:00:00Z' } }, source);
  assert.equal(result.features.length, 2);
  assert.notEqual(result.features[0].id, result.features[1].id);
  assert.equal(result.features[0].properties.time, Date.parse('2027-01-01T00:00:00Z'));
});

test('feature cap is explicit and bounded', () => {
  const result = normalizeGeoJSON(collection(Array.from({ length: MAX_FEATURES + 2 }, () => point([1, 2]))), source);
  assert.equal(result.features.length, MAX_FEATURES);
  assert.equal(result.truncated, true);
});

test('stored configurations survive malformed storage and cannot add invalid URLs', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(saveSources([source], storage), true);
  assert.equal(readSources(storage)[0].url, source.url);
  storage.setItem(SOURCE_STORAGE_KEY, 'broken');
  assert.deepEqual(readSources(storage), []);
  assert.deepEqual(readSources({ getItem() { throw new Error('Storage disabled'); } }), []);
  assert.equal(saveSources([source], { setItem() { throw new Error('Storage disabled'); } }), false);
  assert.throws(() => createSource('Duplicate', source.url, [source]), /already/);
});

test('feed fetch enforces errors, malformed data and advertised size limit', async () => {
  await assert.rejects(loadCustomSource(source, { fetchImpl: async () => new Response('unavailable', { status: 503 }) }), /HTTP 503/);
  await assert.rejects(loadCustomSource(source, { fetchImpl: async () => new Response('<html>no</html>') }), /valid JSON/);
  await assert.rejects(loadCustomSource(source, { fetchImpl: async () => new Response('{}', { headers: { 'content-length': '6000000' } }) }), /5 MB/);
  const result = await loadCustomSource(source, { fetchImpl: async () => new Response(JSON.stringify(collection([point([0, 0])])) ) });
  assert.equal(result.features.length, 1);
  assert.equal(result.source, 'Research feed');
  assert.ok(result.fetchedAt > 0);
});

test('a failed source is never substituted with fabricated events', async () => {
  await assert.rejects(loadCustomSource(source, { fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), /CORS/);
});

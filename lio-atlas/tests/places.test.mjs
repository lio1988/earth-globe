import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { KINDS, loadPlaces, placeFeatures, placeProblem, revealZooms } from '../places.js';
import { PLACE_ICONS } from '../city-layers.js';

const catalogue = JSON.parse(await readFile(new URL('../assets/places/thessaloniki.json', import.meta.url), 'utf8'));
const reply = body => async () => new Response(JSON.stringify(body));
const tower = { id: 'w730026417', kind: 'monument', name: { el: 'Λευκός Πύργος', en: 'White Tower' }, lon: 22.94827, lat: 40.62637, fame: 32, wiki: { el: 'Λευκός Πύργος', en: 'White Tower of Thessaloniki' } };
const place = (id, lon, fame, more) => ({ ...tower, id, lon, fame, ...more });

test('the bundled places are valid, unique, inside greater Thessaloniki and carry date and licence', () => {
  assert.match(catalogue.dataDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(catalogue.licence, /ODbL/);
  assert.match(catalogue.attribution, /OpenStreetMap/);
  const { places } = catalogue;
  assert.deepEqual(places.map(item => [item.id, placeProblem(item)]).filter(([, problem]) => problem), []);
  assert.equal(new Set(places.map(item => item.id)).size, places.length);
  assert.ok(places.length > 120 && places.every(({ lon, lat }) => lon > 22.8 && lon < 23.1 && lat > 40.45 && lat < 40.75));
  for (const id of ['w730026417', 'w27406327', 'r13081351', 'w944528454']) assert.ok(places.some(item => item.id === id), id);
  assert.equal(places.filter(({ kind }) => kind === 'metro').length, 18);
});

test('every kind has a drawing and a name in both languages', () => {
  for (const [kind, { icon, el, en }] of Object.entries(KINDS)) assert.ok(PLACE_ICONS[icon] && el && en, kind);
});

test('an entry with a missing or foreign value is refused', () => {
  assert.equal(placeProblem(tower), '');
  for (const [change, problem] of [[{ id: '730026417' }, 'id'], [{ id: undefined }, 'id'], [{ id: 'w1/../x' }, 'id'], [{ kind: 'constructor' }, 'kind'], [{ name: { el: 'α' } }, 'name in both languages'],
    [{ lat: 91 }, 'coordinates'], [{ fame: -1 }, 'fame'], [{ fame: '3' }, 'fame'], [{ wiki: { de: 'x' } }, 'article'], [{ wiki: { el: '' } }, 'article']]) assert.equal(placeProblem({ ...tower, ...change }), problem);
  for (const broken of [null, undefined, {}, 'w1']) assert.notEqual(placeProblem(broken), '');
});

test('a place appears when there is room between it and every better known one', () => {
  // At zoom 13 one degree of longitude is 512 * 2^13 / 360 = 11,651 pixels wide.
  const far = 200 / 11_651, near = 30 / 11_651, door = 1 / 11_651;
  assert.deepEqual(revealZooms([place('w1', 22.94, 9), place('w2', 22.94 + far, 8), place('w3', 22.94 + near, 7), place('w4', 22.94 + door, 6)]), [13, 13, 14, 17]);
  assert.deepEqual(revealZooms([]), []);
  const { places } = catalogue, zooms = revealZooms(places), world = 512 * 2 ** 13;
  const at = ({ lon, lat }) => [(lon + 180) / 360 * world, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * world];
  const first = places.filter((_, index) => zooms[index] === 13).map(at);
  assert.ok(first.length > 10 && first.length < places.length / 2, `${first.length} at zoom 13`);
  first.forEach((a, index) => first.slice(index + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 54)));
});

test('places are described in the chosen language and link to their sources', () => {
  const plain = place('n5', 22.9, 40, { kind: 'metro', wiki: undefined });
  const [metro, white] = placeFeatures([tower, plain], 'en');
  assert.deepEqual([white.properties.title, white.properties.detail, white.properties.icon], ['White Tower', 'Monument', 'monument']);
  assert.equal(white.properties.url, 'https://www.openstreetmap.org/way/730026417');
  assert.equal(white.properties.article, 'https://en.wikipedia.org/wiki/White_Tower_of_Thessaloniki');
  assert.deepEqual([metro.properties.detail, metro.properties.url, metro.properties.article], ['Metro station', 'https://www.openstreetmap.org/node/5', null]);
  // Without an article in the chosen language, the other one is better than none.
  assert.equal(placeFeatures([{ ...tower, wiki: { el: 'Κτίριο; Β/Γ?' } }], 'en')[0].properties.article, 'https://el.wikipedia.org/wiki/%CE%9A%CF%84%CE%AF%CF%81%CE%B9%CE%BF%3B_%CE%92%2F%CE%93%3F');
});

test('places say from when their data is, and a broken file is an error', async () => {
  const load = body => loadPlaces({ base: 'https://atlas.example/', fetchImpl: reply(body) });
  const { features, checkedAt } = await load({ ...catalogue, places: [...catalogue.places, { id: 'x' }, null] });
  assert.equal(features.length, catalogue.places.length);
  assert.equal(checkedAt, catalogue.dataDate);
  await assert.rejects(load({}), { code: 'schema' });
});

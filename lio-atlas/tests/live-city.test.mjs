import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { congestedRoads, decodeLine, encodeLine, joinTraffic, loadTraffic } from '../traffic.js';
import { loadAircraft, parseAircraft } from '../aircraft.js';
import { cameraCredit, cameraFeatures, cameraFeed, cameraMedia, cameraProblem, loadCameras, parseCameras } from '../cameras.js';
import { sameView, sharedLayers } from '../monitor.js';

const asset = async name => JSON.parse(await readFile(new URL(`../assets/${name}`, import.meta.url), 'utf8'));
const NOON = Date.UTC(2027, 0, 1, 10, 15), base = 'https://atlas.example/';
const reply = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });

// --- Traffic ---------------------------------------------------------------

test('compact road lines survive a round trip at five decimals', () => {
  const line = [[22.94115, 40.63318], [22.94001, 40.6325], [-0.00001, -0.00002], [179.99999, 84.9]];
  assert.deepEqual(decodeLine(encodeLine(line)), line);
});

test('the bundled roads are complete, inside greater Thessaloniki and carry their licence', async () => {
  const roads = await asset('roads/thessaloniki.json'), ways = Object.values(roads.ways);
  assert.ok(ways.length > 3000);
  assert.match(JSON.stringify(roads).slice(0, 600), /OpenStreetMap/);
  assert.match(JSON.stringify(roads).slice(0, 600), /ODbL/);
  for (const [name, rank, oneway, line] of ways) {
    assert.ok(typeof roads.names[name] === 'string' && Number.isInteger(rank) && [0, 1].includes(Number(oneway)));
    const points = decodeLine(line);
    assert.ok(points.length > 1 && points.every(([x, y]) => x > 22.5 && x < 23.5 && y > 40.3 && y < 41), line.slice(0, 20));
  }
});

const table = { names: ['', 'Εγνατία', 'Νίκης'], ways: {
  10: [1, 3, 0, encodeLine([[22.94, 40.63], [22.95, 40.64]])], 20: [2, 2, 1, encodeLine([[22.93, 40.63], [22.94, 40.62]])], 30: [0, 1, 0, encodeLine([[22.9, 40.6], [22.91, 40.6]])] } };

test('measurements are joined to real roads only, drawn with the flow, newest first', () => {
  const features = joinTraffic(table, { roads: [[10, 1, 3, NOON], [10, 2, 1, NOON], [20, 1, 2, NOON - 1], [20, 2, 3, NOON], [99, 1, 3, NOON], [30, 1, 1, NOON], [30, 1, 9, NOON]] });
  const by = Object.fromEntries(features.map(feature => [feature.id, feature]));
  assert.deepEqual(Object.keys(by).sort(), ['traffic-10-1', 'traffic-10-2', 'traffic-20', 'traffic-30-1']);
  assert.deepEqual(by['traffic-10-2'].geometry.coordinates, [...by['traffic-10-1'].geometry.coordinates].reverse());
  assert.equal(by['traffic-20'].properties.level, 3);
  assert.match(by['traffic-10-1'].properties.title, /^Εγνατία · Υψηλή/);
  assert.match(joinTraffic(table, { roads: [[30, 1, 1, NOON]] }, 'en')[0].properties.title, /^Unnamed road · Light/);
  assert.deepEqual(congestedRoads(features).map(feature => feature.properties.road), ['Εγνατία', 'Νίκης']);
  for (const broken of [null, {}, { roads: 1 }]) assert.throws(() => joinTraffic(table, broken), { code: 'schema' });
});

test('traffic reports a failing source instead of an empty city, and reads the roads once', async () => {
  let roads = 0, fail = true;
  const fetchImpl = async url => {
    if (url.includes('/assets/roads/')) { roads++; return reply(table)(); }
    assert.match(url, /\/api\/live\/traffic\/thessaloniki$/);
    return fail ? reply({ error: 'x' }, 429)() : reply({ fetchedAt: NOON, newest: NOON, roads: [[10, 1, 2, NOON]] })();
  };
  await assert.rejects(loadTraffic({ base, fetchImpl }), { code: 'http', status: 429 });
  fail = false;
  const result = await loadTraffic({ base, fetchImpl });
  assert.equal(result.features.length, 1);
  assert.deepEqual([result.newest, result.source, roads], [NOON, 'ΕΚΕΤΑ / ΙΜΕΤ', 1]);
});

// --- Aircraft --------------------------------------------------------------

test('aircraft are described with units, and only where they were really reported', async () => {
  const payload = { fetchedAt: NOON, aircraft: [
    { id: '4692d1', flight: 'AEE123', registration: 'SX-DNA', type: 'A320', lon: 22.9, lat: 40.6, altitude: 3000, speed: 180, climb: -640, track: 95, time: NOON },
    { id: 'abc123', flight: '', registration: '', type: '', lon: 22.97, lat: 40.52, ground: true, altitude: 0, speed: null, track: null, time: NOON },
    { id: 'no-time', lon: 22, lat: 40 }, { id: 'no-place', time: NOON }] };
  const [air, ground, ...rest] = parseAircraft(payload, 'en');
  assert.equal(rest.length, 0);
  assert.equal(air.properties.detail, 'A320 · SX-DNA · 910 m (3,000 ft) · Descending · 333 km/h');
  assert.deepEqual([air.properties.track, air.properties.time, air.geometry.coordinates], [95, NOON, [22.9, 40.6]]);
  assert.deepEqual([ground.properties.title, ground.properties.detail], ['Aircraft abc123', 'On the ground']);
  const loaded = await loadAircraft({ base, fetchImpl: reply(payload) });
  assert.deepEqual([loaded.fetchedAt, loaded.source], [NOON, 'adsb.lol']);
  await assert.rejects(loadAircraft({ base, fetchImpl: reply({ planes: [] }) }), { code: 'schema' });
});

// --- Cameras ---------------------------------------------------------------

test('every camera in every catalogue is valid, unique and shown through its host only', async () => {
  for (const name of (await readdir(new URL('../assets/cameras/', import.meta.url))).filter(file => file.endsWith('.json'))) {
    const { cameras, checkedAt } = await asset(`cameras/${name}`);
    assert.match(checkedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(cameras.map(camera => [camera.id, cameraProblem(camera)]).filter(([, problem]) => problem), []);
    assert.equal(parseCameras({ cameras }).length, cameras.length, 'two cameras share an id');
    assert.equal(new Set(cameras.map(camera => `${camera.embed.kind} ${camera.embed.id}`)).size, cameras.length, 'one picture twice');
    for (const camera of cameras) {
      const media = cameraMedia(camera), host = new URL(media.src).host;
      assert.ok(['www.youtube-nocookie.com', 'webcams.windy.com', 'embed.skylinewebcams.com'].includes(host), host);
      assert.ok(media.src.startsWith('https://') && media.src.includes(camera.embed.id));
      // Windy's terms ask for this line; the others need no extra text.
      assert.equal(cameraCredit(camera).length, camera.embed.kind === 'windy' ? 2 : 0);
    }
    // YouTube allows one player per page that starts by itself. The wall shows four.
    for (let page = 0; page < cameras.length; page += 4) assert.ok(cameras.slice(page, page + 4).filter(camera => camera.embed.kind === 'youtube-live').length <= 1);
  }
});

test('the catalogue cannot load an address, a foreign page or an unknown player', () => {
  const good = { id: 'test-cam', name: { el: 'α', en: 'a' }, view: { el: 'β', en: 'b' }, lon: 22.9, lat: 40.6, operator: { name: 'x', url: 'https://example.com/' }, embed: { kind: 'windy', id: '1171040535' } };
  assert.equal(cameraProblem(good), '');
  for (const [change, problem] of [[{ id: 'A' }, 'id'], [{ name: { el: 'α' } }, 'name or view in both languages'], [{ lon: 200 }, 'coordinates'], [{ heading: 360 }, 'heading'],
    [{ operator: { name: 'x', url: 'javascript:alert(1)' } }, 'operator name and page'], [{ embed: { kind: 'rtsp', id: '1' } }, 'embed kind'], [{ embed: { kind: 'constructor', id: '1' } }, 'embed kind'],
    [{ embed: { kind: 'windy', id: '1171040535&x=https://example.com' } }, 'embed id'], [{ embed: { kind: 'windy', id: '1171040535', player: 'x' } }, 'embed player'],
    [{ embed: { kind: 'skyline', id: '570', title: 't' } }, 'embed page and title']]) assert.equal(cameraProblem({ ...good, ...change }), problem);
  assert.equal(parseCameras({ cameras: [good, good, {}, null] }).length, 1);
  assert.throws(() => parseCameras({}), { code: 'schema' });
});

test('SkylineWebcams is embedded with its own unmodified picture link', async () => {
  const camera = (await asset('cameras/thessaloniki.json')).cameras.find(item => item.embed.kind === 'skyline');
  assert.deepEqual(cameraMedia(camera), { type: 'picture', src: `https://embed.skylinewebcams.com/img/${camera.embed.id}.jpg`, alt: camera.embed.title, href: camera.operator.url });
  assert.equal(cameraFeed(camera), 'snapshot');
});

test('cameras are described in the chosen language and only a live stream is called live', async () => {
  const payload = await asset('cameras/thessaloniki.json');
  const { features, checkedAt } = await loadCameras({ base, lang: 'en', fetchImpl: reply(payload) });
  assert.equal(checkedAt, payload.checkedAt);
  assert.equal(features[0].properties.title, payload.cameras[0].name.en);
  assert.equal(cameraFeatures(payload.cameras, 'el')[0].properties.title, payload.cameras[0].name.el);
  for (const { properties } of features) assert.equal(properties.live, cameraFeed(properties.camera) === 'video');
});

// --- Shared links ----------------------------------------------------------

test('the city view and the layer names of an OSIRIS link select the right sources', () => {
  const ids = ['cameras', 'traffic', 'aircraft', 'quakes', 'natural', 'iss'];
  assert.deepEqual([...sharedLayers('maritime,satellites,cctv,cctv_previews,flights,earthquakes', ids).selected].sort(), ['aircraft', 'cameras', 'iss', 'quakes']);
  assert.equal(sameView(ids.map(id => ({ id, enabled: ['cameras', 'traffic', 'aircraft'].includes(id) }))), 'city');
});

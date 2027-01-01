import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENDPOINTS, CITIES, DataSourceError, isValidCoordinates, safeUrl, fetchJSON,
  parseEarthquakes, parseNaturalEvents, parseISS, parsePlaces, parseWeather,
  loadEarthquakes, loadNaturalEvents, loadISS, searchPlaces, getWeather,
} from '../data.js';

const NOW = Date.UTC(2027, 0, 1, 12);
const okJSON = (payload) => async () => ({ ok: true, status: 200, json: async () => payload });
const quake = (id = 'test-1', overrides = {}) => ({
  type: 'Feature', id,
  geometry: { type: 'Point', coordinates: [22.9, 40.6, 8.4] },
  properties: { mag: 3.2, place: 'Test fixture', time: NOW - 60_000,
    url: 'https://earthquake.usgs.gov/earthquakes/eventpage/test-1', ...overrides },
});
const quakes = (features) => ({ type: 'FeatureCollection', features });
const event = (id, geometry, overrides = {}) => ({
  id, title: 'Test natural event', closed: null, categories: [{ title: 'Wildfires' }],
  sources: [{ url: 'https://example.org/event' }], geometry, ...overrides,
});
const point = (date, coordinates = [20, 40]) => ({ type: 'Point', date, coordinates });
const iss = (overrides = {}) => ({
  id: 25544, units: 'kilometers', latitude: 38, longitude: 24,
  altitude: 420, velocity: 27_500, timestamp: NOW / 1000, ...overrides,
});
const weather = (overrides = {}) => ({
  latitude: 40.625, longitude: 22.95,
  current_units: { time: 'unixtime', temperature_2m: '°C', apparent_temperature: '°C', wind_speed_10m: 'km/h', weather_code: 'wmo code' },
  current: { time: NOW / 1000, temperature_2m: 9.5, apparent_temperature: 7.3, wind_speed_10m: 11.4, weather_code: 3 },
  ...overrides,
});

test('coordinates reject coercion, infinities and out-of-range values; preserve zero', () => {
  assert.equal(isValidCoordinates(0, 0), true);
  assert.equal(isValidCoordinates(-180, 90), true);
  for (const coords of [[null, 0], ['22', 40], [0, false], [Infinity, 0], [181, 0], [0, -91]]) {
    assert.equal(isValidCoordinates(...coords), false);
  }
});

test('untrusted URLs accept only absolute http(s) links without credentials', () => {
  assert.equal(safeUrl('https://example.org/test'), 'https://example.org/test');
  for (const value of ['javascript:alert(1)', 'data:text/html,test', '//evil.example', '/relative', 'https://user:pass@example.org', null]) {
    assert.equal(safeUrl(value), '');
  }
});

test('USGS parser preserves coordinate order, units and UTC milliseconds', () => {
  const result = parseEarthquakes(quakes([quake()]), NOW);
  assert.equal(result.fetchedAt, NOW);
  assert.match(result.source, /USGS/);
  assert.deepEqual(result.features[0].geometry.coordinates, [22.9, 40.6]);
  assert.equal(result.features[0].properties.time, NOW - 60_000);
  assert.equal(result.features[0].properties.magnitude, 3.2);
  assert.match(result.features[0].properties.detail, /8\.4 km/);
});

test('USGS rejects malformed records and excludes stale, duplicate and below-threshold earthquakes', () => {
  const invalidGeometry = { ...quake('bad-coords'), geometry: { type: 'Point', coordinates: [null, 0] } };
  const invalidType = { ...quake('line'), geometry: { type: 'LineString', coordinates: [[20, 40], [21, 41]] } };
  const result = parseEarthquakes(quakes([
    quake('valid'), quake('valid'), quake('old', { time: NOW - 86_400_001 }),
    quake('future', { time: NOW + 600_000 }), quake('small', { mag: 2.4 }),
    quake('null-mag', { mag: null }), quake('null-time', { time: null }),
    invalidGeometry, invalidType, null,
  ]), NOW);
  assert.equal(result.features.length, 1);
  assert.equal(result.features[0].properties.id, 'valid');
  assert.throws(() => parseEarthquakes({ features: [] }), DataSourceError);
  assert.deepEqual(parseEarthquakes(quakes([]), NOW).features, []);
});

test('USGS malicious event link is replaced with canonical escaped provider link', () => {
  const result = parseEarthquakes(quakes([quake('id/with?punctuation', { url: 'javascript:alert(1)' })]), NOW);
  assert.equal(result.features[0].properties.url,
    'https://earthquake.usgs.gov/earthquakes/eventpage/id%2Fwith%3Fpunctuation');
});

test('EONET selects newest dated geometry even when records are unordered', () => {
  const result = parseNaturalEvents({ events: [event('event-1', [
    point('2027-01-01T10:00:00Z', [25, 45]), point('2026-12-30T00:00:00Z', [20, 40]),
  ])] }, NOW);
  assert.deepEqual(result.features[0].geometry.coordinates, [25, 45]);
  assert.equal(result.features[0].properties.time, Date.parse('2027-01-01T10:00:00Z'));
  assert.equal(result.features[0].properties.kind, 'natural');
});

test('EONET omits latest polygons, invalid positions and closed events; does not invent centroids', () => {
  const latestPolygon = event('poly', [point('2026-12-30T00:00:00Z'),
    { type: 'Polygon', date: '2027-01-01T00:00:00Z', coordinates: [[[20, 40], [21, 40], [20, 40]]] }]);
  const result = parseNaturalEvents({ events: [latestPolygon,
    event('bad', [point('2027-01-01T00:00:00Z', [10, 100])]),
    event('closed', [point('2027-01-01T00:00:00Z')], { closed: '2027-01-01T01:00:00Z' }),
    event('missing-date', [point('not-a-date')]), null,
  ] }, NOW);
  assert.deepEqual(result.features, []);
  assert.throws(() => parseNaturalEvents({ events: null }), DataSourceError);
});

test('ISS parser converts seconds once and rejects wrong satellite, units or invalid position', () => {
  const result = parseISS(iss(), NOW);
  assert.equal(result.features[0].properties.time, NOW);
  assert.deepEqual(result.features[0].geometry.coordinates, [24, 38]);
  for (const overrides of [{ id: 1 }, { units: 'miles' }, { latitude: '38' }, { longitude: 181 }, { timestamp: null }]) {
    assert.throws(() => parseISS(iss(overrides), NOW), DataSourceError);
  }
});

test('geocoding accepts documented empty result and rejects invalid points without coercion', () => {
  assert.deepEqual(parsePlaces({ generationtime_ms: 0.1 }), []);
  const valid = { id: 734077, name: 'Thessaloniki', latitude: 40.64, longitude: 22.94, country: 'Greece', country_code: 'GR' };
  const parsed = parsePlaces({ results: [valid, valid, { ...valid, id: 1, latitude: null }, { ...valid, id: 2, name: '' }] });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].label, 'Thessaloniki, Greece');
  assert.throws(() => parsePlaces({ results: 'invalid' }), DataSourceError);
  assert.throws(() => parsePlaces({ error: true }), DataSourceError);
});

test('weather parser preserves units and reports provider grid centre', () => {
  const parsed = parseWeather(weather());
  assert.equal(parsed.temperature, 9.5);
  assert.equal(parsed.apparentTemperature, 7.3);
  assert.equal(parsed.windSpeed, 11.4);
  assert.equal(parsed.time, NOW);
  assert.equal(parsed.latitude, 40.625);
  assert.equal(parsed.weatherCode, 3);
});

test('weather rejects missing data and unexpected units rather than rendering null as zero', () => {
  for (const overrides of [
    { current: { ...weather().current, temperature_2m: null } },
    { current: { ...weather().current, wind_speed_10m: -1 } },
    { current: { ...weather().current, weather_code: '3' } },
    { current_units: { ...weather().current_units, wind_speed_10m: 'mph' } },
    { current_units: { ...weather().current_units, time: 'iso8601' } },
  ]) assert.throws(() => parseWeather(weather(overrides)), DataSourceError);
});

test('request helper handles HTTP, invalid JSON, upstream and network failures without fake results', async () => {
  await assert.rejects(fetchJSON(ENDPOINTS.iss, { fetchImpl: async () => ({ ok: false, status: 429 }) }), { code: 'http' });
  await assert.rejects(fetchJSON(ENDPOINTS.iss, { fetchImpl: async () => ({ ok: true, json: async () => { throw new SyntaxError(); } }) }), { code: 'schema' });
  await assert.rejects(fetchJSON(ENDPOINTS.iss, { fetchImpl: okJSON({ error: true }) }), { code: 'upstream' });
  await assert.rejects(loadISS({ fetchImpl: async () => { throw new TypeError('Network failed'); } }), { code: 'network' });
});

test('request deadline aborts and rejects even if a transport ignores its abort signal', async () => {
  let signal;
  await assert.rejects(fetchJSON(ENDPOINTS.iss, {
    timeoutMs: 8,
    fetchImpl: async (_, options) => { signal = options.signal; return new Promise(() => {}); },
  }), { code: 'timeout' });
  assert.equal(signal.aborted, true);
});

test('all feed loaders use the documented fixed endpoints and include receipt timestamps', async () => {
  const cases = [
    [loadEarthquakes, ENDPOINTS.earthquakes, quakes([])],
    [loadNaturalEvents, ENDPOINTS.natural, { events: [] }],
    [loadISS, ENDPOINTS.iss, iss()],
  ];
  for (const [loader, expectedUrl, payload] of cases) {
    const result = await loader({ fetchImpl: async (url, options) => {
      assert.equal(url, expectedUrl);
      assert.equal(options.credentials, 'omit');
      return { ok: true, json: async () => payload };
    } });
    assert.equal(typeof result.fetchedAt, 'number');
    assert.equal(typeof result.sourceUrl, 'string');
  }
});

test('search skips short queries, encodes input and labels static fallback honestly', async () => {
  const neverFetch = async () => { assert.fail('short query must not call network'); };
  assert.deepEqual((await searchPlaces(' θ ', 'el', { fetchImpl: neverFetch })).results, []);
  const fallback = await searchPlaces('θεσσαλονικη', 'el', {
    fetchImpl: async (url) => {
      assert.equal(new URL(url).searchParams.get('name'), 'θεσσαλονικη');
      assert.equal(new URL(url).searchParams.get('language'), 'el');
      throw new Error('offline');
    },
  });
  assert.equal(fallback.fallback, true);
  assert.equal(fallback.results[0].id, 'thessaloniki');
  assert.match(fallback.source, /ενσωματωμένος/);
  assert.match(fallback.fallbackReason, /δεν είναι διαθέσιμη/);
  assert.equal(CITIES.every((place) => isValidCoordinates(place.longitude, place.latitude)), true);
  await assert.rejects(searchPlaces('NoSuchPlaceFixture', 'el', { fetchImpl: async () => { throw new Error('offline'); } }), { code: 'network' });
});

test('weather request is validated before networking and requests native units and UTC epoch time', async () => {
  await assert.rejects(getWeather(null, 22, { fetchImpl: async () => assert.fail('invalid input must not call network') }), TypeError);
  const result = await getWeather(40.64, 22.94, { fetchImpl: async (url) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('latitude'), '40.64');
    assert.equal(params.get('longitude'), '22.94');
    assert.equal(params.get('timeformat'), 'unixtime');
    assert.equal(params.get('temperature_unit'), 'celsius');
    assert.equal(params.get('wind_speed_unit'), 'kmh');
    return { ok: true, json: async () => weather() };
  } });
  assert.equal(result.temperature, 9.5);
});

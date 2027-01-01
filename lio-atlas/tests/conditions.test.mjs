import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWind, loadRain, loadWaves } from '../conditions.js';

const epoch = Date.UTC(2027, 0, 1, 12) / 1000;
function fixture(edit = () => {}) {
  const calls = [];
  const fetchImpl = async raw => {
    const url = new URL(raw);
    calls.push(url);
    const lat = url.searchParams.get('latitude').split(',').map(Number);
    const lng = url.searchParams.get('longitude').split(',').map(Number);
    const marine = url.pathname.endsWith('/marine');
    const data = lat.map((latitude, i) => ({
      latitude, longitude: lng[i],
      current_units: { time: 'unixtime', interval: 'seconds', ...(marine
        ? { wave_height: 'm', wave_direction: '°' }
        : { wind_speed_10m: 'km/h', wind_direction_10m: '°', precipitation: 'mm' }) },
      current: { time: epoch, interval: 900, ...(marine
        ? { wave_height: 1.25, wave_direction: 90 }
        : { wind_speed_10m: 12.3, wind_direction_10m: 0, precipitation: i * .1 }) },
    }));
    edit(data);
    return { ok: true, json: async () => data };
  };
  return { calls, fetchImpl };
}

test('wind and precipitation share a request, preserve timestamps and localize independent results', async () => {
  const f = fixture();
  const [wind, rain] = await Promise.all([loadWind(f), loadRain({ ...f, lang: 'en' })]);
  assert.equal(f.calls.length, 1);
  const [url] = f.calls;
  assert.equal(url.origin + url.pathname, 'https://api.open-meteo.com/v1/forecast');
  assert.equal(url.searchParams.get('models'), 'icon_seamless');
  assert.equal(url.searchParams.get('current'), 'wind_speed_10m,wind_direction_10m,precipitation');
  assert.equal(url.searchParams.get('timeformat'), 'unixtime');
  assert.equal(wind.features.length, 12);
  assert.equal(rain.features.length, 12);
  assert.equal(rain.fetchedAt, wind.fetchedAt);
  const first = wind.features[0], drop = rain.features[0].properties;
  assert.deepEqual(first.geometry, { type: 'Point', coordinates: [22.9444, 40.6401] });
  assert.equal(first.properties.time, epoch * 1000);
  assert.equal(first.properties.direction, 0);
  assert.match(first.properties.title, /Θεσσαλονίκη.*12,3 km\/h/);
  assert.match(first.properties.detail, /Από 0°/);
  assert.equal(drop.value, 0);
  assert.match(drop.title, /Thessaloniki.*0 mm/);
  assert.match(drop.detail, /precipitation.*15 min/);
  assert.equal(drop.interval, 900);
  assert.ok(!('direction' in drop));
  const en = await loadWind({ ...f, lang: 'en' });
  assert.ok(en.features.some(p => p.properties.title.startsWith('Heraklion')));
  assert.equal(f.calls.length, 1);
});

test('marine uses an independent batch, units and direction of origin', async () => {
  const f = fixture();
  await loadWind(f);
  const sea = await loadWaves({ ...f, lang: 'en' });
  assert.equal(f.calls.length, 2);
  const url = f.calls[1];
  assert.equal(url.origin + url.pathname, 'https://marine-api.open-meteo.com/v1/marine');
  assert.equal(url.searchParams.get('models'), 'ecmwf_wam');
  assert.equal(url.searchParams.get('current'), 'wave_height,wave_direction');
  assert.equal(sea.features.length, 6);
  assert.equal(sea.features[0].properties.value, 1.25);
  assert.equal(sea.features[0].properties.direction, 90);
  assert.match(sea.features[0].properties.detail, /Significant wave height.*From 90°.*ECMWF/);
  assert.match((await loadWaves(f)).features[0].properties.title, /Θερμαϊκός.*1,25 m/);
  assert.equal(f.calls.length, 2);
});

test('cache expires after ten minutes and does not share mutable GeoJSON or transports', async t => {
  const f = fixture();
  let now = epoch * 1000;
  t.mock.method(Date, 'now', () => now);
  const first = await loadWind(f);
  first.features[0].geometry.coordinates[0] = 90;
  now += 599_999;
  const second = await loadWind(f);
  assert.equal(second.features[0].geometry.coordinates[0], 22.9444);
  assert.equal(first.fetchedAt, second.fetchedAt);
  assert.equal(f.calls.length, 1);
  now++;
  assert.equal((await loadRain(f)).fetchedAt, now);
  assert.equal(f.calls.length, 2);
  const other = fixture();
  await loadRain(other);
  assert.equal(other.calls.length, 1);
});

test('omit invalid cells independently, including bad units, coordinates and dates', async () => {
  const f = fixture(rows => {
    rows[0].current.wind_speed_10m = null;
    rows[1].current.wind_direction_10m = 361;
    rows[2].current_units.wind_speed_10m = 'mph';
    rows[3].current.precipitation = -1;
    rows[4].current_units.precipitation = 'inch';
    rows[5].current.interval = 0;
    rows[6].current.time = null;
    rows[7].longitude = 1;
    rows[8] = null;
    rows[9].current_units.time = 'iso8601';
  });
  assert.equal((await loadWind(f)).features.length, 5);
  assert.equal((await loadRain(f)).features.length, 5);
  assert.equal(f.calls.length, 1);
  const bad = fixture(rows => rows.forEach(row => row.current.wave_direction = '30'));
  await assert.rejects(loadWaves(bad), { code: 'schema' });
  await assert.rejects(loadWaves(bad), { code: 'schema' });
  assert.equal(bad.calls.length, 2);
  await assert.rejects(loadRain(fixture(rows => rows.shift())), { code: 'schema' });
});

test('timeouts abort even an unresponsive transport and errors do not poison the cache', async () => {
  let signal;
  await assert.rejects(loadWind({ timeoutMs: 8, fetchImpl: (_, options) => {
    signal = options.signal;
    return new Promise(() => {});
  } }), { code: 'timeout' });
  assert.ok(signal.aborted);
  const f = fixture();
  let failed = false;
  const fetchImpl = async url => {
    if (failed) return f.fetchImpl(url);
    failed = true;
    return { ok: false, status: 429 };
  };
  await assert.rejects(loadRain({ fetchImpl }), { code: 'http' });
  assert.equal((await loadWind({ fetchImpl })).features.length, 12);
});

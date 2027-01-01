import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT_URL, CONGESTION_URL, ROUTES, athensTime, congestionRows, createGateway, currentAircraft, recentCongestion } from '../gateway/live.js';

const NOON = Date.UTC(2027, 0, 1, 10, 20); // 12:20 in Thessaloniki
const row = (way, level, time = '2027-01-01 12:15:00.0', direction = 1) => ({ Link_id: way, Link_Direction: direction, Congestion: level, Timestamp: time });
const plane = { hex: '4692D1', flight: 'AEE123  ', r: 'SX-DNA', t: 'A320', lat: 40.6, lon: 22.9, alt_baro: 3000, gs: 180, track: 95, baro_rate: -640, seen_pos: 2 };
const json = (body, init) => new Response(JSON.stringify(body), init);

/** A gateway with its own clock and a counted, replaceable provider. */
function bench(answer, env = {}) {
  const state = { time: NOON, calls: [], answer };
  const gateway = createGateway({ env, now: () => state.time, fetchImpl: async (url, options) => { state.calls.push({ url, options }); return state.answer(url, options); } });
  state.ask = (name, method = 'GET') => gateway(new Request(`https://atlas.example/api/live/${name}`, { method }));
  return state;
}
const planes = () => json({ now: NOON, ac: [plane] });

test('only the listed sources exist and nothing from the visitor reaches a provider', async () => {
  const at = bench(planes);
  for (const name of ['', 'aircraft', 'aircraft/athens', 'constructor', '__proto__', 'https://example.com/', '..%2f..%2fetc']) assert.equal((await at.ask(name)).status, 404, name);
  for (const method of ['POST', 'PUT', 'DELETE']) assert.equal((await at.ask('aircraft/thessaloniki', method)).status, 405);
  assert.equal(at.calls.length, 0);
  assert.equal((await at.ask('aircraft/thessaloniki?url=https://example.com/&x=1')).status, 200);
  assert.deepEqual(at.calls.map(call => call.url), [AIRCRAFT_URL]);
  assert.equal(at.calls[0].options.redirect, 'error');
  assert.ok(Object.isFrozen(ROUTES));
});

test('visitors who arrive together share one request, and the reading stays fresh for 30 seconds', async () => {
  const at = bench(planes);
  const replies = await Promise.all(Array.from({ length: 6 }, () => at.ask('aircraft/thessaloniki')));
  assert.ok(replies.every(reply => reply.status === 200));
  assert.equal(at.calls.length, 1);
  at.time += 29_000; await at.ask('aircraft/thessaloniki'); assert.equal(at.calls.length, 1);
  at.time += 2_000; await at.ask('aircraft/thessaloniki'); assert.equal(at.calls.length, 2);
  // One request per 30 seconds: an hour of viewing stays far below 500 a day.
  assert.ok(3600 / ROUTES['aircraft/thessaloniki'].fresh <= 120);
});

test('a short outage keeps the last real reading with its own time, a longer one is an error', async () => {
  const at = bench(planes), first = await (await at.ask('aircraft/thessaloniki')).json();
  at.answer = () => new Response('down', { status: 503 });
  at.time += 60_000;
  const kept = await at.ask('aircraft/thessaloniki');
  assert.equal(kept.status, 200);
  assert.deepEqual(await kept.json(), first);
  assert.equal(first.fetchedAt, NOON);
  at.time += 31_000;
  const gone = await at.ask('aircraft/thessaloniki');
  assert.equal(gone.status, 502);
  assert.equal(gone.headers.get('cache-control'), 'no-store');
  assert.equal(gone.headers.get('netlify-cdn-cache-control'), null);
});

test('after a failure the provider is left alone for a while', async () => {
  const at = bench(() => { throw new TypeError('network'); });
  assert.equal((await at.ask('aircraft/thessaloniki')).status, 502);
  at.time += 10_000;
  assert.equal((await at.ask('aircraft/thessaloniki')).status, 502);
  assert.equal(at.calls.length, 1);
  at.time += 21_000; at.answer = planes;
  assert.equal((await at.ask('aircraft/thessaloniki')).status, 200);
});

test('a reached request limit is passed on, and respected until the provider reopens', async () => {
  const at = bench(() => new Response('slow down', { status: 429, headers: { 'Retry-After': '600' } }));
  const reply = await at.ask('aircraft/thessaloniki');
  assert.equal(reply.status, 429);
  assert.equal(reply.headers.get('retry-after'), '600');
  at.time += 300_000;
  const later = await at.ask('aircraft/thessaloniki');
  assert.equal(later.status, 429);
  assert.equal(later.headers.get('retry-after'), '300');
  assert.equal(at.calls.length, 1);
  at.time += 301_000; at.answer = planes;
  assert.equal((await at.ask('aircraft/thessaloniki')).status, 200);
});

test('an optional key goes to its own provider only and never into an answer', async () => {
  const key = 'example-key-for-this-test';
  const at = bench(url => url === AIRCRAFT_URL ? planes() : json([row(1, 'Low')]), { ADSB_LOL_KEY: key });
  const reply = await at.ask('aircraft/thessaloniki'); await at.ask('traffic/thessaloniki');
  assert.equal(at.calls[0].options.headers['x-api-key'], key);
  assert.ok(at.calls.slice(1).every(call => !('x-api-key' in call.options.headers)));
  assert.ok(!(await reply.text() + JSON.stringify([...reply.headers])).includes(key));
  const without = bench(planes); await without.ask('aircraft/thessaloniki');
  assert.ok(!('x-api-key' in without.calls[0].options.headers));
});

test('traffic is read page by page until the short one', async () => {
  const sizes = [500, 500, 500, 120], asked = [];
  const rows = await congestionRows(async url => {
    const offset = Number(new URL(url).searchParams.get('offset')); asked.push(offset);
    return json(Array.from({ length: sizes[offset / 500] ?? 0 }, (_, i) => row(offset + i + 1, 'Low')));
  }, AbortSignal.timeout(5000));
  assert.equal(rows.length, 1620);
  assert.deepEqual(rows.map(item => item.Link_id), Array.from({ length: 1620 }, (_, i) => i + 1));
  assert.ok(asked.length <= 6, `${asked.length} requests`);
  await assert.rejects(congestionRows(async () => json({ error: 'x' }), AbortSignal.timeout(5000)), /Unexpected traffic format/);
});

test('one page that hangs is asked again and does not cost the others', async () => {
  const alive = setInterval(() => {}, 20), tries = new Map();
  try {
    const rows = await congestionRows((url, { signal }) => {
      const offset = Number(new URL(url).searchParams.get('offset'));
      tries.set(offset, (tries.get(offset) ?? 0) + 1);
      if (offset === 500 && tries.get(offset) === 1) return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
      return Promise.resolve(json(Array.from({ length: offset < 1000 ? 500 : offset === 1000 ? 3 : 0 }, (_, i) => row(offset + i + 1, 'High'))));
    }, AbortSignal.timeout(5000), 40);
    assert.equal(rows.length, 1003);
    assert.equal(tries.get(500), 2);
  } finally { clearInterval(alive); }
});

test('traffic pages come from one fixed address', async () => {
  const at = bench(() => json([row(7, 'High'), row(8, 'Low')]));
  const body = await (await at.ask('traffic/thessaloniki')).json();
  assert.ok(at.calls.every(call => call.url.startsWith(`${CONGESTION_URL}?offset=`)));
  assert.deepEqual(body.roads.map(([way, , level]) => [way, level]), [[7, 3], [8, 1]]);
  assert.equal(body.newest, Date.UTC(2027, 0, 1, 10, 15));
});

test('Greek local time is read correctly in winter, in summer and around the change', () => {
  assert.equal(athensTime('2027-01-01 12:15:00.0'), Date.UTC(2027, 0, 1, 10, 15));
  assert.equal(athensTime('2027-07-01 12:15:00'), Date.UTC(2027, 6, 1, 9, 15));
  assert.equal(athensTime('2027-03-28 02:45:00'), Date.UTC(2027, 2, 28, 0, 45));
  assert.equal(athensTime('2027-03-28 04:15:00'), Date.UTC(2027, 2, 28, 1, 15));
  assert.equal(athensTime('2027-10-31 05:00:00'), Date.UTC(2027, 9, 31, 3, 0));
  for (const bad of ['', null, '01/01/2027 12:15', '2027-01-01T12:15:00Z']) assert.equal(athensTime(bad), null);
});

test('old, future and broken measurements are not shown, and the newest time is kept', () => {
  const { newest, roads } = recentCongestion([
    row(1, 'Low', '2027-01-01 12:00:00'), row(1, 'High'), row(1, 'Medium', undefined, 2),
    row(2, 'High', '2027-01-01 11:15:00'), row(3, 'High', '2027-01-01 14:00:00'), row(4, 'Jammed'), row('x', 'Low'), row(5, 'Low', undefined, 3), null,
  ], NOON);
  assert.deepEqual(roads.map(([way, direction, level]) => [way, direction, level]), [[1, 1, 3], [1, 2, 2]]);
  assert.equal(newest, Date.UTC(2027, 0, 1, 10, 15));
  // Nothing in the last hour: no roads, but the app can say when the last measurement was.
  const night = recentCongestion([row(1, 'High', '2027-01-01 06:30:00')], NOON);
  assert.deepEqual(night, { newest: Date.UTC(2027, 0, 1, 4, 30), roads: [] });
  assert.throws(() => recentCongestion([{ anything: 1 }], NOON), /Unexpected traffic format/);
});

test('aircraft keep their own measuring time and lose anything that could be markup', () => {
  const list = currentAircraft({ now: NOON, ac: [plane, { ...plane, hex: 'zzz' }, { ...plane, seen_pos: 61 }, { ...plane, lat: 'x' },
    { ...plane, hex: '~a1b2c3', flight: '<b>X</b>', alt_baro: 'ground', track: undefined, true_heading: 40 }] }, NOON + 500);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], { id: '4692d1', flight: 'AEE123', registration: 'SX-DNA', type: 'A320', lon: 22.9, lat: 40.6, ground: false, altitude: 3000, speed: 180, climb: -640, track: 95, time: NOON - 2000, position: 'unknown' });
  assert.equal(list[1].flight, 'bXb');
  assert.ok(list[1].ground && list[1].altitude === 0 && list[1].track === 40);
  assert.throws(() => currentAircraft({ error: 'x' }, NOON), /Unexpected aircraft format/);
});

test('the public layer returns one-shot positions without aircraft identifiers', async () => {
  const at=bench(planes);
  const data=await (await at.ask('aircraft/thessaloniki')).json();
  assert.equal(data.aircraft[0].lon,plane.lon);
  assert.match(data.aircraft[0].id,/^snap-/);
  assert.doesNotMatch(JSON.stringify(data),/4692d1|AEE123|SX-DNA|registration|flight/i);
  at.time+=31000;
  const next=await (await at.ask('aircraft/thessaloniki')).json();
  assert.notEqual(next.aircraft[0].id,data.aircraft[0].id);
});

test('traffic rate limits stop immediate retries',async()=>{
  const at=bench(()=>new Response('limited',{status:429,headers:{'retry-after':'90'}}));
  assert.equal((await at.ask('traffic/thessaloniki')).status,429);
  assert.equal(at.calls.length,3);
  assert.equal((await at.ask('traffic/thessaloniki')).status,429);
  assert.equal(at.calls.length,3);
});

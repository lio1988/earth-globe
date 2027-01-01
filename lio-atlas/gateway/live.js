// Same-origin gateway for public feeds that a browser may not read directly
// because the provider sends no CORS header.
//
// This is deliberately not a proxy. Every route has one fixed upstream address,
// nothing from the visitor's request is forwarded, and unknown routes are 404.
// It runs unchanged as a Netlify Function (netlify/functions/live.mjs) and in
// the local server (scripts/serve.mjs). It stores nothing about visitors and needs
// no key. The one optional key stays in the server's environment (see Aircraft).

const CLIENT = 'public-map-gateway/1.0';
const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 9_000;
const finite = value => typeof value === 'number' && Number.isFinite(value);

async function readJSON(fetchImpl, url, signal, headers = {}) {
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': CLIENT, ...headers }, redirect: 'error', signal,
  });
  if (!response.ok) {
    const error = new Error(`Upstream returned ${response.status}`);
    // Over its limit, a provider says in how many seconds to come back.
    if (response.status === 429) error.comeBack = Math.min(86_400, Number(response.headers.get('retry-after')) || 3_600);
    throw error;
  }
  const body = await response.text();
  if (body.length > MAX_BYTES) throw new Error('Upstream response is too large');
  return JSON.parse(body);
}

// --- Road traffic ---------------------------------------------------------
// Hellenic Institute of Transport (CERTH/HIT), National Access Point, ODbL 1.0.
// https://data.nap.gov.gr/dataset/traffic-congestion
// Estimates from vehicles in motion, per quarter of an hour. Link_id is the
// OpenStreetMap way id; 500 records per page, continued with ?offset=.
//
// The feed has about 16 pages and no filter, and a single page can hang while
// the others answer at once. Be gentle with this public service: three pages at
// a time, ten minutes of cache, one retry per page, and a pause after a failure.
export const CONGESTION_URL = 'https://feed.opendata.imetb.gr/fcd/congestions.json';
const PAGE = 500;
const PARALLEL = 3;
const MAX_PAGES = 30;
const PAGE_TIMEOUT_MS = 3_500;
const LEVELS = { Low: 1, Medium: 2, High: 3 };
const TRAFFIC_AGE = 60 * 60_000;

export async function congestionRows(fetchImpl, signal, timeoutMs = PAGE_TIMEOUT_MS) {
  const pages = [];
  let next = 0, last = MAX_PAGES - 1;
  async function read(index, attempts = 2) {
    try { return await readJSON(fetchImpl, `${CONGESTION_URL}?offset=${index * PAGE}`, AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])); }
    catch (error) {
      if (error.comeBack || signal.aborted || attempts < 2) throw error;
      return read(index, attempts - 1);
    }
  }
  async function worker() {
    while (next <= last) {
      const index = next++;
      const rows = await read(index);
      if (!Array.isArray(rows)) throw new Error('Unexpected traffic format');
      pages[index] = rows;
      if (rows.length < PAGE) last = Math.min(last, index);
    }
  }
  try { await Promise.all(Array.from({ length: PARALLEL }, worker)); }
  finally { last = -1; }
  return pages.flat();
}

const athensClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Athens', hour: '2-digit', hourCycle: 'h23' });

/** The provider writes local Greek time without an offset (UTC+2, or UTC+3 in summer). */
export function athensTime(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(text ?? '');
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  for (const offset of [3, 2]) {
    const time = wall - offset * 3_600_000;
    if (Number(athensClock.format(time)) === hour) return time;
  }
  return null;
}

/** Compact [way, direction, level, time] rows, newest per direction, never older than an hour. */
export function recentCongestion(rows, now) {
  const latest = new Map();
  let newest = null;
  for (const row of rows) {
    const way = Number(row?.Link_id), direction = Number(row?.Link_Direction);
    const level = LEVELS[row?.Congestion], time = athensTime(row?.Timestamp);
    if (!level || time === null || !Number.isSafeInteger(way) || way <= 0 || ![1, 2].includes(direction)) continue;
    if (time > now + 300_000) continue;
    if (newest === null || time > newest) newest = time;
    if (now - time > TRAFFIC_AGE) continue;
    const key = `${way}:${direction}`;
    if (!(latest.get(key)?.[3] >= time)) latest.set(key, [way, direction, level, time]);
  }
  if (newest === null) throw new Error('Unexpected traffic format');
  return { newest, roads: [...latest.values()] };
}

async function traffic(fetchImpl, now) {
  const rows = await congestionRows(fetchImpl, AbortSignal.timeout(TIMEOUT_MS));
  return { fetchedAt: now(), ...recentCongestion(rows, now()) };
}

// --- Aircraft -------------------------------------------------------------
// adsb.lol community receivers, ODbL 1.0. https://www.adsb.lol/docs/open-data/api/
// A fixed 100 nautical mile circle around Thessaloniki airport (SKG).
//
// Without a key the provider allows 500 requests a day per address. Everyone who
// is watching shares one request per 30 seconds: about four hours of viewing a
// day. A free key raises the limit: set ADSB_LOL_KEY in the environment of the
// server or of the Netlify site, never in a file of this repository.
export const AIRCRAFT_URL = 'https://api.adsb.lol/v2/point/40.52/22.97/100';
/**
 * How a position was found: sent by the aircraft itself (ADS-B, ADS-C), or worked out by
 * receivers (MLAT) or radar (TIS-B). https://github.com/wiedehopf/readsb, README-json.md
 */
const positionFrom = type => /^ads[bcr]/.test(type) ? 'sent' : /^(mlat|tisb)/.test(type) ? 'calculated' : 'unknown';
const label = (value, limit) => typeof value === 'string' ? value.replace(/[^\w .-]/g, '').trim().slice(0, limit) : '';

export function currentAircraft(payload, now) {
  if (!Array.isArray(payload?.ac)) throw new Error('Unexpected aircraft format');
  const measured = finite(payload.now) ? payload.now : now;
  const aircraft = [];
  for (const item of payload.ac) {
    const id = /^~?[0-9a-f]{6}$/i.test(item?.hex) ? item.hex.toLowerCase() : '';
    const { lat, lon, seen_pos: age } = item ?? {};
    if (!id || !finite(lat) || !finite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    if (!finite(age) || age < 0 || age > 60) continue;
    const ground = item.alt_baro === 'ground';
    aircraft.push({
      id, flight: label(item.flight, 10), registration: label(item.r, 12), type: label(item.t, 6), lon, lat, ground,
      altitude: ground ? 0 : finite(item.alt_baro) ? item.alt_baro : finite(item.alt_geom) ? item.alt_geom : null,
      speed: finite(item.gs) ? item.gs : null, climb: finite(item.baro_rate) ? item.baro_rate : null,
      track: finite(item.track) ? item.track : finite(item.true_heading) ? item.true_heading : null,
      time: Math.round(measured - age * 1000), position: positionFrom(item.type),
    });
  }
  return aircraft;
}

async function aircraft(fetchImpl, now, { ADSB_LOL_KEY: key } = {}) {
  const payload = await readJSON(fetchImpl, AIRCRAFT_URL, AbortSignal.timeout(TIMEOUT_MS), key ? { 'x-api-key': key } : {});
  // The public layer is a snapshot. Never send transponders, registrations or callsigns.
  const fetchedAt = now();
  const snapshots = currentAircraft(payload, fetchedAt).map(({ type, lon, lat, ground, altitude, speed, climb, track, time, position }, i) => ({
    id: 'snap-' + fetchedAt + '-' + i, type, lon, lat, ground, altitude, speed, climb, track, time, position
  }));
  return { fetchedAt, aircraft: snapshots };
}

// --- Routes ---------------------------------------------------------------
// Seconds. fresh: served from memory. stale: how old a reading may get while the
// provider is down. pause: no new attempt this soon after a failure; a provider
// that reports its limit (429) decides itself how long.
// A new public source is one entry here plus a test.
export const ROUTES = Object.freeze({
  'traffic/thessaloniki': { load: traffic, fresh: 600, stale: 1800, pause: 120 },
  'aircraft/thessaloniki': { load: aircraft, fresh: 30, stale: 90, pause: 30 },
});

const reply = (status, body, headers) => new Response(typeof body === 'string' ? body : JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers },
});

export function createGateway({ fetchImpl = globalThis.fetch, now = Date.now, env = globalThis.process?.env ?? {} } = {}) {
  const cache = new Map();
  async function read(name, route) {
    if (!cache.has(name)) cache.set(name, { body: '', at: 0, pending: null, waitUntil: 0, limited: false });
    const entry = cache.get(name);
    if (entry.body && now() - entry.at < route.fresh * 1000) return entry.body;
    try {
      if (!entry.pending && now() < entry.waitUntil) throw new Error('Waiting before the next attempt');
      // Visitors who arrive together share one upstream request.
      entry.pending ??= route.load(fetchImpl, now, env).then(data => {
        entry.body = JSON.stringify(data);
        entry.at = now();
      }, error => {
        entry.limited = error.comeBack > 0;
        entry.waitUntil = now() + Math.max(route.pause, error.comeBack ?? 0) * 1000;
        throw error;
      }).finally(() => { entry.pending = null; });
      await entry.pending;
    } catch (error) {
      // A short outage keeps the last real reading. It carries its own fetchedAt.
      if (!entry.body || now() - entry.at > route.stale * 1000) throw error;
    }
    return entry.body;
  }
  return async function handle(request) {
    const name = new URL(request.url).pathname.split('/api/live/')[1] ?? '';
    if (!Object.hasOwn(ROUTES, name)) return reply(404, { error: 'Unknown source.' }, { 'Cache-Control': 'no-store' });
    if (request.method !== 'GET') return reply(405, { error: 'Use GET.' }, { Allow: 'GET', 'Cache-Control': 'no-store' });
    const route = ROUTES[name];
    try {
      return reply(200, await read(name, route), {
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'Netlify-CDN-Cache-Control': `public, durable, max-age=${route.fresh}, stale-while-revalidate=${route.fresh}`,
      });
    } catch {
      const { limited, waitUntil } = cache.get(name);
      if (!limited) return reply(502, { error: 'The public source is not available right now.' }, { 'Cache-Control': 'no-store' });
      return reply(429, { error: 'The public source has reached its request limit.' },
        { 'Cache-Control': 'no-store', 'Retry-After': String(Math.max(1, Math.ceil((waitUntil - now()) / 1000))) });
    }
  };
}

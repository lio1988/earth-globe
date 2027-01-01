// Fixed model samples across Greece. These are neither stations nor alerts.
// Open-Meteo (CC BY 4.0, free API for non-commercial use), DWD ICON and ECMWF WAM.
// https://open-meteo.com/en/docs · https://open-meteo.com/en/docs/marine-weather-api
import { DataSourceError, ENDPOINTS, fetchJSON, isValidCoordinates } from './data.js';

// Greek name, English name, WGS84 longitude, latitude. The returned model
// grid centre may differ slightly from the requested point.
const land = [
  ['Θεσσαλονίκη', 'Thessaloniki', 22.9444, 40.6401],
  ['Αθήνα', 'Athens', 23.7275, 37.9838],
  ['Αλεξανδρούπολη', 'Alexandroupoli', 25.874, 40.846],
  ['Ιωάννινα', 'Ioannina', 20.853, 39.666],
  ['Κέρκυρα', 'Corfu', 19.9217, 39.6243],
  ['Λάρισα', 'Larissa', 22.419, 39.639],
  ['Πάτρα', 'Patras', 21.735, 38.246],
  ['Καλαμάτα', 'Kalamata', 22.114, 37.038],
  ['Μυτιλήνη', 'Mytilene', 26.555, 39.107],
  ['Ρόδος', 'Rhodes', 28.227, 36.434],
  ['Χανιά', 'Chania', 24.018, 35.5138],
  ['Ηράκλειο', 'Heraklion', 25.1442, 35.3387],
];
const sea = [
  ['Θερμαϊκός κόλπος', 'Thermaic Gulf', 22.92, 40.17],
  ['Βόρειο Αιγαίο', 'North Aegean', 24.9, 39.56],
  ['Ιόνιο πέλαγος', 'Ionian Sea', 19.5, 38.55],
  ['Σαρωνικός κόλπος', 'Saronic Gulf', 23.64, 37.72],
  ['Κρητικό πέλαγος', 'Sea of Crete', 25.1, 35.98],
  ['Νότια της Κρήτης', 'South of Crete', 24.9, 34.58],
];

const weather = {
  points: land, endpoint: ENDPOINTS.weather, source: 'Open-Meteo · DWD ICON',
  sourceUrl: 'https://open-meteo.com/en/docs',
  query: { current: 'wind_speed_10m,wind_direction_10m,precipitation',
    models: 'icon_seamless', wind_speed_unit: 'kmh', precipitation_unit: 'mm' },
};
const marine = {
  points: sea, endpoint: 'https://marine-api.open-meteo.com/v1/marine',
  source: 'Open-Meteo · ECMWF WAM', sourceUrl: 'https://open-meteo.com/en/docs/marine-weather-api',
  query: { current: 'wave_height,wave_direction', models: 'ecmwf_wam', cell_selection: 'sea' },
};
const layers = {
  wind: { batch: weather, key: 'wind_speed_10m', unit: 'km/h', bearing: 'wind_direction_10m' },
  rain: { batch: weather, key: 'precipitation', unit: 'mm' },
  waves: { batch: marine, key: 'wave_height', unit: 'm', bearing: 'wave_direction' },
};

// Share both pending requests and successful results, independently of UI language.
// A transport may be injected in tests. Never share results between transports.
const requests = new WeakMap();
const ttl = 10 * 60 * 1000;
function request(batch, fetchImpl, timeoutMs) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Invalid data request.');
  if (!requests.has(fetchImpl)) requests.set(fetchImpl, new Map());
  const cache = requests.get(fetchImpl);
  const old = cache.get(batch);
  if (old && Date.now() < old.expires) return old;
  const query = new URLSearchParams({
    longitude: batch.points.map(p => p[2]).join(','),
    latitude: batch.points.map(p => p[3]).join(','),
    timeformat: 'unixtime', ...batch.query,
  });
  const entry = {
    expires: Infinity,
    discard() { if (cache.get(batch) === entry) cache.delete(batch); },
  };
  entry.result = fetchJSON(batch.endpoint + '?' + query, { fetchImpl, timeoutMs }).then(rows => {
    if (!Array.isArray(rows) || rows.length !== batch.points.length) {
      throw new DataSourceError('Open-Meteo · Invalid location list', 'schema');
    }
    const fetchedAt = Date.now();
    entry.expires = fetchedAt + ttl;
    return { rows, fetchedAt };
  });
  cache.set(batch, entry);
  return entry;
}

function readPoint(kind, row, index, en) {
  const { batch, key, unit, bearing } = layers[kind];
  const point = batch.points[index];
  // Reject shifted batches rather than attaching a city's name to a different cell.
  if (!isValidCoordinates(row?.longitude, row?.latitude) ||
      Math.abs(row.longitude - point[2]) > .25 || Math.abs(row.latitude - point[3]) > .25) return;
  const { current: c, current_units: units } = row;
  // Current Unix seconds only. Millisecond input must not be multiplied twice.
  if (!Number.isSafeInteger(c?.time) || c.time <= 0 || c.time >= 1e11 ||
      units?.time !== 'unixtime' || units[key] !== unit ||
      !Number.isFinite(c[key]) || c[key] < 0) return;
  if (bearing && (units[bearing] !== '°' || !Number.isFinite(c[bearing]) ||
      c[bearing] < 0 || c[bearing] > 360)) return;
  const value = c[key], id = kind + '-' + index;
  const format = number => number.toLocaleString(en ? 'en-GB' : 'el-GR', { maximumFractionDigits: 3 });
  const title = point[en ? 1 : 0] + ' · ' + format(value) + ' ' + unit;
  let detail;
  if (kind === 'rain') {
    // Precipitation is a total over the preceding model interval, not mm/h.
    if (units.interval !== 'seconds' || !Number.isInteger(c.interval) ||
        c.interval <= 0 || c.interval > 86400) return;
    const minutes = format(c.interval / 60);
    detail = en ? `Total precipitation over the previous ${minutes} min` : `Συνολικός υετός στα προηγούμενα ${minutes} λεπτά`;
  } else {
    const label = kind === 'wind'
      ? (en ? 'Wind at 10 m' : 'Άνεμος στα 10 m')
      : (en ? 'Significant wave height' : 'Σημαντικό ύψος κύματος');
    detail = label + (en ? ' · From ' : ' · Από ') + format(c[bearing]) + '°';
  }
  detail += ' · ' + batch.source;
  return {
    type: 'Feature', id, geometry: { type: 'Point', coordinates: point.slice(2) },
    properties: { id, kind, value, unit, time: c.time * 1000, title, detail, description: detail,
      url: batch.sourceUrl, ...(bearing ? { direction: c[bearing] } : { interval: c.interval }) },
  };
}

async function load(kind, { fetchImpl = globalThis.fetch, timeoutMs, lang = 'el' } = {}) {
  const { batch } = layers[kind];
  const entry = request(batch, fetchImpl, timeoutMs);
  try {
    const { rows, fetchedAt } = await entry.result;
    const features = rows.map((row, i) => readPoint(kind, row, i, lang === 'en')).filter(Boolean);
    if (!features.length) throw new DataSourceError(lang === 'en'
      ? 'Open-Meteo returned no valid samples.' : 'Δεν υπάρχουν έγκυρα δείγματα Open-Meteo.', 'schema');
    return { features, fetchedAt, source: batch.source, sourceUrl: batch.sourceUrl };
  } catch (error) {
    entry.discard();
    throw error;
  }
}

export const loadWind = options => load('wind', options);
export const loadRain = options => load('rain', options);
export const loadWaves = options => load('waves', options);

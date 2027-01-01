/**
 * Lio Atlas public-data adapters. No keys, tracking, mock events or backend.
 *
 * Coordinates are WGS84 decimal degrees: GeoJSON always [longitude, latitude].
 * All returned times are UTC milliseconds since the Unix epoch. ISS/API weather
 * seconds are converted once here. Weather stays in Celsius and km/h; USGS depth
 * and ISS altitude are kilometres and are shown only as labelled text.
 *
 * Source specifications (checked 2027-01-01):
 * https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
 * https://eonet.gsfc.nasa.gov/docs/v3
 * https://wheretheiss.at/w/developer
 * https://open-meteo.com/en/docs/geocoding-api
 * https://open-meteo.com/en/docs
 *
 * Credit USGS, NASA EONET, Where the ISS at?, Open-Meteo and GeoNames in the UI.
 * Open-Meteo data: CC BY 4.0; its free API is for non-commercial use only.
 * https://open-meteo.com/en/licence | https://open-meteo.com/en/terms
 * WTIA allows roughly one request/second; consumers should refresh much slower.
 * EONET is approximate general-information data, not an emergency alert service.
 * https://eonet.gsfc.nasa.gov/what-is-eonet#disclaimer
 */

export const ENDPOINTS = Object.freeze({
  earthquakes: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  natural: 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=100',
  iss: 'https://api.wheretheiss.at/v1/satellites/25544?units=kilometers',
  geocoding: 'https://geocoding-api.open-meteo.com/v1/search',
  weather: 'https://api.open-meteo.com/v1/forecast',
});

const DAY_MS = 86_400_000;
const MAX_DATE_MS = 8.64e15;
const SOURCES = Object.freeze({
  earthquakes: { source: 'U.S. Geological Survey (USGS)', sourceUrl: 'https://earthquake.usgs.gov/' },
  natural: { source: 'NASA EONET', sourceUrl: 'https://eonet.gsfc.nasa.gov/' },
  iss: { source: 'Where the ISS at?', sourceUrl: 'https://wheretheiss.at/' },
  geocoding: { source: 'Open-Meteo / GeoNames', sourceUrl: 'https://open-meteo.com/en/docs/geocoding-api' },
  weather: { source: 'Open-Meteo', sourceUrl: 'https://open-meteo.com/' },
  cities: { source: 'Lio Atlas · ενσωματωμένος κατάλογος περιοχών', sourceUrl: '' },
});

export class DataSourceError extends Error {
  constructor(message, code = 'unavailable', options = {}) {
    super(message, options);
    this.name = 'DataSourceError';
    this.code = code;
  }
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const text = (value, limit = 300) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, limit) : '';
const milliseconds = (value) => finite(value) && value > 0 && value <= MAX_DATE_MS ? value : null;
const secondsToMilliseconds = (value) => finite(value) ? milliseconds(value * 1000) : null;
const isoMilliseconds = (value) => typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  ? milliseconds(Date.parse(value)) : null;

/** Strict numeric validation: null, empty strings and booleans are not zero. */
export function isValidCoordinates(longitude, latitude) {
  return finite(longitude) && finite(latitude)
    && longitude >= -180 && longitude <= 180 && latitude >= -90 && latitude <= 90;
}

/** Accept absolute web URLs only. Untrusted API URLs never become script links. */
export function safeUrl(value, fallback = '') {
  if (typeof value !== 'string' || value.length > 4096) return fallback;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? url.href : fallback;
  } catch {
    return fallback;
  }
}

function pointCoordinates(geometry) {
  if (!isObject(geometry) || geometry.type !== 'Point' || !Array.isArray(geometry.coordinates)) return null;
  const [longitude, latitude] = geometry.coordinates;
  return isValidCoordinates(longitude, latitude) ? [longitude, latitude] : null;
}

function feature(coordinates, properties) {
  return { type: 'Feature', id: properties.id, geometry: { type: 'Point', coordinates }, properties };
}

function feed(features, key, fetchedAt) {
  if (milliseconds(fetchedAt) === null) throw new TypeError('Invalid fetch timestamp.');
  return { features, fetchedAt, ...SOURCES[key] };
}

/**
 * Abort and reject after 12 seconds, including JSON-body parsing. Optional
 * fetchImpl/timeoutMs are dependency injection for offline tests, not API keys.
 */
export async function fetchJSON(url, { fetchImpl = globalThis.fetch, timeoutMs = 12_000 } = {}) {
  if (!safeUrl(url) || typeof fetchImpl !== 'function') throw new TypeError('Invalid data request.');
  if (!finite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 60_000) throw new TypeError('Invalid request timeout.');
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new DataSourceError('Η πηγή δεν απάντησε εγκαίρως.', 'timeout');
      reject(error);
      controller.abort(error);
    }, timeoutMs);
  });
  const request = Promise.resolve().then(async () => {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response || !response.ok) {
      const status = Number.isInteger(response?.status) ? ` (${response.status})` : '';
      throw Object.assign(new DataSourceError(`Η πηγή επέστρεψε σφάλμα${status}.`, 'http'), { status: response?.status });
    }
    let payload;
    try { payload = await response.json(); }
    catch (cause) { throw new DataSourceError('Η απάντηση της πηγής δεν είναι έγκυρο JSON.', 'schema', { cause }); }
    if (isObject(payload) && payload.error) {
      throw new DataSourceError('Η πηγή ανέφερε σφάλμα δεδομένων.', 'upstream');
    }
    return payload;
  });
  try { return await Promise.race([request, deadline]); }
  catch (cause) {
    if (cause instanceof DataSourceError) throw cause;
    throw new DataSourceError('Η πηγή δεν είναι διαθέσιμη. Ελέγξτε τη σύνδεση.', 'network', { cause });
  } finally { clearTimeout(timer); }
}

export function parseEarthquakes(payload, fetchedAt = Date.now()) {
  if (!isObject(payload) || payload.type !== 'FeatureCollection' || !Array.isArray(payload.features)) {
    throw new DataSourceError('Μη έγκυρη μορφή δεδομένων USGS.', 'schema');
  }
  const features = [];
  const seen = new Set();
  for (const item of payload.features) {
    if (!isObject(item) || item.type !== 'Feature' || !isObject(item.properties)) continue;
    const coordinates = pointCoordinates(item.geometry);
    const id = text(item.id, 100);
    const magnitude = item.properties.mag;
    const time = milliseconds(item.properties.time);
    if (!coordinates || !id || seen.has(id) || !finite(magnitude) || magnitude < 2.5 || time === null) continue;
    // Keep the advertised 24-hour window even if an intermediary cached the feed.
    if (time < fetchedAt - DAY_MS || time > fetchedAt + 300_000) continue;
    const place = text(item.properties.place) || 'Τοποθεσία μη διαθέσιμη';
    const depth = item.geometry.coordinates[2];
    const depthText = finite(depth) ? ` · Βάθος ${depth.toFixed(1)} km` : '';
    features.push(feature(coordinates, {
      id, title: `M ${magnitude.toFixed(1)} · ${place}`, kind: 'earthquake', time,
      detail: `Μέγεθος ${magnitude.toFixed(1)}${depthText}`,
      // 'automatic', or 'reviewed' by a human: earthquake.usgs.gov/data/comcat/data-eventterms.php
      basis: text(item.properties.status, 20),
      url: safeUrl(item.properties.url, `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(id)}`),
      magnitude,
    }));
    seen.add(id);
  }
  features.sort((a, b) => b.properties.time - a.properties.time);
  return feed(features, 'earthquakes', fetchedAt);
}

export function parseNaturalEvents(payload, fetchedAt = Date.now()) {
  if (!isObject(payload) || !Array.isArray(payload.events)) {
    throw new DataSourceError('Μη έγκυρη μορφή δεδομένων NASA EONET.', 'schema');
  }
  const features = [];
  const seen = new Set();
  for (const event of payload.events) {
    if (!isObject(event) || event.closed !== null || !Array.isArray(event.geometry)) continue;
    const id = text(event.id, 100);
    const title = text(event.title);
    if (!id || !title || seen.has(id)) continue;
    let latest = null;
    for (const geometry of event.geometry) {
      if (!isObject(geometry)) continue;
      const time = isoMilliseconds(geometry.date);
      if (time !== null && (!latest || time >= latest.time)) latest = { geometry, time };
    }
    // No invented centroid or older position when the newest geometry is a polygon.
    if (!latest) continue;
    const coordinates = pointCoordinates(latest.geometry);
    if (!coordinates) continue;
    const categories = Array.isArray(event.categories)
      ? event.categories.map((category) => text(category?.title, 80)).filter(Boolean).join(', ') : '';
    const description = text(event.description, 500);
    const sourceLink = Array.isArray(event.sources)
      ? event.sources.map((source) => safeUrl(source?.url)).find(Boolean) : '';
    features.push(feature(coordinates, {
      id, title, kind: 'natural', time: latest.time,
      detail: [categories, description].filter(Boolean).join(' · ') || 'Φυσικό φαινόμενο · NASA EONET',
      url: sourceLink || safeUrl(event.link, `https://eonet.gsfc.nasa.gov/api/v3/events/${encodeURIComponent(id)}`),
    }));
    seen.add(id);
  }
  features.sort((a, b) => b.properties.time - a.properties.time);
  return feed(features, 'natural', fetchedAt);
}

export function parseISS(payload, fetchedAt = Date.now()) {
  if (!isObject(payload) || payload.id !== 25544 || payload.units !== 'kilometers'
    || !isValidCoordinates(payload.longitude, payload.latitude)
    || secondsToMilliseconds(payload.timestamp) === null) {
    throw new DataSourceError('Μη έγκυρη θέση του ISS.', 'schema');
  }
  const detail = [];
  if (finite(payload.altitude) && payload.altitude >= 0) detail.push(`Ύψος ${payload.altitude.toFixed(1)} km`);
  if (finite(payload.velocity) && payload.velocity >= 0) detail.push(`Ταχύτητα ${Math.round(payload.velocity).toLocaleString('el-GR')} km/h`);
  return feed([feature([payload.longitude, payload.latitude], {
    id: 'iss-25544', title: 'Διεθνής Διαστημικός Σταθμός (ISS)', kind: 'iss',
    time: secondsToMilliseconds(payload.timestamp),
    detail: detail.join(' · ') || 'Τελευταία θέση από Where the ISS at?',
    url: 'https://wheretheiss.at/',
  })], 'iss', fetchedAt);
}

export async function loadEarthquakes(options) {
  return parseEarthquakes(await fetchJSON(ENDPOINTS.earthquakes, options));
}

export async function loadNaturalEvents(options) {
  return parseNaturalEvents(await fetchJSON(ENDPOINTS.natural, options));
}

export async function loadISS(options) {
  return parseISS(await fetchJSON(ENDPOINTS.iss, options));
}

// Small, manually maintained city-navigation index, with approximate city centres.
// These are static locations, never fallback weather or event observations.
const city = (id, name, country, countryCode, latitude, longitude, aliases) => Object.freeze({
  id, name, country, countryCode, admin1: '', latitude, longitude,
  label: `${name}, ${country}`, aliases: Object.freeze(aliases), ...SOURCES.cities,
});

export const CITIES = Object.freeze([
  city('thessaloniki', 'Θεσσαλονίκη', 'Ελλάδα', 'GR', 40.6401, 22.9444, ['Thessaloniki', 'Saloniki', 'Selanik', 'Thessalonica', 'Thesaloniki', 'Salonica', 'Σαλονίκη']),
  city('athens', 'Αθήνα', 'Ελλάδα', 'GR', 37.9838, 23.7275, ['Athens', 'Athina', 'Athena', 'Αθήναι']),
  city('piraeus', 'Πειραιάς', 'Ελλάδα', 'GR', 37.9420, 23.6469, ['Piraeus', 'Peiraias', 'Piraias', 'Pireas', 'Piraeas']),
  city('chania', 'Χανιά', 'Ελλάδα', 'GR', 35.5138, 24.0180, ['Chania', 'Hania', 'Khania', 'Xania']),
  city('heraklion', 'Ηράκλειο', 'Ελλάδα', 'GR', 35.3387, 25.1442, ['Heraklion', 'Iraklio', 'Iraklion', 'Heraklio', 'Irakleio', 'Ηράκλειον']),
  city('rethymno', 'Ρέθυμνο', 'Ελλάδα', 'GR', 35.3667, 24.4747, ['Rethymno', 'Rethimno', 'Rethymnon', 'Ρέθυμνον']),
  city('agios-nikolaos', 'Άγιος Νικόλαος', 'Ελλάδα', 'GR', 35.1910, 25.7167, ['Agios Nikolaos', 'Aghios Nikolaos', 'Ayios Nikolaos', 'Ag Nikolaos', 'Αγ Νικόλαος']),
  city('corfu', 'Κέρκυρα', 'Ελλάδα', 'GR', 39.6243, 19.9217, ['Corfu', 'Kerkyra']),
  city('tirana', 'Τίρανα', 'Αλβανία', 'AL', 41.3275, 19.8187, ['Tirana', 'Tiranë', 'Tirane']),
  city('sarande', 'Άγιοι Σαράντα', 'Αλβανία', 'AL', 39.8756, 20.0053, ['Sarandë', 'Sarande', 'Saranda']),
  city('vlore', 'Αυλώνα', 'Αλβανία', 'AL', 40.4661, 19.4914, ['Vlorë', 'Vlore', 'Vlora']),
  city('london', 'Λονδίνο', 'Ηνωμένο Βασίλειο', 'GB', 51.5074, -0.1278, ['London']),
  city('paris', 'Παρίσι', 'Γαλλία', 'FR', 48.8566, 2.3522, ['Paris']),
  city('berlin', 'Βερολίνο', 'Γερμανία', 'DE', 52.52, 13.405, ['Berlin']),
  city('rome', 'Ρώμη', 'Ιταλία', 'IT', 41.9028, 12.4964, ['Rome', 'Roma']),
  city('new-york', 'Νέα Υόρκη', 'ΗΠΑ', 'US', 40.7128, -74.006, ['New York', 'NYC']),
  city('washington', 'Ουάσινγκτον', 'ΗΠΑ', 'US', 38.9072, -77.0369, ['Washington', 'Washington DC']),
  city('tokyo', 'Τόκιο', 'Ιαπωνία', 'JP', 35.6762, 139.6503, ['Tokyo']),
  city('sydney', 'Σίδνεϊ', 'Αυστραλία', 'AU', -33.8688, 151.2093, ['Sydney']),
  city('cape-town', 'Κέιπ Τάουν', 'Νότια Αφρική', 'ZA', -33.9249, 18.4241, ['Cape Town', 'Kaapstad']),
]);

export function parsePlaces(payload) {
  if (!isObject(payload) || payload.error || (payload.results !== undefined && !Array.isArray(payload.results))) {
    throw new DataSourceError('Μη έγκυρη απάντηση αναζήτησης.', 'schema');
  }
  const results = [];
  const seen = new Set();
  for (const place of payload.results || []) {
    if (!isObject(place) || !isValidCoordinates(place.longitude, place.latitude)) continue;
    const name = text(place.name, 150);
    if (!name || !Number.isSafeInteger(place.id) || place.id < 1 || seen.has(place.id)) continue;
    const country = text(place.country, 100);
    const admin1 = text(place.admin1, 100);
    const countryCode = typeof place.country_code === 'string' && /^[A-Z]{2}$/.test(place.country_code)
      ? place.country_code : '';
    results.push({
      id: `geonames-${place.id}`, name, country, countryCode, admin1,
      latitude: place.latitude, longitude: place.longitude,
      label: [...new Set([name, admin1, country].filter(Boolean))].join(', '),
      ...SOURCES.geocoding,
    });
    seen.add(place.id);
  }
  return results;
}

const normalise = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('el-GR').replace(/ς/g, 'σ').replace(/[\s.,'’_-]+/g, '');

// Area results use the same coordinates and labels as city results. Only these
// two carry a destination so the map can fit the area rather than drop a pin.
const areas = [
  { ...city('greece', 'Ελλάδα', 'Ελλάδα', 'GR', 38.25, 24.5,
    ['Greece', 'Ellada', 'Hellas', 'Ελλάς', 'Ελλάδος']), destination: 'greece' },
  { ...city('crete', 'Κρήτη', 'Ελλάδα', 'GR', 35.26, 24.99,
    ['Crete', 'Kriti', 'Krete', 'Κρήτης']), destination: 'crete' },
];
const onCrete = new Set(['chania', 'heraklion', 'rethymno', 'agios-nikolaos']);
const localIndex = [...areas, ...CITIES].map(place => ({
  place, keys: [place.name, ...place.aliases].map(normalise),
}));
function localPlace(place, lang) {
  if (place.countryCode !== 'GR') return place;
  const en = lang === 'en';
  const name = en ? place.aliases[0] : place.name;
  const country = en ? 'Greece' : place.country;
  const admin1 = onCrete.has(place.id) ? (en ? 'Crete' : 'Κρήτη') : '';
  const label = [...new Set([name, admin1, country].filter(Boolean))].join(', ');
  const source = en ? 'Lio Atlas · offline place index' : SOURCES.cities.source;
  return { ...place, name, country, admin1, label, source };
}

/** Results include an explicit fallback flag when the static city index is used. */
export async function searchPlaces(query, language = 'el', options) {
  if (typeof query !== 'string') throw new TypeError('Search query must be text.');
  const name = query.trim().slice(0, 120);
  if (name.length < 2) return { results: [], ...SOURCES.geocoding, fetchedAt: Date.now(), fallback: false };
  const queryKey = normalise(name);
  const lang = typeof language === 'string' && /^[a-z]{2}$/.test(language) ? language : 'en';
  const matches = [];
  if (queryKey.length >= 2) for (const { place, keys } of localIndex) {
    let key = queryKey;
    if (place.countryCode === 'GR' && place.id !== 'greece') key = key.replace(/(greece|ελλαδα)$/, '');
    if (onCrete.has(place.id)) key = key.replace(/(crete|κρητησ?)$/, '');
    if (key.length < 2) continue;
    const rank = keys.includes(key) ? 0 : keys.some(k => k.startsWith(key)) ? 1 : 2;
    if (rank < 2 || keys.some(k => k.includes(key))) matches.push({ place, rank });
  }
  matches.sort((a,b) => a.rank - b.rank);
  const localMatches = matches.slice(0, 8).map(({place}) => localPlace(place, lang));
  // Exact and prefix matches for Greek locations never wait for a fetch timeout.
  if (matches.some(({place, rank}) => rank < 2 && place.countryCode === 'GR')) {
    return { results: localMatches, source: localMatches[0].source, sourceUrl: '', fetchedAt: Date.now(), fallback: true,
      fallbackReason: lang === 'en' ? 'The local index also works offline.'
        : 'Ο τοπικός κατάλογος λειτουργεί και όταν η σύνδεση δεν είναι διαθέσιμη.' };
  }
  const url = new URL(ENDPOINTS.geocoding);
  url.search = new URLSearchParams({ name, count: '8', language: lang, format: 'json' }).toString();
  try {
    const results = parsePlaces(await fetchJSON(url.href, options));
    if (results.length || !localMatches.length) {
      return { results, ...SOURCES.geocoding, fetchedAt: Date.now(), fallback: false };
    }
    return { results: localMatches, ...SOURCES.cities, fetchedAt: Date.now(), fallback: true,
      fallbackReason: 'Δεν βρέθηκαν αποτελέσματα στην online πηγή. Εμφανίζονται γνωστές πόλεις.' };
  } catch (error) {
    if (!localMatches.length) throw error;
    return { results: localMatches, ...SOURCES.cities, fetchedAt: Date.now(), fallback: true,
      fallbackReason: 'Η online αναζήτηση δεν είναι διαθέσιμη. Εμφανίζονται γνωστές πόλεις.' };
  }
}

/** Current model conditions, not a local weather-station observation. */
export function parseWeather(payload) {
  if (!isObject(payload) || !isObject(payload.current) || !isObject(payload.current_units)
    || !isValidCoordinates(payload.longitude, payload.latitude)) {
    throw new DataSourceError('Μη έγκυρη απάντηση καιρού.', 'schema');
  }
  const current = payload.current;
  const units = payload.current_units;
  if (units.temperature_2m !== '°C' || units.apparent_temperature !== '°C'
    || units.wind_speed_10m !== 'km/h' || units.time !== 'unixtime') {
    throw new DataSourceError('Μη αναμενόμενες μονάδες δεδομένων καιρού.', 'schema');
  }
  const time = secondsToMilliseconds(current.time);
  if (!finite(current.temperature_2m) || !finite(current.apparent_temperature)
    || !finite(current.wind_speed_10m) || current.wind_speed_10m < 0
    || !Number.isInteger(current.weather_code) || current.weather_code < 0 || current.weather_code > 99
    || time === null) {
    throw new DataSourceError('Ελλιπείς τιμές δεδομένων καιρού.', 'schema');
  }
  return {
    temperature: current.temperature_2m, apparentTemperature: current.apparent_temperature,
    windSpeed: current.wind_speed_10m, weatherCode: current.weather_code, time,
    // This is the provider's grid-cell centre, which can differ from the query.
    latitude: payload.latitude, longitude: payload.longitude, ...SOURCES.weather,
  };
}

export async function getWeather(latitude, longitude, options) {
  if (!isValidCoordinates(longitude, latitude)) throw new TypeError('Invalid weather coordinates.');
  const url = new URL(ENDPOINTS.weather);
  url.search = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: 'temperature_2m,apparent_temperature,wind_speed_10m,weather_code',
    temperature_unit: 'celsius', wind_speed_unit: 'kmh', timeformat: 'unixtime', timezone: 'GMT',
  }).toString();
  return parseWeather(await fetchJSON(url.href, options));
}

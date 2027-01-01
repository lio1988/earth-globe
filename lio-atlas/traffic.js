// Live congestion on the main roads of Thessaloniki.
// Measurements: Hellenic Institute of Transport (CERTH/HIT), ODbL 1.0, through
// gateway/live.js. Geometry: OpenStreetMap contributors, ODbL 1.0, built by
// scripts/build-roads.mjs. A road without a recent measurement is not drawn.
import { DataSourceError, fetchJSON } from './data.js';

const SOURCE = { source: 'ΕΚΕΤΑ / ΙΜΕΤ', sourceUrl: 'https://data.nap.gov.gr/dataset/traffic-congestion' };
export const TRAFFIC_COLORS = ['#7d8a92', '#3ecf8e', '#f6a821', '#f0483e'];
const LEVELS = {
  el: ['', 'Ομαλή κίνηση', 'Μέτρια συμφόρηση', 'Υψηλή συμφόρηση'],
  en: ['', 'Light traffic', 'Moderate congestion', 'Heavy congestion'],
};
const NOTE = {
  el: 'Εκτίμηση από οχήματα εν κινήσει, ανά τέταρτο της ώρας',
  en: 'Estimated from vehicles in motion, every quarter of an hour',
};

/** Encoded polyline (precision 5), the compact format used in assets/roads. */
export function encodeLine(points) {
  let text = '', lat = 0, lng = 0;
  const put = delta => {
    let value = delta < 0 ? ~(delta << 1) : delta << 1;
    while (value >= 32) { text += String.fromCharCode((32 | (value & 31)) + 63); value >>= 5; }
    text += String.fromCharCode(value + 63);
  };
  for (const [x, y] of points) {
    const nextLat = Math.round(y * 1e5), nextLng = Math.round(x * 1e5);
    put(nextLat - lat); put(nextLng - lng);
    lat = nextLat; lng = nextLng;
  }
  return text;
}

export function decodeLine(text) {
  const points = [];
  let at = 0, lat = 0, lng = 0;
  const take = () => {
    let value = 0, shift = 0, byte;
    do { byte = text.charCodeAt(at++) - 63; value |= (byte & 31) << shift; shift += 5; } while (byte >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (at < text.length) { lat += take(); lng += take(); points.push([lng / 1e5, lat / 1e5]); }
  return points;
}

export function joinTraffic(roads, payload, lang = 'el') {
  if (!roads?.ways || !Array.isArray(roads.names) || !Array.isArray(payload?.roads)) {
    throw new DataSourceError('Μη έγκυρη μορφή δεδομένων κίνησης.', 'schema');
  }
  const words = LEVELS[lang] ?? LEVELS.el, latest = new Map();
  for (const [way, direction, level, time] of payload.roads) {
    const road = roads.ways[way];
    if (!road || !words[level] || !Number.isFinite(time)) continue;
    // A one-way road is one line, whichever direction the provider reports.
    const key = road[2] ? String(way) : `${way}-${direction}`;
    if (!(latest.get(key)?.time >= time)) latest.set(key, { road, direction, level, time });
  }
  const features = [];
  for (const [key, { road: [name, rank, oneway, line], direction, level, time }] of latest) {
    const coordinates = decodeLine(line), id = `traffic-${key}`;
    // Draw with the flow, so that a positive offset is the right-hand side.
    if (!oneway && direction === 2) coordinates.reverse();
    const road = roads.names[name] || (lang === 'en' ? 'Unnamed road' : 'Δρόμος χωρίς όνομα');
    features.push({
      type: 'Feature', id, geometry: { type: 'LineString', coordinates },
      properties: { id, kind: 'traffic', road: roads.names[name] || '', title: `${road} · ${words[level]}`, level, rank,
        oneway, time, detail: NOTE[lang] ?? NOTE.el, url: SOURCE.sourceUrl },
    });
  }
  return features;
}

/** One entry per congested street, worst first, for the list next to the map. */
export function congestedRoads(features) {
  const streets = new Map();
  for (const feature of features) {
    const { road, level } = feature.properties;
    if (road && level >= 2 && !(streets.get(road)?.properties.level >= level)) streets.set(road, feature);
  }
  return [...streets.values()].sort((a, b) => b.properties.level - a.properties.level
    || a.properties.road.localeCompare(b.properties.road, 'el'));
}

let roads = null;
export async function loadTraffic({ lang = 'el', base = import.meta.url, ...options } = {}) {
  roads ??= fetchJSON(new URL('./assets/roads/thessaloniki.json', base).href, options)
    .catch(error => { roads = null; throw error; });
  const [table, payload] = await Promise.all([
    roads, fetchJSON(new URL('./api/live/traffic/thessaloniki', base).href, options),
  ]);
  return { features: joinTraffic(table, payload, lang), fetchedAt: payload.fetchedAt, newest: payload.newest, ...SOURCE };
}

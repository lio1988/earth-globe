// Aircraft within 100 nautical miles of Thessaloniki airport.
// adsb.lol community receivers, ODbL 1.0, through gateway/live.js. Positions are
// drawn where they were last reported; nothing is extrapolated between updates.
import { DataSourceError, fetchJSON, isValidCoordinates } from './data.js';

const SOURCE = { source: 'adsb.lol', sourceUrl: 'https://www.adsb.lol/docs/open-data/api/' };
const WORDS = {
  el: { ground: 'Στο έδαφος', climb: 'Ανεβαίνει', descend: 'Κατεβαίνει', unknown: 'Αεροσκάφος' },
  en: { ground: 'On the ground', climb: 'Climbing', descend: 'Descending', unknown: 'Aircraft' },
};

export function parseAircraft(payload, lang = 'el') {
  if (!Array.isArray(payload?.aircraft)) throw new DataSourceError('Μη έγκυρη μορφή δεδομένων πτήσεων.', 'schema');
  const words = WORDS[lang] ?? WORDS.el, number = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'el-GR');
  const features = [];
  for (const plane of payload.aircraft) {
    if (!isValidCoordinates(plane?.lon, plane?.lat) || typeof plane.id !== 'string' || !Number.isFinite(plane.time)) continue;
    const snapshot = plane.id.startsWith('snap-');
    const detail = [plane.type, !snapshot && plane.registration !== plane.flight && plane.registration].filter(Boolean);
    if (plane.ground) detail.push(words.ground);
    else if (Number.isFinite(plane.altitude)) {
      detail.push(`${number.format(Math.round(plane.altitude * 0.3048 / 10) * 10)} m (${number.format(plane.altitude)} ft)`);
      if (plane.climb > 300) detail.push(words.climb);
      if (plane.climb < -300) detail.push(words.descend);
    }
    if (Number.isFinite(plane.speed)) detail.push(`${number.format(Math.round(plane.speed * 1.852))} km/h`);
    const id = `aircraft-${plane.id}`;
    features.push({
      type: 'Feature', id, geometry: { type: 'Point', coordinates: [plane.lon, plane.lat] },
      properties: { id, kind: 'aircraft', title: snapshot ? words.unknown : plane.flight || plane.registration || `${words.unknown} ${plane.id}`,
        detail: detail.join(' · '), time: plane.time, basis: plane.position ?? 'unknown', track: plane.track ?? 0, ground: Boolean(plane.ground),
        url: snapshot ? SOURCE.sourceUrl : `https://adsb.lol/?icao=${encodeURIComponent(plane.id)}` },
    });
  }
  return features;
}

export async function loadAircraft({ lang = 'el', base = import.meta.url, ...options } = {}) {
  const payload = await fetchJSON(new URL('./api/live/aircraft/thessaloniki', base).href, options);
  return { features: parseAircraft(payload, lang), fetchedAt: payload.fetchedAt, ...SOURCE };
}

// Points of interest: what a place is, and from which zoom there is room for it.
// The catalogue (assets/places/<city>.json) is OpenStreetMap data, prepared by
// scripts/build-places.mjs. It is not a live source: it carries the date of its data.
import { DataSourceError, fetchJSON, isValidCoordinates } from './data.js';

/** icon: one of the drawings in city-layers.js. */
export const KINDS = Object.freeze({
  monument: { icon: 'monument', el: 'Μνημείο', en: 'Monument' },
  landmark: { icon: 'monument', el: 'Αξιοθέατο', en: 'Landmark' },
  building: { icon: 'monument', el: 'Ιστορικό κτίριο', en: 'Historic building' },
  site: { icon: 'monument', el: 'Αρχαιολογικός χώρος', en: 'Archaeological site' },
  church: { icon: 'monument', el: 'Ιστορικός ναός', en: 'Historic church' },
  mosque: { icon: 'monument', el: 'Ιστορικό τέμενος', en: 'Historic mosque' },
  synagogue: { icon: 'monument', el: 'Συναγωγή', en: 'Synagogue' },
  museum: { icon: 'museum', el: 'Μουσείο', en: 'Museum' },
  gallery: { icon: 'museum', el: 'Χώρος τέχνης', en: 'Art gallery' },
  theatre: { icon: 'stage', el: 'Θέατρο', en: 'Theatre' },
  cinema: { icon: 'stage', el: 'Κινηματογράφος', en: 'Cinema' },
  arts: { icon: 'stage', el: 'Χώρος πολιτισμού', en: 'Arts centre' },
  metro: { icon: 'metro', el: 'Σταθμός μετρό', en: 'Metro station' },
  train: { icon: 'station', el: 'Σιδηροδρομικός σταθμός', en: 'Railway station' },
  coach: { icon: 'station', el: 'Σταθμός υπεραστικών λεωφορείων', en: 'Intercity bus station' },
  airport: { icon: 'airport', el: 'Αεροδρόμιο', en: 'Airport' },
  hospital: { icon: 'hospital', el: 'Νοσοκομείο', en: 'Hospital' },
  university: { icon: 'learning', el: 'Πανεπιστήμιο', en: 'University' },
  library: { icon: 'learning', el: 'Βιβλιοθήκη', en: 'Library' },
  market: { icon: 'market', el: 'Αγορά', en: 'Market' },
  fair: { icon: 'market', el: 'Εκθεσιακός χώρος', en: 'Exhibition venue' },
  square: { icon: 'green', el: 'Πλατεία', en: 'Square' },
  park: { icon: 'green', el: 'Πάρκο', en: 'Park' },
  stadium: { icon: 'sport', el: 'Στάδιο', en: 'Stadium' },
  sports: { icon: 'sport', el: 'Αθλητικό κέντρο', en: 'Sports centre' },
});
const OSM = { n: 'node', w: 'way', r: 'relation' };
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 120;

/** Why an entry is not accepted, or an empty string. Shared by the app and the build script. */
export function placeProblem(place) {
  if (!/^[nwr]\d{1,15}$/.test(typeof place?.id === 'string' ? place.id : '')) return 'id';
  if (!Object.hasOwn(KINDS, place.kind)) return 'kind';
  if (!text(place.name?.el) || !text(place.name?.en)) return 'name in both languages';
  if (!isValidCoordinates(place.lon, place.lat)) return 'coordinates';
  if (!Number.isInteger(place.fame) || place.fame < 0) return 'fame';
  if (Object.entries(place.wiki ?? {}).some(([lang, title]) => !['el', 'en'].includes(lang) || !text(title))) return 'article';
  return '';
}

/**
 * The whole zoom level from which each place is shown, in the order of the list: a
 * place waits until every more important one is at least `gap` pixels away.
 */
export function revealZooms(places, { first = 13, last = 17, gap = 54 } = {}) {
  const spots = places.map(({ lon, lat }) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2]);
  const zooms = places.map(() => last);
  const shown = [];
  for (let zoom = first; zoom < last; zoom++) {
    const world = 512 * 2 ** zoom;
    spots.forEach((spot, index) => {
      if (zooms[index] < zoom || shown.includes(index)) return;
      if (shown.some(other => Math.hypot(spots[other][0] - spot[0], spots[other][1] - spot[1]) * world < gap)) return;
      zooms[index] = zoom; shown.push(index);
    });
  }
  return zooms;
}

export function placeFeatures(places, lang = 'el') {
  const ordered = [...places].sort((a, b) => b.fame - a.fame), from = revealZooms(ordered);
  return ordered.map((place, index) => {
    const id = `place-${place.id}`, { icon, ...kind } = KINDS[place.kind];
    const article = place.wiki?.[lang] ? lang : Object.keys(place.wiki ?? {})[0];
    return { type: 'Feature', id, geometry: { type: 'Point', coordinates: [place.lon, place.lat] },
      properties: { id, kind: 'place', icon, title: place.name[lang] ?? place.name.el, detail: kind[lang] ?? kind.el, fame: place.fame, from: from[index],
        url: `https://www.openstreetmap.org/${OSM[place.id[0]]}/${place.id.slice(1)}`,
        article: article ? `https://${article}.wikipedia.org/wiki/${encodeURIComponent(place.wiki[article].replaceAll(' ', '_'))}` : null } };
  });
}

export async function loadPlaces({ lang = 'el', base = import.meta.url, ...options } = {}) {
  const payload = await fetchJSON(new URL('./assets/places/thessaloniki.json', base).href, options);
  if (!Array.isArray(payload?.places)) throw new DataSourceError('Μη έγκυρος κατάλογος σημείων.', 'schema');
  return { features: placeFeatures(payload.places.filter(place => !placeProblem(place)), lang), fetchedAt: Date.now(), checkedAt: payload.dataDate };
}

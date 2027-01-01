// Rebuild assets/places/thessaloniki.json. Run by hand, not during the site build:
//   node scripts/build-places.mjs
//
// Points of interest come from OpenStreetMap (ODbL), through Overpass. Only places
// that also have a Wikidata entry are kept, so that the map shows landmarks and not
// every chapel, bust and bus stop. How many Wikipedia editions write about a place
// (Wikidata, CC0) decides which one is shown first when there is no room for all.
// Wikidata also gives the English name where OpenStreetMap has none.
import { mkdir, writeFile } from 'node:fs/promises';
import { KINDS, placeProblem } from '../places.js';

const file = new URL('../assets/places/thessaloniki.json', import.meta.url);
const AREA = '40.50,22.84,40.72,23.08'; // south, west, north, east
const headers = { 'User-Agent': 'public-map-gateway/1.0' };
// The middle of this relation is in the city centre, not on the walls.
const WITHOUT_A_POINT = new Set(['r2903111']);
// OpenStreetMap links these to the football club and to the saint, not to the place.
const OTHER_SUBJECT = new Set(['w14805722', 'w641854087']);

const QUERY = `[out:json][timeout:60][bbox:${AREA}];
(
  nwr[tourism~"^(museum|gallery|attraction)$"][name][wikidata];
  nwr[historic][name][wikidata];
  nwr[amenity~"^(place_of_worship|theatre|cinema|arts_centre|library|university|marketplace|hospital|bus_station|exhibition_centre|conference_centre|events_venue)$"][name][wikidata];
  nwr[leisure~"^(stadium|park|garden|sports_centre)$"][name][wikidata];
  nwr[place=square][name][wikidata];
  nwr[shop=mall][name][wikidata];
  nwr[railway=station][name];
  nwr[aeroway=aerodrome][iata];
);
out center tags;`;

/** What the tags describe, or an empty string for what does not belong on this map. */
function kindOf(t) {
  if (t.railway) return t.station === 'subway' || t.subway === 'yes' ? 'metro' : 'train';
  if (t.aeroway) return t.iata ? 'airport' : '';
  if (t.leisure === 'water_park') return '';
  // A monument stays a monument when it also holds exhibitions.
  if (t.historic === 'mosque' || t.building === 'mosque' || (t.religion === 'muslim' && t.historic !== 'tomb')) return 'mosque';
  const byAmenity = { bus_station: 'coach', hospital: 'hospital', theatre: 'theatre', cinema: 'cinema', library: 'library',
    university: 'university', exhibition_centre: 'fair', conference_centre: 'fair', events_venue: 'fair' }[t.amenity];
  if (byAmenity) return byAmenity;
  if ((t.tourism === 'museum' || t.tourism === 'gallery') && !t.historic) return t.tourism;
  if (t.amenity === 'marketplace' || t.shop === 'mall') return 'market';
  if (t.place === 'square') return 'square';
  if (t.leisure) return { stadium: 'stadium', park: 'park', garden: 'park', sports_centre: 'sports' }[t.leisure] ?? '';
  // Statues and busts: hundreds of them, only those with an article of their own.
  if (t.historic === 'memorial' || t.tourism === 'artwork') return t.building || t.wikipedia ? 'monument' : '';
  if (t.amenity === 'place_of_worship' || t.amenity === 'monastery' || ['church', 'monastery'].includes(t.historic)) {
    return !t.heritage && !t.historic && !t.wikipedia ? '' : t.religion === 'jewish' ? 'synagogue' : 'church';
  }
  if (t.amenity === 'arts_centre') return 'arts';
  if (['archaeological_site', 'ruins'].includes(t.historic) && !t.building) return 'site';
  if (['building', 'heritage_building', 'manor', 'factory'].includes(t.historic)) return 'building';
  return t.historic ? 'monument' : t.tourism === 'attraction' ? 'landmark' : '';
}

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} returned ${response.status}`);
  return response.json();
}

const { elements, osm3s } = await request('https://overpass-api.de/api/interpreter', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(QUERY)}`,
});
const candidates = elements.map(element => ({ element, id: element.type[0] + element.id, tags: element.tags, kind: kindOf(element.tags) }))
  .filter(({ id, kind }) => kind && !WITHOUT_A_POINT.has(id));

const known = new Map(), ids = [...new Set(candidates.map(({ tags }) => tags.wikidata).filter(id => /^Q\d+$/.test(id ?? '')))];
for (let at = 0; at < ids.length; at += 50) {
  const query = new URLSearchParams({ action: 'wbgetentities', format: 'json', props: 'sitelinks|labels', languages: 'en', ids: ids.slice(at, at + 50).join('|') });
  const { entities } = await request(`https://www.wikidata.org/w/api.php?${query}`);
  for (const [id, entity] of Object.entries(entities)) known.set(id, { links: entity.sitelinks ?? {}, name: entity.labels?.en?.value });
}

const found = new Map();
for (const { element, id, tags, kind } of candidates) {
  const { links = {}, name: english } = OTHER_SUBJECT.has(id) ? {} : known.get(tags.wikidata) ?? {}, { lat, lon } = element.center ?? element;
  // commonswiki is a picture category, not an article.
  const fame = Object.keys(links).filter(site => /^(?!commons|species)[a-z_]+wiki$/.test(site)).length;
  const station = ['metro', 'train', 'airport'].includes(kind);
  if (!fame && !tags.heritage && !station && !['hospital', 'museum', 'stadium'].includes(kind)) continue;
  if (kind === 'university' && fame < 3) continue; // A single department.
  const name = { el: tags['name:el'] || tags.name, en: tags['name:en'] || english || tags['name:el'] || tags.name };
  const wiki = Object.fromEntries(['el', 'en'].filter(lang => links[`${lang}wiki`]).map(lang => [lang, links[`${lang}wiki`].title]));
  const place = { id, kind, name, lon: +lon.toFixed(5), lat: +lat.toFixed(5), fame, ...(Object.keys(wiki).length && { wiki }) };
  const problem = placeProblem(place);
  if (problem) { console.log(`left out ${id} (${tags.name}): ${problem}`); continue; }
  // Two drawings of one monument: keep the one with more about it.
  const key = station ? id : tags.wikidata, weight = Object.keys(tags).length;
  if (weight > (found.get(key)?.weight ?? 0)) found.set(key, { place, weight });
}
const places = [...found.values()].map(({ place }) => place).sort((a, b) => b.fame - a.fame || a.id.localeCompare(b.id));

await mkdir(new URL('.', file), { recursive: true });
await writeFile(file, `{"licence":"ODbL-1.0","attribution":"© OpenStreetMap contributors","dataDate":"${osm3s.timestamp_osm_base.slice(0, 10)}","places":[\n${places.map(place => JSON.stringify(place)).join(',\n')}\n]}\n`);
const count = {};
for (const { kind } of places) count[kind] = (count[kind] ?? 0) + 1;
console.log(`${places.length} places, OpenStreetMap data of ${osm3s.timestamp_osm_base}.`);
console.log(Object.entries(count).map(([kind, n]) => `${KINDS[kind].en}: ${n}`).join(' · '));

// Street-level map: roads, names and 3D buildings from OpenFreeMap vector tiles
// (OpenMapTiles schema, OpenStreetMap data, no key). https://openfreemap.org
//
// "Map" basemap: a complete vector city. "Satellite" basemap: only faint roads,
// names and buildings, because 10 m imagery shows none of them up close. Over the
// aerial photograph (orthophoto.js) only the names, since it shows the real roofs.
// Until the first tile arrives, and whenever the service is down, the previous
// basemap stays visible underneath.
import { solarAltitude } from './solar.js';

export const CITY = Object.freeze({ id: 'atlas-city', url: 'https://tiles.openfreemap.org/planet', start: 12 });
export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

const PALETTES = {
  dark: { ground: '#0c1a28', green: '#10302f', square: '#173047', water: '#07263f', road: '#26425a', major: '#3d607c', rail: '#31485c',
    low: '#1a3248', high: '#41698c', text: '#dcebf4', halo: '#0a1826' },
  light: { ground: '#f2f0ea', green: '#d9e8cc', square: '#e9e4d8', water: '#aed6e6', road: '#ffffff', major: '#ffe2a6', rail: '#b5b5b0',
    low: '#e3dccf', high: '#c9bfae', text: '#33443f', halo: '#fffef9' },
  photo: { low: '#c3ccd0', high: '#f2f4f4', road: '#ffffff', major: '#ffffff', text: '#ffffff', halo: '#0d2233' },
};
const byClass = (major, primary, secondary, tertiary, minor, other) => ['match', ['get', 'class'],
  ['motorway', 'trunk'], major, 'primary', primary, 'secondary', secondary, 'tertiary', tertiary, 'minor', minor, other];
const roadWidth = ['interpolate', ['exponential', 1.55], ['zoom'],
  12, byClass(2.4, 2, 1.5, 1, .5, .2), 18, byClass(30, 26, 22, 18, 13, 6)];
const LINES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'path', 'busway'];

/** Night colours come from the theme, the chosen lighting, or the real sun over the view. */
export function cityPalette({ basemap, dark, lighting, center, now = new Date() }) {
  const night = lighting === 'night' || (lighting === 'live' && solarAltitude(center.lng, center.lat, now) < -3);
  if (basemap === 'satellite') return night ? 'dark' : 'photo';
  return dark || night ? 'dark' : 'light';
}

export function cityLayers() {
  const layer = (id, type, sourceLayer, rest) => ({ id: `${CITY.id}-${id}`, type, source: CITY.id, 'source-layer': sourceLayer, minzoom: CITY.start, ...rest });
  const area = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
  const line = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
  return {
    ground: [
      { id: `${CITY.id}-ground`, type: 'background', minzoom: CITY.start, paint: {} },
      layer('landcover', 'fill', 'landcover', { filter: ['match', ['get', 'class'], ['grass', 'wood', 'wetland', 'farmland'], true, false], paint: { 'fill-opacity': .7 } }),
      layer('park', 'fill', 'park', { paint: { 'fill-opacity': .8 } }),
      layer('water', 'fill', 'water', { paint: {} }),
      layer('square', 'fill', 'transportation', { filter: area, paint: {} }),
      layer('runway', 'line', 'aeroway', { filter: line, paint: { 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, ['match', ['get', 'class'], 'runway', 6, 1.5], 17, ['match', ['get', 'class'], 'runway', 60, 18]] } }),
      layer('rail', 'line', 'transportation', { filter: ['all', ['==', ['get', 'class'], 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'line-width': 1.2, 'line-dasharray': [3, 2] } }),
      layer('roads', 'line', 'transportation', { filter: ['all', line, ['match', ['get', 'class'], LINES, true, false]],
        layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': byClass(6, 5, 4, 3, 2, 1) }, paint: { 'line-width': roadWidth } }),
    ],
    above: [
      layer('buildings', 'fill-extrusion', 'building', { minzoom: 13, filter: ['!', ['has', 'hide_3d']], paint: {
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 13.5, ['coalesce', ['get', 'render_height'], 6]],
        'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 13, 0, 13.5, ['coalesce', ['get', 'render_min_height'], 0]],
        'fill-extrusion-opacity': .88 } }),
      // Streets and pedestrian streets; no ferry lines and no numbered forest trails.
      layer('streets', 'symbol', 'transportation_name', { minzoom: 13.5,
        filter: ['any', ['match', ['get', 'class'], ['ferry', 'path', 'track'], false, true], ['==', ['get', 'subclass'], 'pedestrian']],
        // Upright letters stay readable when the city is tilted.
        layout: { 'symbol-placement': 'line', 'text-pitch-alignment': 'viewport', 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10.5, 17, 13.5], 'text-max-angle': 32 },
        paint: { 'text-halo-width': 1.5 } }),
      layer('places', 'symbol', 'place', { maxzoom: 16.5, filter: ['match', ['get', 'class'], ['city', 'state', 'country', 'continent'], false, true],
        layout: { 'text-font': ['Noto Sans Bold'], 'text-size': 12.5, 'text-max-width': 8, 'text-padding': 8 }, paint: { 'text-halo-width': 1.6, 'text-opacity': .92 } }),
    ],
  };
}

export function createCityMap(map, { under, above }) {
  let added = false, ready = false, applied = '';
  const layers = cityLayers(), names = ['streets', 'places'];
  const id = name => `${CITY.id}-${name}`;
  const paint = (name, values) => { for (const [key, value] of Object.entries(values)) map.setPaintProperty(id(name), key, value); };

  function add() {
    added = true;
    map.addSource(CITY.id, { type: 'vector', url: CITY.url });
    for (const layer of layers.ground) map.addLayer({ ...layer, layout: { ...layer.layout, visibility: 'none' } }, under);
    for (const layer of layers.above) map.addLayer({ ...layer, layout: { ...layer.layout, visibility: 'none' } }, above);
  }

  function apply(options) {
    const palette = cityPalette({ ...options, center: map.getCenter() }), colors = PALETTES[palette];
    const satellite = options.basemap === 'satellite', photo = satellite && Boolean(options.photo);
    const key = [ready, palette, satellite, photo, options.language, options.labels, options.buildings].join();
    if (key === applied) return;
    applied = key;
    for (const layer of [...layers.ground, ...layers.above]) {
      const name = layer.id.slice(CITY.id.length + 1);
      // Tiles load for visible layers only: roads are the first to appear.
      const shown = name === 'roads' || (ready && (name === 'buildings' ? options.buildings && !photo : names.includes(name) ? options.labels : !satellite));
      map.setLayoutProperty(layer.id, 'visibility', shown ? 'visible' : 'none');
    }
    // The raster streets are not needed under a vector map that has loaded.
    map.setLayerZoomRange('atlas-streets', 4, ready && !satellite ? CITY.start + .5 : 24);
    paint('roads', { 'line-color': byClass(...Array(3).fill(colors.major), colors.road, colors.road, colors.road), 'line-opacity': photo ? 0 : satellite ? .3 : 1 });
    paint('buildings', { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 3, colors.low, 36, colors.high] });
    for (const name of names) {
      paint(name, { 'text-color': colors.text, 'text-halo-color': colors.halo });
      const local = ['get', 'name'];
      map.setLayoutProperty(id(name), 'text-field', options.language === 'el' ? ['coalesce', ['get', 'name:el'], local] : ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], local]);
    }
    if (satellite) return;
    paint('ground', { 'background-color': colors.ground });
    paint('landcover', { 'fill-color': colors.green });
    paint('park', { 'fill-color': colors.green });
    paint('water', { 'fill-color': colors.water });
    paint('square', { 'fill-color': colors.square });
    paint('runway', { 'line-color': colors.major });
    paint('rail', { 'line-color': colors.rail });
  }

  let current = null, retries = 0;
  map.on('sourcedata', event => {
    if (ready || event.sourceId !== CITY.id || event.tile?.state !== 'loaded') return;
    ready = true;
    if (current) apply(current);
  });
  // MapLibre asks for the tile index once: a lost connection would cost the whole city.
  map.on('error', event => {
    if (ready || event.sourceId !== CITY.id || retries >= 4) return;
    setTimeout(() => { if (!ready) map.getSource(CITY.id)?.setUrl(CITY.url); }, 1000 * 2 ** retries++);
  });
  return {
    /** Ask for the tile index early, while the map is still flying to a city. */
    prepare() { if (!added) add(); },
    /** options: { basemap, photo, dark, lighting, language, labels, buildings } */
    sync(options) {
      current = options;
      if (!added) { if (map.getZoom() < CITY.start - .5) return; add(); }
      apply(options);
    },
  };
}

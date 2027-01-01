import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY, cityLayers, cityPalette, createCityMap } from '../city-map.js';

const center = { lng: 22.95, lat: 40.63 };
const options = { basemap: 'map', photo: false, dark: false, lighting: 'day', language: 'el', labels: true, buildings: true };

/** The few MapLibre calls that the city map uses, written down instead of drawn. */
function fakeMap(zoom) {
  const layers = new Map(), sources = new Map(), handlers = {}, asked = [], ranges = {};
  return {
    layers, sources, asked, ranges, zoom,
    on(name, handler) { (handlers[name] ??= []).push(handler); },
    emit(name, event) { handlers[name]?.forEach(handler => handler(event)); },
    getZoom() { return this.zoom; }, getCenter: () => center, getSource: id => sources.get(id),
    addSource(id, spec) { sources.set(id, { ...spec, setUrl: url => asked.push(url) }); },
    addLayer(layer, before) { layers.set(layer.id, { ...structuredClone(layer), before }); },
    setLayoutProperty(id, key, value) { layers.get(id).layout[key] = value; },
    setPaintProperty(id, key, value) { layers.get(id).paint[key] = value; },
    setLayerZoomRange(id, ...range) { ranges[id] = range; },
    shown() { return [...layers.values()].filter(layer => layer.layout.visibility === 'visible').map(layer => layer.id.slice(CITY.id.length + 1)); },
  };
}
const firstTile = { sourceId: CITY.id, tile: { state: 'loaded' } };

test('city colours follow the theme, the chosen lighting or the real sun', () => {
  const at = (change, now) => cityPalette({ ...options, center, now, ...change });
  assert.equal(at({}), 'light');
  assert.equal(at({ dark: true }), 'dark');
  assert.equal(at({ lighting: 'night' }), 'dark');
  assert.equal(at({ lighting: 'live' }, new Date('2027-01-01T10:00:00Z')), 'light');
  assert.equal(at({ lighting: 'live' }, new Date('2027-01-01T22:00:00Z')), 'dark');
  assert.equal(at({ basemap: 'satellite' }), 'photo');
  assert.equal(at({ basemap: 'satellite', lighting: 'night' }), 'dark');
});

test('every city layer keeps the atlas- prefix, so that the theme does not repaint it', () => {
  const { ground, above } = cityLayers(), all = [...ground, ...above];
  assert.equal(new Set(all.map(layer => layer.id)).size, all.length);
  for (const layer of all) {
    assert.ok(layer.id.startsWith('atlas-city-'), layer.id);
    assert.ok(layer.minzoom >= CITY.start, layer.id);
    if (layer.type !== 'background') assert.equal(layer.source, CITY.id);
  }
});

test('nothing is requested far away, and the old map stays until the city has arrived', () => {
  const map = fakeMap(10), city = createCityMap(map, { under: 'below-events', above: 'over-streets' });
  city.sync(options);
  assert.equal(map.sources.size + map.layers.size, 0);
  map.zoom = 13; city.sync(options);
  assert.equal(map.sources.get(CITY.id).url, CITY.url);
  // Tiles load for visible layers only. Everything that could cover the raster map waits.
  assert.deepEqual(map.shown(), ['roads']);
  assert.deepEqual(map.ranges['atlas-streets'], [4, 24]);
  map.emit('sourcedata', firstTile);
  assert.deepEqual(map.shown().sort(), cityLayers().ground.concat(cityLayers().above).map(layer => layer.id.slice(CITY.id.length + 1)).sort());
  assert.deepEqual(map.ranges['atlas-streets'], [4, CITY.start + .5]);
  assert.equal(map.layers.get('atlas-city-roads').before, 'below-events');
  assert.equal(map.layers.get('atlas-city-buildings').before, 'over-streets');
});

test('over the aerial photograph only names are added: real roofs and streets stay visible', () => {
  const map = fakeMap(16), city = createCityMap(map, {});
  city.sync({ ...options, basemap: 'satellite', photo: true }); map.emit('sourcedata', firstTile);
  assert.deepEqual(map.shown().sort(), ['places', 'roads', 'streets']);
  assert.equal(map.layers.get('atlas-city-roads').paint['line-opacity'], 0);
  // Ten-metre imagery shows no buildings up close: there the 3D city helps.
  city.sync({ ...options, basemap: 'satellite' });
  assert.ok(map.shown().includes('buildings') && !map.shown().includes('ground'));
  assert.equal(map.layers.get('atlas-city-roads').paint['line-opacity'], .3);
  city.sync({ ...options, labels: false, buildings: false });
  assert.ok(!map.shown().some(name => ['buildings', 'streets', 'places'].includes(name)));
});

test('a lost tile index is asked for again with growing pauses, four times at most', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const map = fakeMap(13), city = createCityMap(map, {});
  city.prepare(); city.prepare();
  for (const [count, pause] of [1000, 2000, 4000, 8000].entries()) {
    map.emit('error', { sourceId: 'another-source' }); map.emit('error', { sourceId: CITY.id });
    t.mock.timers.tick(pause - 1); assert.equal(map.asked.length, count);
    t.mock.timers.tick(1); assert.equal(map.asked.length, count + 1);
  }
  map.emit('error', { sourceId: CITY.id }); t.mock.timers.tick(60_000);
  assert.deepEqual(map.asked, Array(4).fill(CITY.url));
});

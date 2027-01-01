import test from 'node:test';
import assert from 'node:assert/strict';
import { createPresentation, presentationOptions, SATELLITE, NASA_IMAGERY } from '../presentation.js';

const START = Date.parse('2027-01-01T04:00:00Z');
const settle = () => new Promise(resolve => setImmediate(resolve));

// Public MapLibre API stand-in. Duplicate IDs, dangling sources and invalid
// insertion anchors fail immediately; existing event data must survive switches.
class MapFixture {
  constructor(zoom = 1) {
    this.zoom = zoom;
    this.sources = new Map([
      ['atlas-streets', { type: 'raster' }],
      ['atlas-quakes', { type: 'geojson', data: { type: 'FeatureCollection', features: [
        { type: 'Feature', properties: { title: 'Existing event' }, geometry: { type: 'Point', coordinates: [24, 38] } }
      ] } }]
    ]);
    this.layers = [
      { id: 'world-land-fill', type: 'fill' },
      { id: 'atlas-streets', type: 'raster', source: 'atlas-streets', layout: { visibility: 'visible' } },
      { id: 'world-place-labels', type: 'symbol', layout: {}, paint: {} },
      { id: 'atlas-quakes-dots', type: 'circle', source: 'atlas-quakes', paint: { 'circle-color': '#ca8250' } }
    ];
    this.listeners = new Map();
    this.dataChanges = [];
  }
  getZoom() { return this.zoom; }
  setZoom(value) { this.zoom = value; this.emit('zoom', {}); }
  getSource(id) { return this.sources.get(id); }
  getLayer(id) { return this.layers.find(layer => layer.id === id); }
  addSource(id, specification) {
    assert.equal(this.sources.has(id), false, `Duplicate source ${id}`);
    const source = { ...specification, setData: data => {
      source.data = data;
      this.dataChanges.push({ id, data });
    } };
    if (specification.type === 'canvas') {
      source.playing = false; source.playCount = 0; source.pauseCount = 0;
      source.play = () => { source.playing = true; source.playCount++; };
      source.pause = () => { source.playing = false; source.pauseCount++; };
    }
    this.sources.set(id, source);
  }
  removeSource(id) {
    assert.equal(this.layers.some(layer => layer.source === id), false, `Source ${id} still has layers`);
    this.sources.delete(id);
  }
  addLayer(layer, before) {
    assert.equal(Boolean(this.getLayer(layer.id)), false, `Duplicate layer ${layer.id}`);
    assert.ok(this.getSource(layer.source), `Missing source ${layer.source}`);
    const index = before ? this.layers.findIndex(existing => existing.id === before) : this.layers.length;
    assert.ok(index >= 0, `Missing insertion anchor ${before}`);
    this.layers.splice(index, 0, structuredClone(layer));
  }
  removeLayer(id) { this.layers = this.layers.filter(layer => layer.id !== id); }
  setLayoutProperty(id, name, value) { (this.getLayer(id).layout ??= {})[name] = value; }
  setPaintProperty(id, name, value) { (this.getLayer(id).paint ??= {})[name] = value; }
  setSky(sky) { this.sky = sky; }
  on(event, handler) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(handler);
  }
  once(event, handler) {
    const once = payload => { this.off(event, once); handler(payload); };
    once.original = handler;
    this.on(event, once);
  }
  off(event, handler) {
    const handlers = this.listeners.get(event);
    for (const listener of [...(handlers || [])]) if (listener === handler || listener.original === handler) handlers.delete(listener);
  }
  emit(event, payload = {}) { for (const handler of [...(this.listeners.get(event) || [])]) handler(payload); }
}

async function fixture(t, { initial = {}, zoom = 1 } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: START });
  const map = new MapFixture(zoom);
  const changes = [];
  const requests = [];
  const loadTexture = options => new Promise((resolve, reject) => {
    const draws = [];
    const canvas = { width: 1024, height: 1024 };
    const texture = { canvas, render: (mode, sun) => { draws.push({ mode, sun }); return canvas; } };
    requests.push({ options, draws, texture, resolve: () => resolve(texture), reject });
  });
  const presenter = createPresentation(map, { initial, onChange: state => changes.push(state), loadTexture });
  t.after(() => presenter.destroy());
  await settle();
  return { map, presenter, changes, requests, tick: amount => t.mock.timers.tick(amount) };
}

const loaded = map => map.emit('sourcedata', { sourceId: SATELLITE.id, tile: { state: 'loaded' } });
const fail = map => map.emit('error', { sourceId: SATELLITE.id, error: new Error('Regional imagery unavailable') });

test('default Map is lazy; far Satellite loads NASA once with correct projection and a paused canvas', async t => {
  const { map, presenter, requests } = await fixture(t);
  assert.equal(presenter.getState().basemap, 'map');
  assert.equal(requests.length, 0);
  assert.equal(map.getSource(SATELLITE.id), undefined);
  presenter.setOptions({ basemap: 'satellite' }); await settle();
  assert.equal(requests.length, 1);
  assert.equal(presenter.getState().globalStatus, 'loading');
  assert.equal(map.getSource(SATELLITE.id), undefined, 'Far views must not request regional EOX tiles');
  assert.ok(requests[0].options.dayURL.endsWith(NASA_IMAGERY.dayURL.slice(1)));
  assert.ok(requests[0].options.nightURL.endsWith(NASA_IMAGERY.nightURL.slice(1)));
  requests[0].resolve(); await settle();
  assert.equal(presenter.getState().globalStatus, 'ready');
  assert.equal(presenter.getState().imageryStatus, 'ready');
  const source = map.getSource(NASA_IMAGERY.id);
  assert.equal(source.type, 'canvas');
  assert.equal(source.animate, false);
  assert.equal(source.canvas, requests[0].texture.canvas);
  const expected = [[-180, 85.0511287798066], [180, 85.0511287798066], [180, -85.0511287798066], [-180, -85.0511287798066]];
  source.coordinates.forEach((point, index) => point.forEach((coordinate, axis) => assert.ok(Math.abs(coordinate - expected[index][axis]) < 1e-8)));
  map.emit('render');
  assert.equal(source.playing, false, 'The canvas stops after the texture-upload frame');
  presenter.setOptions({ basemap: 'map' });
  presenter.setOptions({ basemap: 'satellite' });
  assert.equal(requests.length, 1);
  assert.equal(map.getSource(NASA_IMAGERY.id), source);
});

test('regional imagery starts only at the transition and stays below labels and feed markers', async t => {
  const { map, presenter, requests } = await fixture(t, { initial: { basemap: 'satellite' } });
  const eventSource = map.getSource('atlas-quakes');
  const eventLayer = structuredClone(map.getLayer('atlas-quakes-dots'));
  requests[0].resolve(); await settle();
  map.setZoom(NASA_IMAGERY.regionalStart - .01);
  assert.equal(map.getSource(SATELLITE.id), undefined);
  map.setZoom(NASA_IMAGERY.regionalStart);
  assert.ok(map.getSource(SATELLITE.id));
  assert.equal(map.getSource(SATELLITE.id).maxzoom, 14);
  map.setZoom(6);
  assert.equal(map.getLayer(NASA_IMAGERY.id).paint['raster-opacity'], 1, 'NASA remains visible while regional tiles are loading');
  assert.equal(map.getLayer(SATELLITE.id).paint['raster-opacity'], 1);
  assert.equal(map.getLayer('atlas-solar-0').paint['fill-opacity'], .14, 'Regional shading is not faded or applied to NASA twice');
  loaded(map);
  assert.equal(presenter.getState().regionalStatus, 'ready');
  assert.equal(presenter.getState().imageryStatus, 'ready');
  assert.deepEqual(map.getLayer(NASA_IMAGERY.id).paint['raster-opacity'], ['interpolate', ['linear'], ['zoom'], 2.8, 1, 4.2, 0], 'Only the top NASA texture fades when regional imagery is ready');
  assert.equal(map.getLayer(SATELLITE.id).paint['raster-opacity'], 1);
  assert.equal(map.getLayer('atlas-solar-0').paint['fill-opacity'], .14);
  const order = map.layers.map(layer => layer.id);
  for (const [lower, upper] of [
    ['world-land-fill', SATELLITE.id],
    [SATELLITE.id, 'atlas-streets'], ['atlas-streets', 'atlas-solar-0'],
    ['atlas-solar-90', NASA_IMAGERY.id], [NASA_IMAGERY.id, 'world-place-labels'],
    ['world-place-labels', 'atlas-quakes-dots']
  ]) assert.ok(order.indexOf(lower) < order.indexOf(upper), `${lower} must remain below ${upper}`);
  presenter.setOptions({ basemap: 'map' });
  presenter.setOptions({ basemap: 'satellite', lighting: 'night' });
  assert.equal(map.getSource('atlas-quakes'), eventSource);
  assert.deepEqual(map.getLayer('atlas-quakes-dots'), eventLayer);
});

test('NASA failure far away falls back to Map, keeps the error visible and retries only NASA', async t => {
  const { map, presenter, requests } = await fixture(t, { initial: { basemap: 'satellite' } });
  requests[0].reject(new Error('Missing Blue Marble image')); await settle();
  assert.equal(presenter.getState().globalStatus, 'error');
  assert.equal(presenter.getState().basemap, 'map');
  assert.equal(presenter.getState().imageryStatus, 'error');
  assert.equal(map.getLayer('atlas-streets').layout.visibility, 'visible');
  presenter.setOptions({ lighting: 'night' });
  assert.equal(presenter.getState().imageryStatus, 'error', 'A lighting change must not hide an imagery failure');
  presenter.setOptions({ basemap: 'map' });
  assert.notEqual(presenter.getState().imageryStatus, 'error', 'Explicitly choosing Map dismisses the active-view warning');
  assert.equal(presenter.getState().globalStatus, 'error', 'The failed provider remains recorded for retry');
  presenter.retryImagery(); await settle();
  assert.equal(requests.length, 2);
  assert.equal(map.getSource(SATELLITE.id), undefined);
  requests[1].resolve(); await settle();
  assert.equal(presenter.getState().basemap, 'satellite');
  assert.equal(presenter.getState().imageryStatus, 'ready');
});

test('a failed global image does not disable working EOX closeups, but remains relevant when zooming out', async t => {
  const { map, presenter, requests } = await fixture(t, { initial: { basemap: 'satellite' }, zoom: 6 });
  loaded(map);
  requests[0].reject(new Error('Global texture unavailable')); await settle();
  assert.equal(presenter.getState().globalStatus, 'error');
  assert.equal(presenter.getState().regionalStatus, 'ready');
  assert.equal(presenter.getState().basemap, 'satellite');
  assert.equal(presenter.getState().imageryStatus, 'ready');
  map.setZoom(1);
  assert.equal(presenter.getState().basemap, 'map');
  assert.equal(presenter.getState().imageryStatus, 'error');
});

test('EOX failures near the ground restore Map; retry preserves the successfully loaded NASA canvas', async t => {
  const { map, presenter, requests, tick } = await fixture(t, { initial: { basemap: 'satellite' }, zoom: 6 });
  requests[0].resolve(); await settle();
  const nasaSource = map.getSource(NASA_IMAGERY.id);
  const oldRegional = map.getSource(SATELLITE.id);
  fail(map); fail(map); fail(map);
  assert.equal(presenter.getState().regionalStatus, 'error');
  assert.equal(presenter.getState().basemap, 'map');
  assert.equal(presenter.getState().imageryStatus, 'error');
  presenter.retryImagery();
  assert.equal(requests.length, 1, 'Regional retry must not reload the global images');
  assert.equal(map.getSource(NASA_IMAGERY.id), nasaSource);
  assert.notEqual(map.getSource(SATELLITE.id), oldRegional);
  assert.equal(map.layers.filter(layer => layer.id === SATELLITE.id).length, 1);
  loaded(map); tick(30000);
  assert.equal(presenter.getState().basemap, 'satellite');
  assert.equal(presenter.getState().regionalStatus, 'ready');
  fail(map);
  assert.equal(presenter.getState().regionalStatus, 'partial');
  assert.equal(presenter.getState().basemap, 'satellite', 'A partly available regional view is retained');
});

test('regional timeout is active only near the ground and while the page is visible', async t => {
  const { map, presenter, requests, tick } = await fixture(t, { initial: { basemap: 'satellite' }, zoom: 6 });
  requests[0].resolve(); await settle();
  map.setZoom(1); tick(20000);
  assert.equal(presenter.getState().basemap, 'satellite');
  assert.equal(presenter.getState().imageryStatus, 'ready');
  map.setZoom(6); presenter.setVisible(false); tick(20000);
  assert.equal(presenter.getState().regionalStatus, 'loading');
  presenter.setVisible(true); presenter.setVisible(true);
  loaded(map); tick(16000);
  assert.equal(presenter.getState().regionalStatus, 'ready', 'Duplicate visibility events cannot leave an orphan watchdog');
});

test('a genuinely unresponsive regional source falls back without automatic retry loops', async t => {
  const { map, presenter, requests, tick } = await fixture(t, { initial: { basemap: 'satellite' }, zoom: 6 });
  requests[0].resolve(); await settle();
  const regional = map.getSource(SATELLITE.id);
  tick(15001);
  assert.equal(presenter.getState().regionalStatus, 'error');
  assert.equal(presenter.getState().basemap, 'map');
  tick(180000);
  assert.equal(map.getSource(SATELLITE.id), regional);
  assert.equal(requests.length, 1);
  assert.equal(presenter.getState().basemap, 'map');
});

test('current-time texture pauses while hidden, catches up once and reuses the same canvas', async t => {
  const { map, presenter, requests, tick } = await fixture(t, { initial: { basemap: 'satellite', lighting: 'live' } });
  requests[0].resolve(); await settle();
  const source = map.getSource(NASA_IMAGERY.id);
  const draws = requests[0].draws;
  assert.equal(draws.at(-1).mode, 'live');
  assert.ok(Number.isFinite(draws.at(-1).sun.longitude));
  map.emit('render');
  assert.equal(source.playing, false);
  presenter.setVisible(false);
  const hiddenDraws = draws.length;
  tick(180000);
  assert.equal(draws.length, hiddenDraws);
  presenter.setVisible(true);
  assert.equal(presenter.getState().solarTime, START + 180000);
  assert.equal(draws.length, hiddenDraws + 1);
  assert.equal(map.getSource(NASA_IMAGERY.id), source);
  map.emit('render'); tick(60000);
  assert.equal(presenter.getState().solarTime, START + 240000);
  assert.equal(draws.length, hiddenDraws + 2);
  presenter.setVisible(false);
  assert.equal(source.playing, false, 'Pending canvas refresh pauses immediately on hide');
  assert.equal(map.listeners.get('render')?.size || 0, 0, 'Pending pause callback is removed');
});

test('disposal aborts a pending global load and ignores its eventual result', async t => {
  const { map, presenter, requests, changes, tick } = await fixture(t, { initial: { basemap: 'satellite', lighting: 'live' } });
  const signal = requests[0].options.signal;
  presenter.destroy();
  assert.equal(signal.aborted, true);
  const before = changes.length;
  requests[0].resolve(); await settle();
  presenter.setVisible(false); presenter.setVisible(true);
  loaded(map); fail(map); tick(180000);
  assert.equal(map.getSource(NASA_IMAGERY.id), undefined);
  assert.equal(changes.length, before);
  assert.equal(map.listeners.get('render')?.size || 0, 0);
});

test('manual lighting clears or fills geographic shading and stops the live clock', async t => {
  const { map, presenter, tick } = await fixture(t, { initial: { lighting: 'live' } });
  const eventSource = map.getSource('atlas-quakes');
  presenter.setOptions({ lighting: 'night', atmosphere: false });
  assert.deepEqual(map.getSource('atlas-solar').data.features.map(feature => feature.properties.altitude), [90]);
  assert.equal(map.sky['atmosphere-blend'], 0);
  presenter.setOptions({ lighting: 'day' });
  assert.equal(map.getSource('atlas-solar').data.features.length, 0);
  const updates = map.dataChanges.length;
  tick(120000);
  assert.equal(map.dataChanges.length, updates);
  assert.equal(map.getSource('atlas-quakes'), eventSource);
});

test('stored appearance values are restricted to supported modes', () => {
  assert.deepEqual(presentationOptions({ basemap: 'javascript:bad', lighting: 'anything', atmosphere: 'false' }), {
    basemap: 'map', lighting: 'day', atmosphere: true
  });
  assert.deepEqual(presentationOptions({ basemap: 'satellite', lighting: 'live', atmosphere: false }), {
    basemap: 'satellite', lighting: 'live', atmosphere: false
  });
});

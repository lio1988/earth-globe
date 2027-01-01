import test from 'node:test';
import assert from 'node:assert/strict';
import { ORTHO } from '../orthophoto.js';
import { createPresentation, presentationOptions, SATELLITE, NASA_IMAGERY } from '../presentation.js';

const START = Date.parse('2027-01-01T04:00:00Z');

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
      { id: 'world-ocean', type: 'background' },
      { id: 'world-land-fill', type: 'fill' },
      { id: 'world-borders', type: 'line' },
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
    if (layer.type === 'background') assert.equal(layer.source, undefined);
    else assert.ok(this.getSource(layer.source), `Missing source ${layer.source}`);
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

// Exercise the controller without network, browser or GPU. Image loading,
// decoding and drawing are separate from state transitions in the controller.
async function fixture(t, { initial = {}, zoom = 1, regional = [] } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: START });
  const map = new MapFixture(zoom);
  const changes = [];
  const surface = {
    loads: 0, destroys: 0, draws: [], decoded: [], covered: false,
    load() { this.loads++; },
    show(active, mode, sun, atmosphere) { this.draws.push({ active, mode, sun, atmosphere }); },
    destroy() { this.destroys++; },
    get ids() { return this.decoded.slice(); },
    covers() { return this.covered; },
    get last() { return this.draws.at(-1); },
  };
  function makeSurface(target, images, views, callback) {
    assert.equal(target, map);
    assert.ok(images.day.endsWith('nasa-blue-marble.webp'));
    assert.ok(images.night.endsWith('nasa-black-marble-2016.jpg'));
    assert.equal(views, regional);
    surface.publish = callback;
    return surface;
  }
  const presenter = createPresentation(map, {
    initial, regional, makeSurface, onChange: state => changes.push(state),
  });
  t.after(() => presenter.destroy());
  return { map, presenter, changes, surface, tick: amount => t.mock.timers.tick(amount) };
}

const satellite = { basemap: 'satellite' };
const loaded = map => map.emit('sourcedata', { sourceId: SATELLITE.id, tile: { state: 'loaded' } });
const fail = map => map.emit('error', { sourceId: SATELLITE.id, error: new Error('Regional imagery unavailable') });
const visibility = (map, id) => map.getLayer(id).layout?.visibility ?? 'visible';
const nightShade = map => map.getLayer('atlas-night').paint['background-opacity'];
const solarBands = map => map.getSource('atlas-solar').data.features.map(f => f.properties.altitude);

test('the plain map loads no imagery and switching to satellite reuses one native surface', async t => {
  const { map, presenter, surface } = await fixture(t);
  assert.equal(presenter.getState().basemap, 'map');
  assert.equal(surface.loads, 0);
  assert.equal(surface.last.active, false);
  presenter.setOptions(satellite);
  assert.equal(presenter.getState().globalStatus, 'loading');
  assert.equal(surface.loads, 1);
  assert.equal(map.getSource(SATELLITE.id), undefined);
  assert.equal(visibility(map, 'world-land-fill'), 'visible', 'Keep geography while the image decodes');
  surface.publish('ready');
  assert.equal(presenter.getState().imageryStatus, 'ready');
  assert.equal(map.getSource(NASA_IMAGERY.id), undefined, 'The ground must not be a MapLibre WebGL source');
  assert.deepEqual(surface.last, { active: true, mode: 'day', sun: null, atmosphere: true });
  for (const id of ['world-ocean', 'world-land-fill', 'world-borders', 'atlas-streets']) {
    assert.equal(visibility(map, id), 'none', id);
  }
  presenter.setOptions({ basemap: 'map' });
  assert.equal(surface.last.active, false);
  assert.equal(visibility(map, 'world-land-fill'), 'visible');
  assert.equal(visibility(map, 'atlas-streets'), 'visible');
  presenter.setOptions({ ...satellite, atmosphere: false });
  assert.equal(surface.loads, 1);
  assert.equal(surface.last.active, true);
  assert.equal(surface.last.atmosphere, false);
});

test('EOX starts at regional zoom, fades in below light and labels, and preserves event markers', async t => {
  const { map, presenter, surface } = await fixture(t, { initial: satellite });
  const eventSource = map.getSource('atlas-quakes');
  const eventLayer = structuredClone(map.getLayer('atlas-quakes-dots'));
  surface.publish('ready');
  map.setZoom(NASA_IMAGERY.regionalStart - .01);
  assert.equal(map.getSource(SATELLITE.id), undefined);
  map.setZoom(NASA_IMAGERY.regionalStart);
  const source = map.getSource(SATELLITE.id);
  assert.deepEqual(source.tiles, [SATELLITE.tiles]);
  assert.equal(source.maxzoom, 14);
  assert.equal(source.attribution, SATELLITE.attribution);
  const layer = map.getLayer(SATELLITE.id);
  assert.equal(layer.minzoom, NASA_IMAGERY.regionalStart);
  assert.deepEqual(layer.paint['raster-opacity'], [
    'interpolate', ['linear'], ['zoom'], NASA_IMAGERY.regionalStart, 0, NASA_IMAGERY.regionalEnd, 1
  ]);
  assert.equal(presenter.getState().imageryStatus, 'loading');
  assert.equal(surface.last.active, true);
  map.emit('sourcedata', { sourceId: SATELLITE.id, sourceDataType: 'metadata' });
  map.emit('sourcedata', { sourceId: 'atlas-streets', tile: { state: 'loaded' } });
  assert.equal(presenter.getState().regionalStatus, 'loading');
  loaded(map);
  assert.equal(presenter.getState().regionalStatus, 'ready');
  const ordered = ['world-land-fill', SATELLITE.id, 'atlas-streets', 'atlas-solar-0',
    'atlas-night', 'world-place-labels', 'atlas-quakes-dots'];
  assert.deepEqual(map.layers.map(l => l.id).filter(id => ordered.includes(id)), ordered);
  presenter.setOptions({ basemap: 'map' });
  assert.equal(visibility(map, SATELLITE.id), 'none');
  presenter.setOptions({ ...satellite, lighting: 'night' });
  assert.equal(visibility(map, SATELLITE.id), 'visible');
  assert.equal(map.getSource(SATELLITE.id), source);
  assert.equal(map.getSource('atlas-quakes'), eventSource);
  assert.deepEqual(map.getLayer('atlas-quakes-dots'), eventLayer);
});

test('a failed NASA image preserves the selection and retries only on explicit request', async t => {
  const { map, presenter, surface, tick } = await fixture(t, { initial: satellite });
  surface.publish('error');
  assert.equal(presenter.getState().globalStatus, 'error');
  assert.equal(presenter.getState().basemap, 'satellite');
  assert.equal(surface.last.active, false);
  assert.equal(visibility(map, 'world-land-fill'), 'visible');
  presenter.setOptions({ lighting: 'night' });
  assert.equal(presenter.getState().imageryStatus, 'error');
  tick(180000);
  assert.equal(surface.loads, 1);
  presenter.setOptions({ basemap: 'map' });
  assert.equal(presenter.getState().imageryStatus, 'idle');
  assert.equal(presenter.getState().globalStatus, 'error');
  presenter.retryImagery();
  assert.equal(surface.loads, 2);
  assert.equal(map.getSource(SATELLITE.id), undefined);
  surface.publish('ready');
  assert.equal(presenter.getState().imageryStatus, 'ready');
  assert.equal(surface.last.active, true);
});

test('a missing NASA image does not disable working EOX tiles or change the basemap on zoom-out', async t => {
  const { map, presenter, surface } = await fixture(t, { initial: satellite, zoom: 6 });
  loaded(map);
  surface.publish('error');
  assert.equal(presenter.getState().imageryStatus, 'ready');
  assert.equal(visibility(map, SATELLITE.id), 'visible');
  map.setZoom(1);
  assert.equal(presenter.getState().basemap, 'satellite');
  assert.equal(presenter.getState().imageryStatus, 'error');
  assert.equal(visibility(map, SATELLITE.id), 'none');
  map.setZoom(6);
  assert.equal(presenter.getState().imageryStatus, 'ready');
});

test('regional failures preserve local imagery and retry replaces EOX only', async t => {
  const regional = [{ id: 'greece' }];
  const { map, presenter, changes, surface, tick } = await fixture(t, { initial: satellite, zoom: 6, regional });
  surface.publish('ready');
  assert.equal(presenter.hasLocalCoverage(), false);
  surface.decoded.push('greece');
  surface.covered = true;
  surface.publish('local');
  assert.deepEqual(changes.at(-1).localViews, ['greece']);
  assert.equal(presenter.hasLocalCoverage(), true);
  const original = map.getSource(SATELLITE.id);
  map.emit('error', { sourceId: 'atlas-streets' });
  fail(map); fail(map);
  assert.equal(presenter.getState().regionalStatus, 'loading');
  fail(map);
  assert.equal(presenter.getState().imageryStatus, 'error');
  assert.equal(visibility(map, SATELLITE.id), 'none');
  assert.equal(surface.last.active, true);
  assert.equal(presenter.getState().basemap, 'satellite');
  loaded(map);
  assert.equal(presenter.getState().regionalStatus, 'error', 'Late tiles cannot clear a failed request');
  map.setZoom(1);
  assert.equal(presenter.getState().imageryStatus, 'ready');
  map.setZoom(6);
  assert.equal(presenter.getState().imageryStatus, 'error');
  assert.equal(map.getSource(SATELLITE.id), original);
  presenter.retryImagery();
  assert.equal(surface.loads, 1);
  assert.equal(presenter.getState().regionalStatus, 'loading');
  assert.notEqual(map.getSource(SATELLITE.id), original);
  assert.equal(map.layers.filter(l => l.id === SATELLITE.id).length, 1);
  loaded(map); tick(30000);
  assert.equal(presenter.getState().regionalStatus, 'ready');
  fail(map);
  assert.equal(presenter.getState().regionalStatus, 'partial');
  assert.equal(visibility(map, SATELLITE.id), 'visible');
  assert.equal(surface.last.active, true);
  assert.equal(presenter.getState().basemap, 'satellite');
  presenter.retryImagery(); loaded(map);
  assert.equal(presenter.getState().regionalStatus, 'ready');
  assert.equal(surface.loads, 1);
});

test('regional timeout waits for a visible closeup and does not retry in a loop', async t => {
  const { map, presenter, surface, tick } = await fixture(t, { initial: satellite, zoom: 6 });
  surface.publish('ready');
  map.setZoom(1); tick(30000);
  assert.equal(presenter.getState().imageryStatus, 'ready');
  map.setZoom(6);
  presenter.setVisible(false);
  assert.equal(surface.last.active, false);
  tick(30000);
  assert.equal(presenter.getState().regionalStatus, 'loading');
  presenter.setVisible(true); presenter.setVisible(true);
  assert.equal(surface.last.active, true);
  tick(11999);
  assert.equal(presenter.getState().regionalStatus, 'loading');
  tick(1);
  assert.equal(presenter.getState().regionalStatus, 'error');
  const failed = map.getSource(SATELLITE.id);
  tick(180000);
  assert.equal(map.getSource(SATELLITE.id), failed);
  assert.equal(presenter.getState().basemap, 'satellite');
  assert.equal(surface.loads, 1);
});

test('live lighting advances on the second minute, pauses while hidden and catches up once', async t => {
  const { map, presenter, surface, tick } = await fixture(t, { initial: { ...satellite, lighting: 'live' } });
  surface.publish('ready'); surface.publish('night');
  const sun = surface.last.sun;
  assert.equal(sun.timestamp, START);
  assert.ok(Number.isFinite(sun.longitude) && Number.isFinite(sun.latitude));
  assert.deepEqual(solarBands(map), [0, -6, -12, -18]);
  const updates = map.dataChanges.length;
  tick(1000);
  assert.equal(map.dataChanges.length, updates);
  tick(59000);
  assert.equal(surface.last.sun.timestamp, START + 60000);
  assert.notEqual(surface.last.sun.longitude, sun.longitude);
  tick(60000);
  assert.equal(presenter.getState().solarTime, START + 120000);
  assert.equal(map.dataChanges.length, updates + 2);
  presenter.setVisible(false);
  const hidden = surface.draws.length;
  tick(180000);
  assert.equal(surface.draws.length, hidden);
  presenter.setVisible(true); presenter.setVisible(true);
  assert.equal(surface.draws.length, hidden + 1);
  assert.equal(surface.last.sun.timestamp, START + 300000);
  tick(60000);
  assert.equal(surface.draws.length, hidden + 2);
  assert.equal(presenter.getState().solarTime, START + 360000);
});

test('manual night uses one uniform background without a geographic seam and day clears it', async t => {
  const { map, presenter, surface, tick } = await fixture(t, { initial: { lighting: 'live' } });
  presenter.setOptions({ lighting: 'night', atmosphere: false });
  assert.deepEqual(solarBands(map), []);
  assert.equal(map.getLayer('atlas-night').type, 'background');
  assert.ok(nightShade(map) > 0 && nightShade(map) < 1);
  assert.equal(map.sky['atmosphere-blend'], 0);
  assert.equal(presenter.getState().solarTime, null);
  const updates = map.dataChanges.length;
  tick(120000);
  assert.equal(map.dataChanges.length, updates);
  presenter.setOptions(satellite);
  surface.publish('ready'); surface.publish('night');
  assert.equal(surface.last.mode, 'night');
  assert.equal(surface.last.sun, null);
  assert.equal(presenter.getState().nightStatus, 'ready');
  const fade = nightShade(map);
  assert.equal(fade[0], 'interpolate');
  assert.equal(fade[4], 0, 'Black Marble must not be darkened twice at overview zoom');
  assert.ok(fade[6] > 0, 'Regional daylight images still need a night tint');
  presenter.setOptions({ lighting: 'day' });
  assert.equal(nightShade(map), 0);
  assert.deepEqual(solarBands(map), []);
});

test('a missing night texture leaves day imagery available with a night tint', async t => {
  const { map, presenter, surface } = await fixture(t, { initial: { ...satellite, lighting: 'night' } });
  surface.publish('ready'); surface.publish('nightError');
  assert.equal(presenter.getState().nightStatus, 'error');
  assert.equal(presenter.getState().globalStatus, 'ready');
  assert.equal(surface.last.active, true);
  assert.ok(nightShade(map) > 0);
  presenter.setOptions({ lighting: 'day' });
  assert.equal(nightShade(map), 0);
  assert.equal(surface.loads, 1);
});

test('disposal stops timers and ignores late image, tile and control events', async t => {
  const { map, presenter, changes, surface, tick } = await fixture(t, { initial: { ...satellite, lighting: 'live' }, zoom: 6 });
  const before = [changes.length, surface.draws.length, map.dataChanges.length];
  presenter.destroy(); presenter.destroy();
  assert.equal(surface.destroys, 1);
  for (const type of ['zoom', 'sourcedata', 'error']) assert.equal(map.listeners.get(type).size, 0);
  surface.publish('ready'); surface.publish('night'); surface.publish('error');
  loaded(map); fail(map); map.setZoom(1);
  presenter.setVisible(false); presenter.setVisible(true);
  presenter.setOptions({ lighting: 'day' });
  presenter.setTheme({ dark: true });
  presenter.retryImagery();
  tick(180000);
  assert.equal(surface.loads, 1);
  assert.deepEqual([changes.length, surface.draws.length, map.dataChanges.length], before);
});

test('stored appearance values are restricted to supported modes', () => {
  assert.deepEqual(presentationOptions({ basemap: 'javascript:bad', lighting: 'anything', atmosphere: 'false' }), {
    basemap: 'map', lighting: 'day', atmosphere: true, recent: true, aerial: true
  });
  assert.deepEqual(presentationOptions({ basemap: 'satellite', lighting: 'live', atmosphere: false }), {
    basemap: 'satellite', lighting: 'live', atmosphere: false, recent: true, aerial: true
  });
});

test('software globe waits for a projected raster viewport before starting the EOX timeout',async t=>{
  const {map,presenter,tick}=await fixture(t,{initial:satellite});
  map.isCanvasGlobe=true;
  map.setZoom(3.2);
  tick(18000);
  assert.equal(presenter.getState().regionalStatus,'idle');
  assert.equal(map.getSource(SATELLITE.id),undefined);
  map.isCanvasGlobe=false;
  map.setZoom(5);
  assert.equal(presenter.getState().regionalStatus,'loading');
  loaded(map);assert.equal(presenter.getState().regionalStatus,'ready');
});

test('a flight to Thessaloniki has no EOX or Sentinel competition until an aerial failure',async t=>{
  const {map,presenter,tick}=await fixture(t,{initial:satellite,zoom:1});
  const catalog=t.mock.method(globalThis,'fetch',async()=>{throw new Error('test offline')});
  map.getCenter=()=>({lng:22.95,lat:40.63});
  presenter.prepareCity();
  map.setZoom(4);map.setZoom(11.14);map.emit('moveend');
  const focus={sourceId:ORTHO.id,tile:{state:'loaded',tileID:{canonical:{z:12,x:2309,y:1541}}}};
  assert.equal(map.getSource(SATELLITE.id),undefined);
  assert.equal(catalog.mock.callCount(),0);
  assert.equal(presenter.getState().aerialStatus,'loading');
  tick(5000);
  assert.equal(presenter.getState().aerialStatus,'slow');
  assert.equal(catalog.mock.callCount(),0);
  tick(11000);
  assert.equal(presenter.getState().aerialStatus,'timeout');
  assert.equal(catalog.mock.callCount(),1);
  assert.equal(visibility(map,SATELLITE.id),'visible');
  for(let i=0;i<3;i++)fail(map);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(presenter.getState().regionalStatus,'error');
  assert.equal(presenter.getState().scene.status,'fallback');
  assert.ok(map.getLayer(ORTHO.id));
  map.emit('sourcedata',focus);
  assert.equal(presenter.getState().aerialStatus,'ready');
  assert.equal(visibility(map,SATELLITE.id),'none');
  presenter.setOptions({aerial:false});
  assert.equal(presenter.getState().aerialStatus,'idle');
  assert.ok(!map.getLayer(ORTHO.id));
  assert.equal(catalog.mock.callCount(),2);
});

test('direct city entry, manual switch and departure manage network layers independently',async t=>{
  const {map,presenter}=await fixture(t,{initial:{basemap:'map'},zoom:11});
  const catalog=t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({features:[]})}));
  map.getCenter=()=>({lng:22.95,lat:40.63});
  presenter.setOptions(satellite);
  assert.equal(map.getSource(SATELLITE.id),undefined);
  assert.equal(catalog.mock.callCount(),0);
  map.emit('sourcedata',{sourceId:ORTHO.id,tile:{state:'loaded',tileID:{canonical:{z:12,x:2309,y:1541}}}});
  assert.equal(presenter.getState().aerialStatus,'ready');
  presenter.setOptions({aerial:false});
  assert.equal(visibility(map,SATELLITE.id),'visible');
  assert.equal(catalog.mock.callCount(),1);
  presenter.setOptions({aerial:true});
  assert.equal(visibility(map,SATELLITE.id),'none');
  map.getCenter=()=>({lng:23.73,lat:37.99});
  map.emit('moveend');
  assert.equal(visibility(map,SATELLITE.id),'visible');
  assert.equal(catalog.mock.callCount(),2);
  assert.equal(map.getLayer(ORTHO.id),undefined);
});

test('interrupted city flight releases lower layers and keeps recent imagery preferences',async t=>{
  const {map,presenter}=await fixture(t,{initial:{...satellite,recent:false},zoom:1});
  map.getCenter=()=>({lng:23.73,lat:37.99});
  presenter.prepareCity();map.setZoom(9);map.emit('moveend');
  assert.equal(visibility(map,SATELLITE.id),'visible');
  assert.equal(presenter.getState().recent,false);
  assert.equal(presenter.getState().scene.status,'idle');
});
